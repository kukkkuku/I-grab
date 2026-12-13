import SwiftUI
import SwiftData
import UIKit

/// 캡쳐 크게 보기: 좌우로 넘기기, 페이지 열기 · 공유 · 고치기 · 지우기
struct CaptureViewer: View {
    let captures: [Capture]
    @State var index: Int
    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var context
    @State private var editing: Capture?
    @State private var deleting: Capture?
    @State private var infoHeight: CGFloat = 0

    init(captures: [Capture], index: Int) {
        self.captures = captures
        _index = State(initialValue: index)
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            TabView(selection: $index) {
                ForEach(Array(captures.enumerated()), id: \.element.uid) { i, c in
                    ZoomableImage(capture: c, topInset: 60, bottomInset: infoHeight)
                        .tag(i)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            VStack {
                HStack {
                    Button { dismiss() } label: { 
                        Image(systemName: "xmark").font(.body.weight(.bold))
                            .frame(width: 44, height: 44).background(Circle().fill(.black.opacity(0.6)))
                    }
                    .accessibilityLabel("닫기")
                    Spacer()
                    Text("\(index + 1) / \(captures.count)").font(.subheadline.monospacedDigit())
                        .padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(.black.opacity(0.6)))
                    Spacer()
                    Color.clear.frame(width: 44, height: 44)
                }
                .foregroundStyle(.white)
                .padding(.horizontal, 12).padding(.top, 4)
                Spacer()
                if captures.indices.contains(index) {
                    info(captures[index])
                        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { infoHeight = $0 }
                }
            }
        }
        .sheet(item: $editing) { c in EditCaptureSheet(capture: c) }
        .alert("이 캡쳐를 지울까요?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), presenting: deleting) { c in
            Button("지우기", role: .destructive) {
                context.delete(c)
                dismiss()
            }
            Button("취소", role: .cancel) {}
        } message: { _ in Text("지우면 되돌릴 수 없어요.") }
    }

    @ViewBuilder
    private func info(_ c: Capture) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(c.siteName ?? "사이트 없음") · \(Naming.date(c.createdAt))").font(.subheadline.weight(.semibold))
            if let book = c.scrapbook { Text("스크랩북: \(book.name)").font(.caption).foregroundStyle(.white.opacity(0.6)) }
            if let u = c.pageURL, let url = URL(string: u) {
                Link(u.replacingOccurrences(of: "https://", with: ""), destination: url).font(.caption).lineLimit(1).foregroundStyle(Color.cyan)
            }
            if !c.memo.isEmpty { Text(c.memo).font(.subheadline).foregroundStyle(.white.opacity(0.85)).lineLimit(3) }
            if !c.tags.isEmpty { Text(c.tags.map { "#\($0)" }.joined(separator: " ")).font(.subheadline).foregroundStyle(.orange) }
            HStack {
                if let img = c.fullImage {
                    ShareLink(item: Image(uiImage: img), preview: SharePreview(c.siteName ?? "레퍼런스", image: Image(uiImage: img))) {
                        action("공유 · 저장", "square.and.arrow.up")
                    }
                }
                Button { editing = c } label: { action("고치기", "pencil") }
                Button(role: .destructive) { deleting = c } label: { action("지우기", "trash") }
            }
            .padding(.top, 6)
        }
        .foregroundStyle(.white)
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LinearGradient(colors: [.clear, .black.opacity(0.85)], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.25)))
    }

    private func action(_ t: String, _ icon: String) -> some View {
        VStack(spacing: 3) {
            Image(systemName: icon).font(.title3)
            Text(t).font(.caption2.weight(.semibold))
        }
        .frame(maxWidth: .infinity)
        .foregroundStyle(.white.opacity(0.9))
    }
}

/// 두 손가락(또는 두 번 누르기)으로 확대하는 그림. 화면보다 작으면 가운데, 길면 위에서부터 스크롤
struct ZoomableImage: UIViewRepresentable {
    let capture: Capture
    let topInset: CGFloat
    let bottomInset: CGFloat

    func makeUIView(context: Context) -> ZoomScrollView {
        ZoomScrollView(image: capture.fullImage ?? capture.thumbImage)
    }

    func updateUIView(_ v: ZoomScrollView, context: Context) {
        v.setBars(top: topInset, bottom: bottomInset)
    }
}

/// 책장(넘겨보기) 안의 그림: 전체가 보이게 맞추고, 확대하면 알려 준다(확대한 동안 종이가 넘어가지 않게)
struct PageZoomImage: UIViewRepresentable {
    let image: UIImage
    let onZoom: (Bool) -> Void

    func makeUIView(context: Context) -> ZoomScrollView {
        let v = ZoomScrollView(image: image, fitsWhole: true)
        v.onZoom = onZoom
        return v
    }
    func updateUIView(_ v: ZoomScrollView, context: Context) {}
}

