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
final class WebStore: NSObject, WKNavigationDelegate, WKUIDelegate {
    let webView: WKWebView
    var url: URL?
    var title = ""
    var canGoBack = false
    var loading = false
    var desktop = false
    @ObservationIgnored private var observers: [NSKeyValueObservation] = []

    override init() {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: .zero, configuration: cfg)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        observers = [
            webView.observe(\.url) { [weak self] w, _ in DispatchQueue.main.async { self?.url = w.url } },
            webView.observe(\.title) { [weak self] w, _ in DispatchQueue.main.async { self?.title = w.title ?? "" } },
            webView.observe(\.canGoBack) { [weak self] w, _ in DispatchQueue.main.async { self?.canGoBack = w.canGoBack } },
            webView.observe(\.isLoading) { [weak self] w, _ in DispatchQueue.main.async { self?.loading = w.isLoading } },
        ]
    }

    func load(_ s: String) {
        if let u = URL(string: s) { webView.load(URLRequest(url: u)) }
    }

    /// PC 화면: 맥 Safari로 보이게 해서 사이트가 PC용 화면을 보내게 한다
    func setDesktop(_ on: Bool) {
        desktop = on
        webView.customUserAgent = on ? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15" : nil
        webView.reload()
    }

    // 새 창으로 여는 링크(target=_blank)는 같은 화면에서 연다
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil { webView.load(navigationAction.request) }
        return nil
    }
}

