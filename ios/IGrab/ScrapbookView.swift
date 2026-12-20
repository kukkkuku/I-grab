import SwiftUI
import SwiftData
import PhotosUI
import UIKit

/// 스크랩북 한 권: 넘겨보기(종이 넘기기) / 카드
struct ScrapbookView: View {
    @Bindable var book: Scrapbook
    @Environment(AppState.self) private var state
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Environment(\.horizontalSizeClass) private var sizeClass
    /// 아이패드처럼 넓은 화면
    private var wide: Bool { sizeClass == .regular }
    @Query(sort: \Shelf.createdAt) private var shelves: [Shelf]
    @AppStorage("bookMode") private var mode = "flip"
    @State private var addingPhotos = false
    @State private var editing = false
    @State private var confirming: Scrapbook?
    /// 지우기로 정한 뒤 화면을 빠져나가면 지운다(보이는 동안 지우면 빈 자료를 그리게 된다)
    @State private var deleteOnExit = false
    @State private var deleteCaptures = false
    @State private var viewing: ViewerTarget?
    /// 넘겨보기에서 펴 둔 쪽(0 = 표지)
    @State private var page = 0

    var body: some View {
        let items = book.sortedCaptures
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Picker("보기", selection: $mode) {
                    Label("넘겨보기", systemImage: "book").tag("flip")
                    Label("카드", systemImage: "square.grid.2x2").tag("cards")
                }
                .pickerStyle(.segmented)
                HStack(spacing: 8) {
                    Button {
                        state.targetBook = book
                        state.tab = 1
                    } label: {
                        Label("사이트에서 담기", systemImage: "globe").font(.subheadline.weight(.bold))
                            .frame(maxWidth: .infinity).padding(.vertical, 11)
                            .foregroundStyle(.white).background(RoundedRectangle(cornerRadius: 12).fill(Theme.ink))
                    }
                    Button { addingPhotos = true } label: {
                        Label("사진 · 붙여넣기", systemImage: "photo.badge.plus").font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity).padding(.vertical, 11)
                            .background(RoundedRectangle(cornerRadius: 12).stroke(Color.secondary.opacity(0.4)))
                    }
                    .buttonStyle(.plain)
                }
                if items.isEmpty {
                    VStack(spacing: 10) {
                        BookCover(book: book).frame(width: 110)
                        Text("아직 빈 스크랩북이에요. 위 버튼으로 캡쳐를 담아 보세요.").font(.subheadline).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity).padding(.top, 30)
                } else if mode == "flip" {
                    BookPager(title: book.name, captures: items, page: $page) { i in
                        viewing = ViewerTarget(captures: items, index: i)
                    }
                    // 이름이나 담긴 그림이 바뀌면 새로 그린다(지운 그림을 계속 붙들지 않게)
                    .id([book.name] + items.map(\.uid))
                        .modifier(PageShape(wide: wide))
                        .clipShape(RoundedRectangle(cornerRadius: 20))
                        .frame(maxWidth: .infinity)
                        // 아이패드에서는 화면 높이에 맞춰 크게, 책 비율로 보여 준다
                        .containerRelativeFrame(.vertical) { h, _ in wide ? min(max(h - 140, 480), 960) : min(max(h - 150, 460), 640) }
                } else {
                    CaptureGrid(captures: items)
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
        .navigationTitle(book.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    ExportMenuItems(captures: items, name: book.name, whole: true)
                } label: { Image(systemName: "square.and.arrow.up") }
                .disabled(items.isEmpty)
                .accessibilityLabel("스크랩북 전체 공유 · 다운로드")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    BookMenuItems(book: book, shelves: shelves, onEdit: { editing = true }, onDelete: { confirming = book })
                } label: { Image(systemName: "ellipsis") }
                .accessibilityLabel("스크랩북 더 보기")
            }
        }
        .sheet(isPresented: $addingPhotos) { AddPhotosSheet(book: book) }
        .fullScreenCover(item: $viewing) { v in CaptureViewer(captures: v.captures, index: v.index) }
        .sheet(isPresented: $editing) {
            NameSheet(title: "스크랩북 고치기", name: book.name, shelves: shelves, shelfUID: book.shelf?.uid, showShelfPicker: true) { name, shelfUID in
                book.name = name
                book.shelf = shelves.first { $0.uid == shelfUID }
            }
        }
        .confirmDeleteBook($confirming) { _, withCaptures in
            deleteCaptures = withCaptures
            deleteOnExit = true
            dismiss()
        }
        .onDisappear {
            if deleteOnExit { book.delete(in: context, state: state, withCaptures: deleteCaptures) }
        }
    }
}

