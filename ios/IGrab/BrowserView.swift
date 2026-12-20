import SwiftUI
import SwiftData
import WebKit
import PDFKit
import UIKit

/// 담기 전 바구니에 든 한 장
struct Shot: Identifiable {
    let id = UUID()
    let image: UIImage
    let pageURL: String
    var imageURL: String? = nil
}

/// 앱 안 브라우저의 WKWebView와 상태(뒤로 가기 · 주소 · 불러오는 중)
@Observable
final class WebStore: NSObject, WKNavigationDelegate, WKUIDelegate, UIGestureRecognizerDelegate {
    let webView: WKWebView
    var url: URL?
    var title = ""
    var canGoBack = false
    var loading = false
    var desktop = false
    @ObservationIgnored private var alwaysPC = false
    /// 사이트가 연 로그인 창(구글 · 애플 · 페이스북으로 계속하기). 원래 화면을 그대로 둬야 로그인 결과가 돌아온다
    var popup: WKWebView?
    var popupHost = ""
    @ObservationIgnored private var popupObserver: NSKeyValueObservation?
    /// 「그림 고르기」가 켜져 있을 때 누른 자리(웹뷰 좌표)
    @ObservationIgnored var onPick: ((CGPoint) -> Void)?
    /// 언제든 꾹 누른 자리
    @ObservationIgnored var onLongPress: ((CGPoint) -> Void)?
    /// 꾹 누르는 동안과 손을 뗀 직후: 사이트가 누르기로 알아듣지 않게 막는다
    @ObservationIgnored private var holding = false
    @ObservationIgnored private var holdCount = 0
    /// 웹 화면을 담는 바깥 화면. 누르기를 웹 화면에 직접 달면 사이트가 터치를 처리하는 동안 늦어지거나 빠진다
    @ObservationIgnored let host = UIView()
    @ObservationIgnored private let hold = UILongPressGestureRecognizer()
    @ObservationIgnored private var picking = false
    @ObservationIgnored private let pickTap = UITapGestureRecognizer()
    @ObservationIgnored private var observers: [NSKeyValueObservation] = []

    /// 그림을 고르는 동안 사이트의 누르기 동작을 막는다. 스크롤 · 확대는 그대로 된다
    private static let blockTapsJS = """
    (function(){
      window.__igrabPicking=false;
      // 꾹 누를 때 iOS 기본 메뉴(그림 저장 · 링크 미리 보기) 대신 바로 담기게 한다
      document.documentElement.style.setProperty('-webkit-touch-callout','none');
      // 사이트가 만든 꾹 누르기 메뉴(Cosmos의 Copy link 등)가 뜨기 전에, 누르기가 취소된 것으로 알린다
      var timer=0,sx=0,sy=0;
      function stop(){clearTimeout(timer)}
      // 그림 위에 글자가 겹친 사이트에서 꾹 누를 때 글자가 선택되지 않게 한다(글만 있는 곳은 그대로 선택됨)
      var locked=[];
      function unlock(){locked.forEach(function(x){x.style.removeProperty('-webkit-user-select')});locked=[]}
      function lockText(x,y){
        var els=document.elementsFromPoint(x,y);
        var onPicture=els.some(function(el){return /^(img|video|canvas)$/i.test(el.tagName)||getComputedStyle(el).backgroundImage.indexOf('url(')>=0});
        if(!onPicture)return;
        locked=els;
        els.forEach(function(el){el.style.setProperty('-webkit-user-select','none','important')});
      }
      window.addEventListener('pointerdown',function(e){
        stop();unlock();
        if(e.pointerType!=='touch'||!e.isPrimary)return;
        sx=e.clientX;sy=e.clientY;
        var target=e.target,id=e.pointerId;
        timer=setTimeout(function(){
          lockText(sx,sy);
          target.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:id,pointerType:'touch',isPrimary:true}));
          target.dispatchEvent(new TouchEvent('touchcancel',{bubbles:true}));
        },350);
      },{capture:true,passive:true});
      window.addEventListener('pointermove',function(e){if(Math.abs(e.clientX-sx)+Math.abs(e.clientY-sy)>10)stop()},{capture:true,passive:true});
      ['pointerup','pointercancel'].forEach(function(t){window.addEventListener(t,stop,{capture:true,passive:true})});
      ['contextmenu','click','dblclick','mousedown','mouseup','pointerdown','pointerup','touchstart','touchend'].forEach(function(t){
        window.addEventListener(t,function(e){
          if(!window.__igrabPicking)return;
          e.stopImmediatePropagation();
          if(t==='click'||t==='dblclick'||t==='contextmenu')e.preventDefault();
        },{capture:true,passive:t.indexOf('touch')===0});
      });
    })()
    """

