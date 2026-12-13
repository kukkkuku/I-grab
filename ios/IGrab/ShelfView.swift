import SwiftUI
import SwiftData

/// 스크랩북 탭: 폴더 › 스크랩북 › 캡쳐. shelf가 있으면 그 폴더 안을 보여 준다
struct ShelfView: View {
    var shelf: Shelf? = nil

    @Environment(\.horizontalSizeClass) private var sizeClass
    /// 아이패드처럼 넓은 화면
    private var wide: Bool { sizeClass == .regular }
    @Environment(\.modelContext) private var context
    @Environment(AppState.self) private var state
    @Query(sort: \Shelf.createdAt) private var shelves: [Shelf]
    @Query(sort: \Scrapbook.createdAt) private var books: [Scrapbook]
    @Query(sort: \Capture.createdAt, order: .reverse) private var captures: [Capture]

    @AppStorage("shelfMode") private var mode = "cover"
    @State private var sheet: SheetKind?
    @State private var selecting = false
    @State private var selected: [String] = []
    @State private var dropTarget: String?
    @State private var addingPhotos: Scrapbook?
    @State private var deletingBook: Scrapbook?

    enum SheetKind: Identifiable {
        case newShelf, newBook, editShelf(Shelf), editBook(Scrapbook), merge([Scrapbook]), newBookFor(Capture), newShelfFor(Scrapbook)
        var id: String {
            switch self {
            case .newShelf: return "ns"
            case .newBook: return "nb"
            case .editShelf(let s): return "es" + s.uid
            case .editBook(let b): return "eb" + b.uid
            case .merge: return "m"
            case .newBookFor(let c): return "nbf" + c.uid
            case .newShelfFor(let b): return "nsf" + b.uid
            }
        }
    }