/// 아이패드는 책 비율, 폰은 남는 자리를 다 쓴다
private struct PageShape: ViewModifier {
    let wide: Bool
    func body(content: Content) -> some View {
        if wide { content.aspectRatio(0.72, contentMode: .fit) } else { content.frame(maxHeight: .infinity) }
    }
}

// MARK: - 책처럼 넘겨 보기(UIPageViewController의 종이 넘기기)

struct BookPager: UIViewControllerRepresentable {
    let title: String
    let captures: [Capture]
    @Binding var page: Int
    /// 크게 보기(몇 번째 그림인지)
    let onOpen: (Int) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIViewController(context: Context) -> UIPageViewController {
        let pvc = UIPageViewController(transitionStyle: .pageCurl, navigationOrientation: .horizontal, options: [.spineLocation: NSNumber(value: UIPageViewController.SpineLocation.min.rawValue)])
        pvc.dataSource = context.coordinator
        pvc.delegate = context.coordinator
        context.coordinator.pvc = pvc
        pvc.view.backgroundColor = UIColor(red: 0.17, green: 0.16, blue: 0.15, alpha: 1)
        pvc.setViewControllers([context.coordinator.page(min(page, captures.count))], direction: .forward, animated: false)
        return pvc
    }

    func updateUIViewController(_ pvc: UIPageViewController, context: Context) {
        context.coordinator.parent = self
    }

    final class Coordinator: NSObject, UIPageViewControllerDataSource, UIPageViewControllerDelegate {
        var parent: BookPager
        weak var pvc: UIPageViewController?
        init(_ p: BookPager) { parent = p }

        /// 0 = 표지, 1... = 캡쳐
        func page(_ i: Int) -> UIViewController {
            let view: AnyView
            if i == 0 {
                view = AnyView(BookCoverPage(title: parent.title, captures: parent.captures))
            } else {
                view = AnyView(BookPage(capture: parent.captures[i - 1], number: i, total: parent.captures.count,
                                        onZoom: { [weak self] zoomed in
                                            // 확대한 동안에는 끌기가 그림을 움직이고 종이는 넘어가지 않는다
                                            self?.pvc?.gestureRecognizers.forEach { $0.isEnabled = !zoomed }
                                        },
                                        onOpen: { [weak self] in self?.parent.onOpen(i - 1) }))
            }
            let vc = UIHostingController(rootView: view)
            vc.view.tag = i
            vc.view.backgroundColor = UIColor(red: 0.984, green: 0.973, blue: 0.949, alpha: 1)
            return vc
        }

        func pageViewController(_ pvc: UIPageViewController, viewControllerBefore vc: UIViewController) -> UIViewController? {
            let i = vc.view.tag
            return i > 0 ? page(i - 1) : nil
        }

        func pageViewController(_ pvc: UIPageViewController, viewControllerAfter vc: UIViewController) -> UIViewController? {
            let i = vc.view.tag
            return i < parent.captures.count ? page(i + 1) : nil
        }

        func pageViewController(_ pvc: UIPageViewController, didFinishAnimating finished: Bool, previousViewControllers: [UIViewController], transitionCompleted completed: Bool) {
            if completed, let i = pvc.viewControllers?.first?.view.tag { parent.page = i }
        }
    }
}

struct BookCoverPage: View {
    let title: String
    let captures: [Capture]

    var body: some View {
        GeometryReader { geo in page(gridWidth: geo.size.height * 0.5) }
    }

    private func page(gridWidth: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                ForEach(captures.prefix(4), id: \.uid) { c in
                    Color.gray.opacity(0.2).aspectRatio(3.0 / 4.0, contentMode: .fit)
                        .overlay(alignment: .top) {
                            if let img = c.thumbImage { Image(uiImage: img).resizable().scaledToFill() }
                        }
                        .clipShape(RoundedRectangle(cornerRadius: 6))
                }
            }
            .frame(maxWidth: gridWidth)
            Spacer()
            Text("I-grab 레퍼런스").font(.subheadline.weight(.semibold)).foregroundStyle(Color.orange)
            Text(title).font(.largeTitle.bold()).foregroundStyle(.white).minimumScaleFactor(0.6)
            Text("\(captures.count)장").font(.subheadline).foregroundStyle(.white.opacity(0.6))
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Theme.ink)
    }
}