    override init() {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.userContentController.addUserScript(
            WKUserScript(source: Self.blockTapsJS, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .defaultClient))
        webView = WKWebView(frame: .zero, configuration: cfg)
        super.init()
        // 앱 막대만 어둡게 하고 사이트는 원래 색 그대로 보여 준다
        webView.overrideUserInterfaceStyle = .light
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        pickTap.addTarget(self, action: #selector(tapped(_:)))
        pickTap.delegate = self
        pickTap.isEnabled = false
        host.addSubview(webView)
        host.addGestureRecognizer(pickTap)
        webView.allowsLinkPreview = false
        hold.addTarget(self, action: #selector(held(_:)))
        hold.delegate = self
        hold.minimumPressDuration = 0.4
        host.addGestureRecognizer(hold)
        observers = [
            webView.observe(\.url) { [weak self] w, _ in DispatchQueue.main.async { self?.url = w.url } },
            webView.observe(\.title) { [weak self] w, _ in DispatchQueue.main.async { self?.title = w.title ?? "" } },
            webView.observe(\.canGoBack) { [weak self] w, _ in DispatchQueue.main.async { self?.canGoBack = w.canGoBack } },
            webView.observe(\.isLoading) { [weak self] w, _ in DispatchQueue.main.async { self?.loading = w.isLoading } },
        ]
    }

    func load(_ s: String) {
        guard let u = URL(string: s) else { return }
        // 핀터레스트는 휴대폰이라고 알리면 가입 창이 막아서 늘 PC라고 알린다(화면 폭은 전환 버튼을 따른다)
        alwaysPC = (u.host ?? "").contains("pinterest.")
        useDesktop(desktop)
        webView.load(URLRequest(url: u))
    }

    // MARK: 사이트 밝기

    /// 화면 곳곳의 바탕색을 보고 어두운 사이트인지 센다. 사진 · 영상은 사이트 색이 아니므로 빼고,
    /// 화면이 거의 사진뿐이면 빈 문자열
    private static let darkJS = """
    (function(){
      var dark=0,light=0,w=innerWidth,h=innerHeight;
      function lum(c){var m=/rgba?\\(([^)]+)\\)/.exec(c);if(!m)return null;var v=m[1].split(/[ ,\\/]+/).map(Number);
        if(v.length>3&&v[3]<0.5)return null;return (0.299*v[0]+0.587*v[1]+0.114*v[2])/255}
      var base=/^(only )?dark/.test(getComputedStyle(document.documentElement).colorScheme)?0:1;
      for(var i=1;i<=5;i++)for(var j=1;j<=7;j++){
        var list=document.elementsFromPoint(w*i/6,h*j/8),l=null,media=false;
        for(var k=0;k<list.length&&l===null;k++){var e=list[k];
          if(/^(img|video|canvas|iframe|picture)$/i.test(e.tagName)){media=true;break}
          var s=getComputedStyle(e);l=lum(s.backgroundColor);
          if(l===null&&s.backgroundImage.indexOf('url(')>=0&&e!==document.body&&e!==document.documentElement){media=true;break}
        }
        if(media)continue;
        if(l===null)l=base;
        if(l<0.45)dark++;else light++;
      }
      return dark+light<5?'':dark>light?'dark':'light';
    })()
    """

    /// 어두운 사이트인지. 아직 모르면 nil
    @MainActor
    func looksDark() async -> Bool? {
        guard webView.url != nil, webView.bounds.width > 0 else { return nil }
        let r = try? await webView.evaluateJavaScript(Self.darkJS, in: nil, contentWorld: .defaultClient) as? String
        if let r, !r.isEmpty { return r == "dark" }
        guard r != nil else { return nil }
        // 화면이 거의 사진 · 영상이면 버튼이 놓인 오른쪽 아래의 실제 밝기를 본다
        let cfg = WKSnapshotConfiguration()
        let b = webView.bounds
        cfg.rect = CGRect(x: b.maxX - 120, y: b.maxY - 120, width: 120, height: 120)
        cfg.snapshotWidth = 24
        cfg.afterScreenUpdates = false
        guard let cg = (try? await webView.takeSnapshot(configuration: cfg))?.cgImage else { return nil }
        var px: UInt8 = 0
        guard let ctx = CGContext(data: &px, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 1, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return nil }
        ctx.interpolationQuality = .medium
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: 1, height: 1))
        return px < 115
    }

    // MARK: 그림 고르기 누르기

    func setPicking(_ on: Bool) {
        picking = on
        pickTap.isEnabled = on
        syncPicking()
    }

    private func syncPicking() {
        webView.evaluateJavaScript("window.__igrabPicking=\(picking || holding)", in: nil, in: .defaultClient)
    }

    @objc private func tapped(_ g: UITapGestureRecognizer) {
        onPick?(g.location(in: webView))
    }