struct WebViewHost: UIViewRepresentable {
    let store: WebStore
    func makeUIView(context: Context) -> WKWebView { store.webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

/// 앱 안 브라우저: 실제 Safari 엔진으로 사이트를 보고, 그림 고르기 · 영역 드래그 · 보이는 화면 · 페이지 전체로 담는다
struct BrowserView: View {
    let site: SiteItem
    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var context
    @Environment(AppState.self) private var state
    @Query(sort: \Scrapbook.createdAt) private var books: [Scrapbook]

    @State private var store = WebStore()
    @State private var mode: Mode = .none
    @State private var tray: [Shot] = []
    @State private var busy = ""
    @State private var note: String?
    @State private var dragRect: CGRect?
    @State private var dragStart: CGPoint?
    @State private var saving = false

    enum Mode { case none, pick, region }

    var body: some View {
        VStack(spacing: 0) {
            topBar
            bookBar
            ZStack {
                WebViewHost(store: store)
                if mode == .pick {
                    Color.white.opacity(0.001)
                        .contentShape(Rectangle())
                        .onTapGesture(coordinateSpace: .local) { p in pick(at: p) }
                    hint("담을 그림을 누르세요")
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
                        .padding(10).background(RoundedRectangle(cornerRadius: 10).fill(Theme.ink)).padding(12) }
                }
            }
            bottomBar
        }
        .background(Theme.paper)
        .onAppear { store.load(site.url) }
        .sheet(isPresented: $saving) {
            SaveSheet(shots: tray, site: site, initialBook: state.targetBook) { savedBook in
                tray = []
                state.targetBook = nil
                dismiss()
                if let b = savedBook { state.show("「\(b.name)」에 담았어요") }
            }
        }
    }

    // MARK: 위 · 아래 막대

    private var topBar: some View {
        HStack(spacing: 4) {
            Button { tray.isEmpty ? dismiss() : (saving = true) } label: { Image(systemName: "xmark").frame(width: 36, height: 36) }
            Button { store.webView.goBack() } label: { Image(systemName: "chevron.left").frame(width: 32, height: 36) }
                .disabled(!store.canGoBack)
            VStack(alignment: .leading, spacing: 0) {
                Text(site.name).font(.caption2.weight(.bold)).foregroundStyle(Theme.clay)
                Text((store.url?.host ?? "") + (store.url?.path ?? "")).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 10).padding(.vertical, 5)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.gray.opacity(0.12)))
            Button { store.webView.reload() } label: {
                Image(systemName: store.loading ? "xmark.circle" : "arrow.clockwise").frame(width: 32, height: 36)
            }
            Button { store.setDesktop(!store.desktop) } label: {
                Image(systemName: store.desktop ? "desktopcomputer" : "iphone").frame(width: 32, height: 36)
            }
            Button {
                if let u = store.url { UIApplication.shared.open(u) }
            } label: { Image(systemName: "safari").frame(width: 32, height: 36) }
        }
        .padding(.horizontal, 8).padding(.vertical, 6)
        .foregroundStyle(Theme.ink)
    }

    private var bookBar: some View {
        HStack(spacing: 8) {
            Text("담을 스크랩북").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            Menu {
                Button("+ 새로 만들기 (\(site.name))") { state.targetBook = nil }
                ForEach(books, id: \.uid) { b in
                    Button(b.name) { state.targetBook = b }
                }
            } label: {
                HStack {
                    Text(state.targetBook?.name ?? "+ 새로 만들기 (\(site.name))").font(.caption.weight(.bold)).lineLimit(1)
                    Spacer()
                    Image(systemName: "chevron.up.chevron.down").font(.caption2)
                }
                .padding(.horizontal, 10).padding(.vertical, 6)
                .background(RoundedRectangle(cornerRadius: 8).stroke(Color.secondary.opacity(0.35)))
            }
        }
        .padding(.horizontal, 12).padding(.bottom, 6)
        .foregroundStyle(Theme.ink)
    }

    private var bottomBar: some View {
        HStack(spacing: 6) {
            tool("그림 고르기", "photo", on: mode == .pick) { mode = mode == .pick ? .none : .pick }
            tool("영역 드래그", "rectangle.dashed", on: mode == .region) { mode = mode == .region ? .none : .region }
            tool("보이는 화면", "crop", on: false) { mode = .none; captureVisible() }
            tool("페이지 전체", "doc.richtext", on: false) { mode = .none; captureFullPage() }
            Button { saving = true } label: {
                VStack(spacing: 0) {
                    Text("\(tray.count)").font(.headline)
                    Text("저장").font(.caption2.weight(.semibold))
                }
                .frame(width: 58, height: 52)
                .foregroundStyle(.white)
                .background(RoundedRectangle(cornerRadius: 12).fill(Theme.ink.opacity(tray.isEmpty ? 0.3 : 1)))
            }
            .disabled(tray.isEmpty)
        }
        .padding(.horizontal, 10).padding(.top, 8).padding(.bottom, 6)
        .background(Theme.paper)
    }

    private func tool(_ label: String, _ icon: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 3) {
                Image(systemName: icon).font(.system(size: 17))
                Text(label).font(.system(size: 10, weight: .semibold))
            }
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(on ? .white : Theme.ink)
            .background(RoundedRectangle(cornerRadius: 12).fill(on ? Theme.clay : Color.white))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.black.opacity(on ? 0 : 0.1)))
        }
        .disabled(!busy.isEmpty)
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

    private func add(_ image: UIImage, imageURL: String? = nil) {
        tray.append(Shot(image: image, pageURL: store.url?.absoluteString ?? site.url, imageURL: imageURL))
        flash("담았어요. 계속 둘러보며 더 담을 수 있어요")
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
                    Text("담을 곳을 손가락으로 끌어 사각형을 그리세요")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(.white)
                        .frame(maxWidth: .infinity).padding(.top, 120)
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
    (function(x,y){
      function bg(el){var b=getComputedStyle(el).backgroundImage;var m=b&&/url\\(["']?([^"')]+)["']?\\)/.exec(b);return m?m[1]:''}
      function out(el,src){var r=el.getBoundingClientRect();return JSON.stringify({src:src,x:r.left,y:r.top,w:r.width,h:r.height})}
      var list=document.elementsFromPoint(x,y);
      for(var i=0;i<list.length;i++){var el=list[i];
        if(el.tagName==='IMG'&&(el.currentSrc||el.src))return out(el,el.currentSrc||el.src);
        if(el.tagName==='VIDEO'||el.tagName==='CANVAS'||el.tagName==='svg')return out(el,'');
        var u=bg(el);if(u&&u.indexOf('data:image/svg')!==0)return out(el,new URL(u,document.baseURI).href);
      }
      for(var j=0;j<list.length;j++){var r=list[j].getBoundingClientRect();if(r.width>=40&&r.height>=40&&list[j]!==document.body&&list[j]!==document.documentElement)return out(list[j],'');}
      return '';
    })(%X%,%Y%)
    """

    private func pick(at p: CGPoint) {
        let zoom = store.webView.scrollView.zoomScale
        let js = Self.pickJS.replacingOccurrences(of: "%X%", with: "\(p.x / zoom)").replacingOccurrences(of: "%Y%", with: "\(p.y / zoom)")
        store.webView.evaluateJavaScript(js) { result, _ in
            guard let s = result as? String, let d = s.data(using: .utf8),
                  let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else {
                flash("그 자리에서 그림을 못 찾았어요. 그림 위를 눌러 주세요.")
                return
            }
            let rect = CGRect(x: (o["x"] as? Double ?? 0) * zoom, y: (o["y"] as? Double ?? 0) * zoom,
                              width: (o["w"] as? Double ?? 0) * zoom, height: (o["h"] as? Double ?? 0) * zoom)
                .intersection(store.webView.bounds)
            let src = o["src"] as? String ?? ""
            if let u = URL(string: src), src.hasPrefix("http") {
                busy = "그림 받는 중…"
                var req = URLRequest(url: u)
                if let page = store.url?.absoluteString { req.setValue(page, forHTTPHeaderField: "Referer") }
                URLSession.shared.dataTask(with: req) { data, _, _ in
                    DispatchQueue.main.async {
                        busy = ""
                        if let data, let img = UIImage(data: data) { add(img, imageURL: src) }
                        else if !rect.isEmpty { snapshot(rect: rect) }
                        else { flash("이 그림은 받지 못했어요. 「영역 드래그」로 담아 보세요.") }
                    }
                }.resume()
            } else if !rect.isEmpty {
                // 그림 파일이 아닌 곳(영상 · 그려진 칸 등)은 그 칸을 찍는다
                snapshot(rect: rect)
            } else {
                flash("그 자리에서 그림을 못 찾았어요.")
            }
        }
    }
}