struct BookPage: View {
    let capture: Capture
    let number: Int
    let total: Int
    let onZoom: (Bool) -> Void
    let onOpen: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let img = capture.fullImage ?? capture.thumbImage {
                PageZoomImage(image: img, onZoom: onZoom)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .overlay(alignment: .topTrailing) {
                        Button(action: onOpen) {
                            Image(systemName: "arrow.up.left.and.arrow.down.right").font(.subheadline.weight(.bold))
                                .foregroundStyle(.white).frame(width: 40, height: 40)
                                .background(Circle().fill(.black.opacity(0.55)))
                                .padding(6).contentShape(Rectangle())
                        }
                        .accessibilityLabel("화면 가득 크게 보기")
                    }
            }
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(capture.siteName ?? "사이트 없음").font(.subheadline.weight(.bold))
                    if !capture.memo.isEmpty { Text(capture.memo).font(.caption).foregroundStyle(.secondary).lineLimit(2) }
                    if !capture.tags.isEmpty { Text(capture.tags.map { "#\($0)" }.joined(separator: " ")).font(.caption).foregroundStyle(Theme.clay) }
                    if let u = capture.pageURL { Text(u.replacingOccurrences(of: "https://", with: "")).font(.caption2).foregroundStyle(.secondary).lineLimit(1) }
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    HStack(spacing: 4) {
                        icon("square.and.arrow.up", "이 그림 공유") { Export.share([capture], name: capture.scrapbook?.name ?? "I-grab") }
                        icon("arrow.down.to.line", "이 그림 다운로드") { Export.save([capture]) }
                    }
                    Text("\(number) / \(total)").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                }
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(red: 0.984, green: 0.973, blue: 0.949))
    }

    private func icon(_ name: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: name).font(.body.weight(.medium)).foregroundStyle(Theme.ink)
                .frame(width: 44, height: 40).contentShape(Rectangle())
        }
        .accessibilityLabel(label)
    }
}

// MARK: - 사진 · 붙여넣기로 넣기

struct AddPhotosSheet: View {
    let book: Scrapbook?
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var state
    @State private var picks: [PhotosPickerItem] = []
    @State private var images: [UIImage] = []
    @State private var message = ""

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                if images.isEmpty {
                    Text("Safari에서 캡쳐한 화면이나 복사한 그림을 넣어요.").font(.subheadline).foregroundStyle(.secondary).padding(.top, 20)
                } else {
                    ScrollView(.horizontal) {
                        HStack {
                            ForEach(images.indices, id: \.self) { i in
                                Image(uiImage: images[i]).resizable().scaledToFill().frame(width: 100, height: 140).clipShape(RoundedRectangle(cornerRadius: 10))
                            }
                        }
                        .padding(.horizontal)
                    }
                }
                HStack {
                    Button {
                        let got = UIPasteboard.general.images ?? []
                        if got.isEmpty { message = "복사한 그림이 없어요." } else { images += got; message = "" }
                    } label: { Label("붙여넣기", systemImage: "doc.on.clipboard").frame(maxWidth: .infinity) }
                        .buttonStyle(.bordered)
                    PhotosPicker(selection: $picks, maxSelectionCount: 30, matching: .images) {
                        Label("사진 고르기", systemImage: "photo.on.rectangle").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)
                }
                .padding(.horizontal)
                if !message.isEmpty { Text(message).font(.caption).foregroundStyle(.red) }
                Spacer()
            }
            .navigationTitle(book.map { "「\($0.name)」에 넣기" } ?? "캡쳐 넣기")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("취소") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("\(images.count)장 저장") { save() }.disabled(images.isEmpty)
                }
            }
            .onChange(of: picks) { _, items in
                Task {
                    for it in items {
                        if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) { images.append(img) }
                    }
                    picks = []
                }
            }
        }
    }

    private func save() {
        var target = book
        if target == nil {
            let all = (try? context.fetch(FetchDescriptor<Scrapbook>())) ?? []
            let b = Scrapbook(name: Naming.unique(Naming.dateBookName(), taken: all.map(\.name)))
            context.insert(b)
            target = b
        }
        let base = Date()
        for (i, img) in images.enumerated() {
            let c = Capture(image: img, siteName: nil, siteURL: nil, pageURL: nil, imageURL: nil, scrapbook: target)
            c.createdAt = base.addingTimeInterval(-Double(i) * 0.001)
            context.insert(c)
        }
        state.show("\(images.count)장을 넣었어요")
        dismiss()
    }
}