    private var booksHere: [Scrapbook] {
        if let shelf { return books.filter { $0.shelf?.uid == shelf.uid } }
        return books.filter { $0.shelf == nil }
    }
    private var loose: [Capture] { captures.filter { $0.scrapbook == nil } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if shelf == nil { foldersSection }
                booksSection
                if shelf == nil && !loose.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("스크랩북에 넣지 않은 캡쳐 \(loose.count)").font(.subheadline.weight(.bold)).foregroundStyle(.secondary)
                        Text("카드를 꾹 눌러 스크랩북 표지 위로 끌어다 놓으면 들어가요.").font(.caption).foregroundStyle(.secondary)
                        CaptureGrid(captures: loose)
                    }
                }
            }
            .padding(16)
            .padding(.bottom, selecting ? 80 : 0)
        }
        .background(Theme.bg)
        .navigationTitle(shelf?.name ?? "스크랩북")
        .toolbar {
            if let shelf {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { sheet = .editShelf(shelf) } label: { Image(systemName: "ellipsis.circle") }
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if selecting { mergeBar }
        }
        .sheet(item: $sheet) { kind in sheetView(kind) }
        .confirmDeleteBook($deletingBook) { $0.delete(in: context, state: state, withCaptures: $1) }
        .sheet(item: $addingPhotos) { b in
            AddPhotosSheet(book: b)
        }
    }

    // MARK: 폴더

    private var foldersSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("폴더").font(.subheadline.weight(.bold)).foregroundStyle(.secondary)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: wide ? 110 : 80), spacing: 8)], spacing: 8) {
                ForEach(shelves, id: \.uid) { s in
                    NavigationLink { ShelfView(shelf: s) } label: {
                        ShelfIcon(shelf: s, highlighted: dropTarget == "s:" + s.uid)
                    }
                    .buttonStyle(.plain)
                    .dropDestination(for: String.self) { items, _ in
                        moveBooks(items, to: s)
                    } isTargeted: { on in dropTarget = on ? "s:" + s.uid : (dropTarget == "s:" + s.uid ? nil : dropTarget) }
                }
                Button { sheet = .newShelf } label: {
                    VStack(spacing: 4) {
                        Image(systemName: "folder.badge.plus").font(.system(size: 40)).foregroundStyle(.secondary)
                        Text("새 폴더").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 6)
                    .background(RoundedRectangle(cornerRadius: 12).fill(dropTarget == "s:new" ? Theme.claySoft : .clear))
                }
                .buttonStyle(.plain)
                .dropDestination(for: String.self) { items, _ in
                    guard let uid = items.first(where: { $0.hasPrefix("b:") })?.dropFirst(2),
                          let b = books.first(where: { $0.uid == String(uid) }) else { return false }
                    sheet = .newShelfFor(b)
                    return true
                } isTargeted: { on in dropTarget = on ? "s:new" : (dropTarget == "s:new" ? nil : dropTarget) }
            }
        }
    }

    // MARK: 스크랩북

    private var booksSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(shelf == nil && !booksHere.isEmpty ? "스크랩북 · 폴더 밖" : "스크랩북").font(.subheadline.weight(.bold)).foregroundStyle(.secondary)
                Spacer()
                if booksHere.count > 1 && !selecting {
                    Button { selecting = true; selected = [] } label: { Label("합치기", systemImage: "rectangle.stack.badge.plus").font(.caption.weight(.semibold)) }
                }
                Picker("보기", selection: $mode) {
                    Image(systemName: "square.grid.3x2").tag("cover")
                    Image(systemName: "list.bullet").tag("list")
                }
                .pickerStyle(.segmented).frame(width: 96)
            }
            if selecting {
                Text("합칠 스크랩북을 순서대로 고르세요. 처음 고른 스크랩북으로 나머지 캡쳐가 모여요.")
                    .font(.caption).padding(10).frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 10).fill(Theme.claySoft))
            }
            if mode == "cover" {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: wide ? 150 : 104), spacing: wide ? 18 : 12)], spacing: wide ? 22 : 16) {
                    ForEach(booksHere, id: \.uid) { b in bookItem(b) { BookCover(book: b, highlighted: dropTarget == b.uid) } }
                    if !selecting { newBookButton(cover: true) }
                }
            } else {
                VStack(spacing: 8) {
                    ForEach(booksHere, id: \.uid) { b in bookItem(b) { BookRow(book: b, highlighted: dropTarget == b.uid) } }
                    if !selecting { newBookButton(cover: false) }
                }
            }
        }
    }

    @ViewBuilder
    private func bookItem<V: View>(_ b: Scrapbook, @ViewBuilder label: () -> V) -> some View {
        let content = label()
            .overlay(alignment: .topTrailing) {
                if selecting {
                    let n = selected.firstIndex(of: b.uid).map { $0 + 1 }
                    ZStack {
                        Circle().fill(n == nil ? Color.black.opacity(0.3) : Theme.clay)
                        Circle().stroke(.white, lineWidth: 2)
                        if let n { Text("\(n)").font(.caption.bold()).foregroundStyle(.white) }
                    }
                    .frame(width: 24, height: 24).padding(6)
                }
            }
        if selecting {
            Button {
                if let i = selected.firstIndex(of: b.uid) { selected.remove(at: i) } else { selected.append(b.uid) }
            } label: { content }
            .buttonStyle(.plain)
        } else {
            NavigationLink { ScrapbookView(book: b) } label: { content }
                .buttonStyle(.plain)
                .contextMenu {
                    BookMenuItems(book: b, onEdit: { sheet = .editBook(b) }, onDelete: { deletingBook = b })
                }
                .draggable(DragItem.book(b.uid)) { BookCover(book: b).frame(width: 90) }
                .dropDestination(for: String.self) { items, _ in
                    moveCaptures(items, to: b)
                } isTargeted: { on in dropTarget = on ? b.uid : (dropTarget == b.uid ? nil : dropTarget) }
                .overlay(alignment: mode == "cover" ? .topTrailing : .trailing) { bookMenu(b) }
        }
    }

    private func bookMenu(_ b: Scrapbook) -> some View {
        Menu {
            BookMenuItems(book: b, onEdit: { sheet = .editBook(b) }, onDelete: { deletingBook = b })
        } label: {
            Image(systemName: "ellipsis").font(.footnote.weight(.bold))
                .foregroundStyle(mode == "cover" ? Color.white : Color.secondary)
                .frame(width: 28, height: 28)
                .background(Circle().fill(mode == "cover" ? Color.black.opacity(0.5) : Color.clear))
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("「\(b.name)」 더 보기")
    }

    private func newBookButton(cover: Bool) -> some View {
        Button { sheet = .newBook } label: {
            Group {
                if cover {
                    // 스크랩북이 하나도 없을 때도 표지와 같은 크기로 보이게 칸을 먼저 잡는다
                    Color.clear.aspectRatio(3.0 / 4.0, contentMode: .fit)
                        .overlay {
                            VStack(spacing: 4) {
                                Image(systemName: "plus").font(.title)
                                Text("새 스크랩북").font(.caption.weight(.semibold))
                            }
                        }
                        .contentShape(Rectangle())
                } else {
                    Text("+ 새 스크랩북").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).padding(.vertical, 16)
                }
            }
            .foregroundStyle(.secondary)
            .background(RoundedRectangle(cornerRadius: 10).strokeBorder(style: StrokeStyle(lineWidth: 2, dash: [6])).foregroundStyle(dropTarget == "new" ? Theme.clay : Color.secondary.opacity(0.5)))
        }
        .buttonStyle(.plain)
        .dropDestination(for: String.self) { items, _ in
            guard let uid = items.first(where: { $0.hasPrefix("c:") })?.dropFirst(2),
                  let c = captures.first(where: { $0.uid == String(uid) }) else { return false }
            sheet = .newBookFor(c)
            return true
        } isTargeted: { on in dropTarget = on ? "new" : (dropTarget == "new" ? nil : dropTarget) }
    }

    private var mergeBar: some View {
        HStack {
            Button("취소") { selecting = false }.padding(.horizontal)
            Button {
                let picked = selected.compactMap { uid in books.first { $0.uid == uid } }
                selecting = false
                sheet = .merge(picked)
            } label: {
                Text(selected.count < 2 ? "두 권 이상 고르세요" : "\(selected.count)권을 1권으로 합치기")
                    .font(.headline).foregroundStyle(.white).frame(maxWidth: .infinity).padding(.vertical, 14)
                    .background(RoundedRectangle(cornerRadius: 12).fill(Theme.ink.opacity(selected.count < 2 ? 0.4 : 1)))
            }
            .disabled(selected.count < 2)
        }
        .padding(12)
        .background(.bar)
    }

    // MARK: 창

    @ViewBuilder
    private func sheetView(_ kind: SheetKind) -> some View {
        switch kind {
        case .newShelf:
            NameSheet(title: "새 폴더", name: "") { name, _ in context.insert(Shelf(name: name)) }
        case .newShelfFor(let b):
            NameSheet(title: "새 폴더", name: "") { name, _ in
                let s = Shelf(name: name)
                context.insert(s)
                b.shelf = s
                state.show("「\(name)」 폴더를 만들고 넣었어요")
            }
        case .newBook:
            NameSheet(title: "새 스크랩북", name: "") { name, _ in
                context.insert(Scrapbook(name: name, shelf: shelf))
            }
        case .newBookFor(let c):
            NameSheet(title: "새 스크랩북", name: c.siteName ?? "") { name, _ in
                let b = Scrapbook(name: name, shelf: shelf)
                context.insert(b)
                c.scrapbook = b
                state.show("「\(name)」을 만들고 넣었어요")
            }
        case .editShelf(let s):
            NameSheet(title: "폴더 고치기", name: s.name, removeLabel: "폴더 지우기(스크랩북은 남아요)", removeMessage: "안에 든 스크랩북은 폴더 밖으로 나와요.", onRemove: { context.delete(s) }) { name, _ in s.name = name }
        case .editBook(let b):
            NameSheet(title: "스크랩북 고치기", name: b.name, shelves: shelves, shelfUID: b.shelf?.uid, showShelfPicker: true) { name, shelfUID in
                b.name = name
                b.shelf = shelves.first { $0.uid == shelfUID }
            }
        case .merge(let picked):
            NameSheet(title: "스크랩북 \(picked.count)권 합치기", name: picked.first?.name ?? "", shelves: shelves, shelfUID: picked.first?.shelf?.uid, showShelfPicker: true) { name, shelfUID in
                guard let keep = picked.first else { return }
                for b in picked.dropFirst() {
                    for c in b.captures ?? [] { c.scrapbook = keep }
                    context.delete(b)
                }
                keep.name = name
                keep.shelf = shelves.first { $0.uid == shelfUID }
                state.show("\(picked.count)권을 「\(name)」 1권으로 합쳤어요")
            }
        }
    }

    // MARK: 옮기기

    private func moveCaptures(_ items: [String], to b: Scrapbook) -> Bool {
        let uids = items.filter { $0.hasPrefix("c:") }.map { String($0.dropFirst(2)) }
        let found = captures.filter { uids.contains($0.uid) }
        guard !found.isEmpty else { return false }
        for c in found { c.scrapbook = b }
        state.show("「\(b.name)」에 넣었어요")
        return true
    }

    private func moveBooks(_ items: [String], to s: Shelf) -> Bool {
        let uids = items.filter { $0.hasPrefix("b:") }.map { String($0.dropFirst(2)) }
        let found = books.filter { uids.contains($0.uid) }
        guard !found.isEmpty else { return false }
        for b in found { b.shelf = s }
        state.show("「\(s.name)」 폴더에 넣었어요")
        return true
    }
}