final class ZoomScrollView: UIScrollView, UIScrollViewDelegate, UIGestureRecognizerDelegate {
    /// true = 그림 전체가 보이게, false = 가로에 맞춤(긴 그림은 위에서부터 스크롤)
    private let fitsWhole: Bool
    var onZoom: ((Bool) -> Void)?
    private var zoomed = false
    private let imageView: UIImageView
    private var bars = UIEdgeInsets.zero
    private var fitted = CGSize.zero

    init(image: UIImage?, fitsWhole: Bool = false) {
        self.fitsWhole = fitsWhole
        imageView = UIImageView(image: image)
        super.init(frame: .zero)
        delegate = self
        maximumZoomScale = 5
        showsHorizontalScrollIndicator = false
        showsVerticalScrollIndicator = false
        contentInsetAdjustmentBehavior = .never
        addSubview(imageView)
        let double = UITapGestureRecognizer(target: self, action: #selector(doubleTapped(_:)))
        double.numberOfTapsRequired = 2
        double.delegate = self
        addGestureRecognizer(double)
        if fitsWhole { panGestureRecognizer.isEnabled = false }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func setBars(top: CGFloat, bottom: CGFloat) {
        let new = UIEdgeInsets(top: top, left: 0, bottom: bottom, right: 0)
        guard new != bars else { return }
        bars = new
        fitted = .zero
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        // 처음 · 화면을 돌렸을 때만 다시 맞춘다
        guard bounds.width > 0, bounds.height > 0, let size = imageView.image?.size, size.width > 0, size.height > 0 else { return }
        guard fitsWhole ? bounds.size != fitted : bounds.width != fitted.width else { return }
        fitted = bounds.size
        let k = fitsWhole ? min(bounds.width / size.width, bounds.height / size.height) : bounds.width / size.width
        zoomScale = 1
        imageView.frame = CGRect(x: 0, y: 0, width: size.width * k, height: size.height * k)
        contentSize = imageView.frame.size
        center()
        contentOffset = CGPoint(x: -contentInset.left, y: -contentInset.top)
    }

    /// 위 · 아래 막대 사이에서 남는 자리를 반씩 나눠 가운데 놓는다
    private func center() {
        let free = max(0, bounds.height - bars.top - bars.bottom - contentSize.height)
        let side = max(0, bounds.width - contentSize.width) / 2
        contentInset = UIEdgeInsets(top: bars.top + free / 2, left: side, bottom: bars.bottom + free / 2, right: side)
    }

    func viewForZooming(in scrollView: UIScrollView) -> UIView? { imageView }
    func scrollViewDidZoom(_ scrollView: UIScrollView) {
        center()
        let now = zoomScale > 1.01
        guard now != zoomed else { return }
        zoomed = now
        if fitsWhole { panGestureRecognizer.isEnabled = now }
        onZoom?(now)
    }

    // 가장자리를 두 번 눌러도 종이가 넘어가지 않게, 한 번 누르기는 두 번 누르기가 아닐 때만 듣게 한다
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
        (other as? UITapGestureRecognizer)?.numberOfTapsRequired == 1
    }

    @objc private func doubleTapped(_ g: UITapGestureRecognizer) {
        if zoomScale > 1 { setZoomScale(1, animated: true); return }
        let p = g.location(in: imageView)
        let w = bounds.width / 2.5, h = bounds.height / 2.5
        zoom(to: CGRect(x: p.x - w / 2, y: p.y - h / 2, width: w, height: h), animated: true)
    }
}

/// 캡쳐 정보 고치기(스크랩북 · 태그 · 메모 · 주소)
struct EditCaptureSheet: View {
    @Bindable var capture: Capture
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Scrapbook.createdAt) private var books: [Scrapbook]
    @State private var bookUID = "none"
    @State private var tagText = ""

    var body: some View {
        NavigationStack {
            Form {
                Picker("스크랩북", selection: $bookUID) {
                    Text("스크랩북에 넣지 않음").tag("none")
                    ForEach(books, id: \.uid) { b in Text(b.name).tag(b.uid) }
                }
                TextField("태그 (띄어쓰기로 나눔)", text: $tagText)
                TextField("메모", text: $capture.memo, axis: .vertical).lineLimit(2...5)
                TextField("페이지 주소", text: Binding(get: { capture.pageURL ?? "" }, set: { capture.pageURL = $0.isEmpty ? nil : $0 }))
                    .keyboardType(.URL).textInputAutocapitalization(.never)
            }
            .navigationTitle("캡쳐 고치기")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장") {
                        capture.scrapbook = books.first { $0.uid == bookUID }
                        capture.tags = tagText.split(whereSeparator: { $0 == " " || $0 == "," || $0 == "#" }).map(String.init)
                        dismiss()
                    }
                }
            }
            .onAppear {
                bookUID = capture.scrapbook?.uid ?? "none"
                tagText = capture.tags.joined(separator: " ")
            }
        }
    }
}