    @objc private func held(_ g: UILongPressGestureRecognizer) {
        switch g.state {
        case .began:
            holding = true
            holdCount += 1
            syncPicking()
            onLongPress?(g.location(in: webView))
        case .ended, .cancelled, .failed:
            let n = holdCount
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
                // 그사이 다시 꾹 눌렀으면 그대로 막아 둔다
                guard let self, self.holdCount == n else { return }
                self.holding = false
                self.syncPicking()
            }
        default: break
        }
    }

    func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

    // 새 페이지가 열리면 막아 둔 상태를 다시 알려 준다
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { syncPicking() }

    // 고르는 동안에는 링크로 이동하지 않는다(광고 칸 같은 안쪽 프레임의 링크 포함)
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, preferences: WKWebpagePreferences, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
        // 폭은 wideJS가 정하므로 그 값을 그대로 따르는 쪽으로 연다
        preferences.preferredContentMode = desktop || alwaysPC ? .mobile : .recommended
        decisionHandler((picking || holding) && navigationAction.navigationType == .linkActivated ? .cancel : .allow, preferences)
    }

    /// PC 화면: 폭을 1280으로 펼쳐 화면에 맞게 줄여 보여 준다. 사이트가 휴대폰 폭으로 되돌려도 다시 맞춘다
    private static let wideJS = """
    (function(){
      var want='width=1280';
      function fix(){
        if(!document.head)return;
        var all=document.querySelectorAll('meta[name="viewport" i]');
        if(!all.length){var m=document.createElement('meta');m.name='viewport';m.content=want;document.head.appendChild(m);return}
        all.forEach(function(m){if(m.content!==want)m.content=want});
      }
      fix();
      new MutationObserver(fix).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['content']});
    })()
    """

    /// PC 화면: 맥 Safari로 보이게 해서 사이트가 PC용 화면을 보내게 한다
    func setDesktop(_ on: Bool) {
        useDesktop(on)
        webView.reload()
    }

    private func useDesktop(_ on: Bool) {
        desktop = on
        let scripts = webView.configuration.userContentController
        scripts.removeAllUserScripts()
        scripts.addUserScript(WKUserScript(source: Self.blockTapsJS, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .defaultClient))
        // 핀터레스트의 PC용 로그인 창은 휴대폰 폭에서 오른쪽이 잘려 조금 넓게 편다
        let width = on ? 1280 : alwaysPC && UIDevice.current.userInterfaceIdiom == .phone ? 480 : 0
        if width > 0 { scripts.addUserScript(WKUserScript(source: Self.wideJS.replacingOccurrences(of: "1280", with: "\(width)"), injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .defaultClient)) }
        webView.customUserAgent = on || alwaysPC ? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15" : nil
    }

    // 새 창: 로그인 창처럼 사이트가 작은 창으로 연 것은 따로 띄우고, 그냥 새 창 링크(target=_blank)는 같은 화면에서 연다
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard navigationAction.targetFrame == nil, !picking, !holding else { return nil }
        guard webView === self.webView, Self.isDialog(navigationAction, windowFeatures) else {
            webView.load(navigationAction.request)
            return nil
        }
        let w = WKWebView(frame: .zero, configuration: configuration)
        w.customUserAgent = webView.customUserAgent
        w.uiDelegate = self
        popupObserver = w.observe(\.url) { [weak self] w, _ in DispatchQueue.main.async { self?.popupHost = w.url?.host ?? "" } }
        popupHost = navigationAction.request.url?.host ?? ""
        w.overrideUserInterfaceStyle = .light
        popup = w
        return w
    }

    /// 크기를 정해 연 창 · 빈 창으로 먼저 연 것은 로그인 같은 작은 창으로 본다
    private static func isDialog(_ a: WKNavigationAction, _ f: WKWindowFeatures) -> Bool {
        if f.width != nil || f.height != nil { return true }
        guard a.navigationType != .linkActivated else { return false }
        let u = a.request.url?.absoluteString ?? ""
        return u.isEmpty || u == "about:blank"
    }

    // 로그인이 끝나 사이트가 창을 닫음
    func webViewDidClose(_ webView: WKWebView) {
        if webView === popup { closePopup() }
    }

    func closePopup() {
        popupObserver = nil
        popup = nil
        popupHost = ""
    }
}

/// 사이트가 연 로그인 창
struct PopupSheet: View {
    let store: WebStore
    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button("닫기") { store.closePopup() }.font(.subheadline.weight(.semibold))
                Spacer()
                // 어느 사이트의 로그인 화면인지 확인하고 입력할 수 있게 주소를 보여 준다
                Label(store.popupHost, systemImage: "globe").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                Spacer()
                Text("닫기").font(.subheadline).hidden()
            }
            .padding(.horizontal, 16).padding(.vertical, 12)
            .foregroundStyle(.white)
            if let w = store.popup { PopupWeb(web: w) }
        }
        .background(Theme.night)
        .interactiveDismissDisabled()
    }
}

private struct PopupWeb: UIViewRepresentable {
    let web: WKWebView
    func makeUIView(context: Context) -> WKWebView { web }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct WebViewHost: UIViewRepresentable {
    let store: WebStore
    func makeUIView(context: Context) -> UIView {
        store.webView.frame = store.host.bounds
        store.webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        return store.host
    }
    func updateUIView(_ uiView: UIView, context: Context) {}
}

/// 앱 안 브라우저: 실제 Safari 엔진으로 사이트를 보고, 그림 고르기 · 영역 드래그 · 보이는 화면 · 페이지 전체로 담는다
struct BrowserView: View {
    let site: SiteItem
    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var context
    @Environment(AppState.self) private var state
    @Query(sort: \Scrapbook.createdAt) private var books: [Scrapbook]
    @Query(sort: \SiteItem.order) private var sites: [SiteItem]

    @State private var store = WebStore()
    @State private var mode: Mode = .none
    @State private var tray: [Shot] = []
    @State private var busy = ""
    @State private var note: String?
    @State private var dragRect: CGRect?
    @State private var dragStart: CGPoint?
    @State private var saving = false
    @State private var confirmingExit = false
    /// 받고 있는 그림(주소). 받는 동안에도 화면은 멈추지 않는다
    @State private var receiving: [String] = []
    @State private var pickedRect: CGRect?
    @State private var showHoldTip = true
    /// 플로팅 버튼을 펼쳤는지
    @State private var toolsOpen = false
    /// 어두운 사이트면 버튼을 밝게, 밝은 사이트면 어둡게
    @State private var darkSite = false
    /// 꾹 눌러 담기를 한 번이라도 써 봤는지(안내를 그만 보여 준다)
    @AppStorage("knowsLongPress") private var knowsLongPress = false

    enum Mode { case none, pick, region }

    var body: some View {
        VStack(spacing: 0) {
            topBar
            bookBar
            ZStack {
                WebViewHost(store: store)
                if mode == .pick {
                    hint("담을 그림을 누르세요 · 스크롤도 돼요")
                }
                if mode == .none && showHoldTip && !knowsLongPress {
                    hint("그림을 꾹 누르면 바로 담겨요")
                }
                if let r = pickedRect {
                    RoundedRectangle(cornerRadius: 4).stroke(Theme.clay, lineWidth: 4)
                        .background(Theme.clay.opacity(0.18))
                        .frame(width: r.width, height: r.height)
                        .position(x: r.midX, y: r.midY)
                        .allowsHitTesting(false)
                }
                if mode == .region {
                    regionLayer
                }
                if !busy.isEmpty {
                    Color.white.opacity(0.5)
                    Text(busy).font(.subheadline.weight(.semibold)).foregroundStyle(.white)
                        .padding(.horizontal, 16).padding(.vertical, 10).background(Capsule().fill(Theme.ink))
                }
                if let note {
                    VStack { Spacer(); Text(note).font(.caption.weight(.semibold)).foregroundStyle(.white)
                        .padding(10).background(RoundedRectangle(cornerRadius: 10).fill(Theme.ink))
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(.white.opacity(0.35)))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.leading, 16).padding(.trailing, 88).padding(.bottom, 24) }
                        .allowsHitTesting(false)
                }
                floatingTools
            }
        }
        .background(Theme.night)
        .preferredColorScheme(.dark)
        .onAppear {
            store.onPick = { p in if busy.isEmpty { pick(at: p, long: false) } }
            // 「그림 고르기」가 켜져 있으면 누르기가 담으므로 꾹 누르기는 쉰다
            store.onLongPress = { p in if busy.isEmpty && mode == .none { pick(at: p, long: true) } }
            store.load(site.url)
        }
        .onChange(of: store.loading) { _, loading in
            // 안내는 사이트가 다 열린 뒤부터 잠시 더 보여 준다
            guard !loading, showHoldTip else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 6) { withAnimation { showHoldTip = false } }
        }
        .task {
            // 사이트 안에서 화면이 바뀌거나 어두운 부분으로 내려가도 버튼 색이 따라가게 가끔 살핀다
            while !Task.isCancelled {
                if let dark = await store.looksDark(), dark != darkSite { withAnimation { darkSite = dark } }
                try? await Task.sleep(for: .seconds(1.5))
            }
        }
        .onChange(of: mode) { _, m in
            store.setPicking(m == .pick)
        }
        .alert("담은 \(tray.count + receiving.count)장을 아직 저장하지 않았어요", isPresented: $confirmingExit) {
            Button("저장하기") { saving = true }
            Button("버리고 나가기", role: .destructive) { tray = []; dismiss() }
            Button("계속 담기", role: .cancel) {}
        }
        .sheet(isPresented: Binding(get: { store.popup != nil }, set: { if !$0 { store.closePopup() } })) {
            PopupSheet(store: store)
        }
        .sheet(isPresented: $saving) {
            SaveSheet(shots: $tray, receiving: receiving.count, site: site, initialBook: state.targetBook) { savedBook in
                tray = []
                state.targetBook = nil
                dismiss()
                if let b = savedBook { state.show("「\(b.name)」에 담았어요") }
            }
        }
    }

    // MARK: 위 · 아래 막대

    private var topBar: some View {
        HStack(spacing: 0) {
            // 닫기 · 뒤로는 메뉴에 숨기지 않고 늘 보이게(전체 화면이라 아래로 밀어 닫을 수 없다)
            Button { tray.isEmpty && receiving.isEmpty ? dismiss() : (confirmingExit = true) } label: {
                Image(systemName: "xmark").font(.title3.weight(.medium)).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel("사이트 닫기")
            Button { store.webView.goBack() } label: {
                Image(systemName: "chevron.left").font(.title3.weight(.medium)).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .disabled(!store.canGoBack)
            .opacity(store.canGoBack ? 1 : 0.35)
            .accessibilityLabel("뒤로")
            Spacer()
            HStack(spacing: 6) {
                Text(site.name).font(.title3.weight(.bold)).lineLimit(1)
                if store.loading { ProgressView().controlSize(.small) }
            }
            Spacer()
            Menu {
                Section(store.url?.host ?? site.name) {
                    Button { store.webView.reload() } label: { Label("새로고침", systemImage: "arrow.clockwise") }
                    Button { if let u = store.url { UIApplication.shared.open(u) } } label: { Label("Safari로 열기", systemImage: "safari") }
                    // 링크로 연 새 사이트
                    if !sites.contains(where: { !$0.hidden && Naming.siteHost($0.url) == Naming.siteHost(site.url) }) {
                        Button {
                            context.insert(SiteItem(name: site.name, url: site.url, category: "기타", order: (sites.map(\.order).max() ?? 0) + 1))
                            flash("사이트 목록에 추가했어요")
                        } label: { Label("사이트 목록에 추가", systemImage: "plus") }
                    }
                }
            } label: {
                Image(systemName: "ellipsis.circle").font(.title3.weight(.medium)).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel("더 보기")
            heart
        }
        .padding(.horizontal, 10).padding(.top, 2).padding(.bottom, 4)
        .foregroundStyle(.white)
    }

    /// 담은 그림 수와 저장. 담은 것이 있으면 채워진 하트가 된다
    private var heart: some View {
        Button {
            if !tray.isEmpty && receiving.isEmpty { saving = true }
            else if receiving.isEmpty { flash("아직 담은 그림이 없어요. 그림을 꾹 누르면 담겨요") }
        } label: {
            Image(systemName: tray.isEmpty ? "heart" : "heart.fill").font(.title3.weight(.medium))
                .foregroundStyle(tray.isEmpty ? .white : Theme.clay)
                .frame(width: 44, height: 44)
                .overlay(alignment: .topTrailing) {
                    if !receiving.isEmpty { ProgressView().controlSize(.mini).padding(4) }
                    else if !tray.isEmpty {
                        Text("\(tray.count)").font(.caption2.weight(.bold).monospacedDigit()).foregroundStyle(Theme.night)
                            .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18).background(Capsule().fill(.white))
                    }
                }
                .contentShape(Rectangle())
        }
        .accessibilityLabel("담은 그림 \(tray.count)장 저장")
    }

    private var bookBar: some View {
        HStack(spacing: 8) {
            Menu {
                Button("새 스크랩북 (\(site.name))") { state.targetBook = nil }
                ForEach(books, id: \.uid) { b in
                    Button(b.name) { state.targetBook = b }
                }
            } label: {
                HStack {
                    Text(state.targetBook?.name ?? "새 스크랩북").font(.subheadline.weight(.medium)).lineLimit(1)
                    Spacer()
                    Image(systemName: "chevron.down").font(.footnote.weight(.semibold))
                }
                .padding(.horizontal, 14).frame(height: 46)
                .background(RoundedRectangle(cornerRadius: 10).fill(Theme.nightField))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Theme.nightLine))
            }
            .accessibilityLabel("담을 스크랩북: \(state.targetBook?.name ?? "새 스크랩북")")
            deviceToggle
        }
        .padding(.leading, 20).padding(.trailing, 10).padding(.bottom, 12)
        .foregroundStyle(.white)
    }

    /// 휴대폰 화면 / PC 화면 전환. 아이콘은 지금 보는 화면이고 누르면 바뀐다
    private var deviceToggle: some View {
        Button {
            store.setDesktop(!store.desktop)
            flash(store.desktop ? "PC 화면으로 봐요" : "휴대폰 화면으로 봐요")
        } label: {
            Image(systemName: store.desktop ? "desktopcomputer" : "iphone")
                .font(.system(size: store.desktop ? 23 : 27, weight: .regular))
                .contentTransition(.symbolEffect(.replace))
                .foregroundStyle(Theme.nightIcon)
                .frame(width: 44, height: 46).contentShape(Rectangle())
        }
        .accessibilityLabel(store.desktop ? "휴대폰 화면으로 보기" : "PC 화면으로 보기")
    }

    // MARK: 플로팅 버튼

    private var fabFill: Color { darkSite ? .white : Theme.nightField }
    private var fabInk: Color { darkSite ? Theme.night : .white }

    private var floatingTools: some View {
        ZStack(alignment: .bottomTrailing) {
            if toolsOpen {
                // 바깥을 누르면 접힌다
                Color.black.opacity(0.001).onTapGesture { toggleTools(false) }
            }
            VStack(alignment: .trailing, spacing: 10) {
                if toolsOpen {
                    tool("그림 고르기", "photo") { mode = .pick }
                    tool("영역 드래그", "rectangle.dashed") { mode = .region }
                    tool("보이는 화면", "crop") { captureVisible() }
                    tool("페이지 전체", "doc.richtext") { captureFullPage() }
                }
                Button {
                    if mode != .none { mode = .none } else { toggleTools(!toolsOpen) }
                } label: {
                    Image(systemName: "plus").font(.title2.weight(.semibold))
                        .rotationEffect(.degrees(toolsOpen || mode != .none ? 45 : 0))
                        .foregroundStyle(mode != .none ? .white : fabInk)
                        .frame(width: 56, height: 56)
                        .background(Circle().fill(mode != .none ? Theme.clay : fabFill))
                        // 비슷한 밝기의 사진 위에 있어도 테두리로 구분된다
                        .overlay(Circle().stroke(fabInk.opacity(0.35), lineWidth: 1))
                        .shadow(color: .black.opacity(0.3), radius: 8, y: 3)
                        .contentShape(Circle())
                }
                .accessibilityLabel(mode != .none ? "담기 끝내기" : toolsOpen ? "담기 도구 접기" : "담기 도구")
            }
            .padding(.trailing, 16).padding(.bottom, 16)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        .animation(.snappy(duration: 0.2), value: mode)
        .disabled(!busy.isEmpty)
    }

    private func toggleTools(_ on: Bool) { withAnimation(.snappy(duration: 0.2)) { toolsOpen = on } }

    private func tool(_ label: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button { toggleTools(false); action() } label: {
            HStack(spacing: 8) {
                Image(systemName: icon).frame(width: 22)
                Text(label)
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(fabInk)
            .padding(.horizontal, 16).frame(height: 44)
            .background(Capsule().fill(fabFill))
            .overlay(Capsule().stroke(fabInk.opacity(0.35), lineWidth: 1))
            .shadow(color: .black.opacity(0.22), radius: 6, y: 2)
        }
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    private func hint(_ text: String) -> some View {
        VStack {
            Text(text).font(.caption.weight(.bold)).foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(Theme.clay))
                .padding(.top, 8)
            Spacer()
        }
        .allowsHitTesting(false)
    }

    private func flash(_ text: String) {
        note = text
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.2) { if note == text { note = nil } }
    }

    private func add(_ image: UIImage, page: String? = nil, imageURL: String? = nil) {
        tray.append(Shot(image: image, pageURL: page ?? store.url?.absoluteString ?? site.url, imageURL: imageURL))
        flash("\(tray.count)장 담았어요. 위쪽 하트를 누르면 저장해요")
    }

    // MARK: 영역 드래그

    private var regionLayer: some View {
        GeometryReader { _ in
            ZStack(alignment: .topLeading) {
                Color.black.opacity(0.22)
                if let r = dragRect {
                    Rectangle().stroke(Color.white, lineWidth: 2)
                        .background(Color.white.opacity(0.12))
                        .frame(width: r.width, height: r.height)
                        .offset(x: r.minX, y: r.minY)
                } else {
                    hint("담을 곳을 손가락으로 끌어 사각형을 그리세요").frame(maxWidth: .infinity)
                }
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 4, coordinateSpace: .local)
                    .onChanged { v in
                        let s = dragStart ?? v.startLocation
                        dragStart = s
                        dragRect = CGRect(x: min(s.x, v.location.x), y: min(s.y, v.location.y), width: abs(v.location.x - s.x), height: abs(v.location.y - s.y))
                    }
                    .onEnded { _ in
                        if let r = dragRect, r.width > 12, r.height > 12 { snapshot(rect: r) }
                        dragRect = nil
                        dragStart = nil
                        mode = .none
                    }
            )
        }
    }

    // MARK: 찍기

    private func snapshot(rect: CGRect?) {
        let cfg = WKSnapshotConfiguration()
        if let rect { cfg.rect = rect }
        cfg.afterScreenUpdates = true
        busy = "찍는 중…"
        store.webView.takeSnapshot(with: cfg) { img, _ in
            busy = ""
            if let img { add(img) } else { flash("찍지 못했어요. 다시 해 보세요.") }
        }
    }

    private func captureVisible() { snapshot(rect: nil) }

    /// 페이지 전체: PDF로 뽑아 한 장 그림으로 그린다(아주 긴 페이지는 위쪽 일부만)
    private func captureFullPage() {
        busy = "페이지 전체를 찍는 중…"
        store.webView.createPDF(configuration: WKPDFConfiguration()) { result in
            DispatchQueue.main.async {
                busy = ""
                guard case .success(let data) = result, let doc = PDFDocument(data: data), doc.pageCount > 0 else {
                    flash("페이지 전체를 찍지 못했어요. 「보이는 화면」으로 해 보세요.")
                    return
                }
                add(Self.render(doc))
            }
        }
    }

    static func render(_ doc: PDFDocument) -> UIImage {
        var pages: [PDFPage] = []
        for i in 0..<doc.pageCount { if let p = doc.page(at: i) { pages.append(p) } }
        let width = pages.map { $0.bounds(for: .mediaBox).width }.max() ?? 390
        let total = pages.reduce(0) { $0 + $1.bounds(for: .mediaBox).height }
        // 그림이 너무 커지지 않게: 가로 2배, 세로는 최대 14000px
        var scale: CGFloat = 2
        if total * scale > 14000 { scale = max(0.5, 14000 / total) }
        let size = CGSize(width: width * scale, height: min(total * scale, 14000))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            var y: CGFloat = 0
            for p in pages {
                let b = p.bounds(for: .mediaBox)
                if y >= size.height { break }
                ctx.cgContext.saveGState()
                ctx.cgContext.translateBy(x: 0, y: y + b.height * scale)
                ctx.cgContext.scaleBy(x: scale, y: -scale)
                p.draw(with: .mediaBox, to: ctx.cgContext)
                ctx.cgContext.restoreGState()
                y += b.height * scale
            }
        }
    }

    // MARK: 그림 고르기

    private static let pickJS = """
    (function(x,y,long){
      function bg(el){var b=getComputedStyle(el).backgroundImage;var m=b&&/url\\(["']?([^"')]+)["']?\\)/.exec(b);return m?m[1]:''}
      // 그림 뒤에 실제로 깔린 색(배경이 투명한 로고를 같은 바탕 위에 그리려고)
      function back(el){for(var e=el;e;e=e.parentElement){var c=getComputedStyle(e).backgroundColor;if(c&&c!=='transparent'&&!/^rgba.*, 0\\)$/.test(c))return c}return '#fff'}
      var vv=window.visualViewport,ox=vv?vv.offsetLeft:0,oy=vv?vv.offsetTop:0;x+=ox;y+=oy;
      function out(el,src){var r=el.getBoundingClientRect();return JSON.stringify({src:src,back:back(el),x:r.left-ox,y:r.top-oy,w:r.width,h:r.height})}
      var list=document.elementsFromPoint(x,y);
      for(var i=0;i<list.length;i++){var el=list[i];
        // 넘겨 보는 그림처럼 겹쳐 놓고 투명하게 숨긴 것은 건너뛴다
        if(el.checkVisibility&&!el.checkVisibility({checkOpacity:true}))continue;
        if(el.tagName==='IMG'&&(el.currentSrc||el.src))return out(el,el.currentSrc||el.src);
        if(el.tagName==='VIDEO'||el.tagName==='CANVAS'||el.tagName==='svg')return out(el,'');
        if(long&&(el===document.body||el===document.documentElement))continue;
        var u=bg(el);if(u&&u.indexOf('data:image/svg')!==0)return out(el,new URL(u,document.baseURI).href);
      }
      if(long)return '';
      for(var j=0;j<list.length;j++){var r=list[j].getBoundingClientRect();if(r.width>=40&&r.height>=40&&list[j]!==document.body&&list[j]!==document.documentElement)return out(list[j],'');}
      return '';
    })(%X%,%Y%,%LONG%)
    """

    /// 누른 자리의 그림을 담는다. 받는 동안에도 계속 스크롤하고 더 담을 수 있다
    private func pick(at p: CGPoint, long: Bool) {
        let zoom = store.webView.scrollView.zoomScale
        let page = store.url?.absoluteString ?? site.url
        let js = Self.pickJS.replacingOccurrences(of: "%X%", with: "\(p.x / zoom)")
            .replacingOccurrences(of: "%Y%", with: "\(p.y / zoom)")
            .replacingOccurrences(of: "%LONG%", with: long ? "true" : "false")
        store.webView.evaluateJavaScript(js) { result, _ in
            guard let s = result as? String, let d = s.data(using: .utf8),
                  let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else {
                // 꾹 누르기는 글자를 고를 때도 쓰므로 그림이 아니면 조용히 넘어간다
                if !long { flash("그 자리에서 그림을 못 찾았어요. 그림 위를 눌러 주세요.") }
                return
            }
            let rect = CGRect(x: (o["x"] as? Double ?? 0) * zoom, y: (o["y"] as? Double ?? 0) * zoom,
                              width: (o["w"] as? Double ?? 0) * zoom, height: (o["h"] as? Double ?? 0) * zoom)
                .intersection(store.webView.bounds)
            let src = o["src"] as? String ?? ""
            let back = o["back"] as? String ?? "#fff"
            let size = CGSize(width: o["w"] as? Double ?? 0, height: o["h"] as? Double ?? 0)
            if !src.isEmpty, receiving.contains(src) || tray.contains(where: { $0.imageURL == src }) {
                flash("이미 담은 그림이에요")
                return
            }
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            if long { knowsLongPress = true }
            outline(rect)
            let key = src.isEmpty ? UUID().uuidString : src
            receiving.append(key)
            // 그림 파일을 못 받을 때 쓸 화면을 지금 찍어 둔다(받는 사이에 스크롤할 수 있으므로)
            snapshotNow(rect) { shot in
                guard let u = URL(string: src), src.hasPrefix("http") else {
                    finish(key, shot, page: page, imageURL: nil)
                    return
                }
                var req = URLRequest(url: u, timeoutInterval: 20)
                req.setValue(page, forHTTPHeaderField: "Referer")
                URLSession.shared.dataTask(with: req) { data, res, _ in
                    let img = data.flatMap { UIImage(data: $0) }
                    let isSVG = res?.mimeType == "image/svg+xml"
                    DispatchQueue.main.async {
                        if img == nil, isSVG, let data {
                            SVGPainter.paint(data, size: size, back: back) { finish(key, $0 ?? shot, page: page, imageURL: src) }
                        } else {
                            finish(key, img ?? shot, page: page, imageURL: src)
                        }
                    }
                }.resume()
            }
        }
    }

    private func finish(_ key: String, _ image: UIImage?, page: String, imageURL: String?) {
        receiving.removeAll { $0 == key }
        if let image { add(image, page: page, imageURL: imageURL) }
        else { flash("이 그림은 받지 못했어요. 「영역 드래그」로 담아 보세요.") }
    }

    private func snapshotNow(_ rect: CGRect, done: @escaping (UIImage?) -> Void) {
        guard !rect.isEmpty else { done(nil); return }
        let cfg = WKSnapshotConfiguration()
        cfg.rect = rect
        cfg.afterScreenUpdates = false
        store.webView.takeSnapshot(with: cfg) { img, _ in done(img) }
    }

    /// 어떤 그림이 담겼는지 테두리로 잠깐 보여 준다
    private func outline(_ rect: CGRect) {
        pickedRect = rect
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            if pickedRect == rect { withAnimation(.easeOut(duration: 0.25)) { pickedRect = nil } }
        }
    }
}

/// SVG(벡터) 그림을 선명한 그림으로 그린다. UIImage는 SVG를 못 읽어서 안 보이는 웹 화면에 그려 찍는다
private final class SVGPainter: NSObject, WKNavigationDelegate {
    private static var working: Set<SVGPainter> = []
    private let web: WKWebView
    private var done: ((UIImage?) -> Void)?

    static func paint(_ svg: Data, size: CGSize, back: String, done: @escaping (UIImage?) -> Void) {
        guard size.width > 0, size.height > 0 else { done(nil); return }
        let k = 480 / max(size.width, size.height)
        let p = SVGPainter(CGSize(width: max(1, size.width * k), height: max(1, size.height * k)), done)
        working.insert(p)
        p.web.loadHTMLString("""
        <meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:\(back)">
        <img style="display:block;width:100vw;height:100vh;object-fit:contain" src="data:image/svg+xml;base64,\(svg.base64EncodedString())">
        """, baseURL: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { p.end(nil) }
    }

    private init(_ size: CGSize, _ done: @escaping (UIImage?) -> Void) {
        web = WKWebView(frame: CGRect(origin: .zero, size: size))
        self.done = done
        super.init()
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        web.takeSnapshot(with: nil) { img, _ in self.end(img) }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { end(nil) }

    private func end(_ image: UIImage?) {
        done?(image)
        done = nil
        Self.working.remove(self)
    }
}
