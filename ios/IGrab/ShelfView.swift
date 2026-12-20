import SwiftUI
import SwiftData
import UniformTypeIdentifiers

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
    @State private var addingLoose = false
    @State private var importing = false
    @State private var restoreMessage: String?
    @State private var syncing = false // 「기기 간 동기화」 창
    @ObservedObject private var sync = SyncManager.shared
    /// 백업 안내를 이번에는 닫아 둠
    @State private var backupTipClosed = false
    /// 마지막 백업 시각(Backup.export가 적는다). 바뀌면 안내가 바로 사라지게 여기서 지켜본다
    @AppStorage(Backup.lastKey) private var lastBackup: Double = 0
    private var daysSinceBackup: Int? {
        lastBackup > 0 ? Calendar.current.dateComponents([.day], from: Date(timeIntervalSince1970: lastBackup), to: Date()).day : nil
    }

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
                if shelf == nil && !captures.isEmpty && !backupTipClosed && !sync.signedIn && (daysSinceBackup ?? 999) >= 14 { backupTip }
                if shelf == nil && !shelves.isEmpty { foldersSection }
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
            if shelf == nil {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("사이트에서 담기", systemImage: "globe") { state.targetBook = nil; state.tab = 1 }
                        Button("사진 · 붙여넣기", systemImage: "photo.badge.plus") { addingLoose = true }
                        Divider()
                        Button("새 스크랩북", systemImage: "book.closed") { sheet = .newBook }
                        Button("새 폴더", systemImage: "folder.badge.plus") { sheet = .newShelf }
                    } label: { Image(systemName: "plus") }
                    .accessibilityLabel("담기 · 새로 만들기")
                }
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    if let shelf {
                        Button("폴더 고치기", systemImage: "pencil") { sheet = .editShelf(shelf) }
                    }
                    if booksHere.count > 1 {
                        Button("스크랩북 합치기", systemImage: "rectangle.stack.badge.plus") { selecting = true; selected = [] }
                    }
                    if shelf == nil {
                        Divider()
                        Button(sync.signedIn ? "기기 간 동기화 · 켜짐" : "기기 간 동기화", systemImage: "arrow.triangle.2.circlepath.icloud") { syncing = true }
                        Button("백업 파일 만들기", systemImage: "square.and.arrow.up.on.square") { Backup.export(context) }
                        Button("백업 가져오기", systemImage: "square.and.arrow.down.on.square") { importing = true }
                    }
                } label: { Image(systemName: "ellipsis.circle") }
                .accessibilityLabel("더 보기")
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
        .sheet(isPresented: $addingLoose) { AddPhotosSheet(book: nil) }
        .sheet(isPresented: $syncing) { SyncView() }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            if case .success(let url) = result { restoreMessage = Backup.restore(from: url, into: context) }
        }
        .alert(restoreMessage ?? "", isPresented: Binding(get: { restoreMessage != nil }, set: { if !$0 { restoreMessage = nil } })) {
            Button("확인") { restoreMessage = nil }
        }
    }

    // MARK: 백업 안내

    /// 자료가 이 폰에만 있으니 가끔 백업하라고 알려 준다(마지막 백업 뒤 14일)
    private var backupTip: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "externaldrive.badge.exclamationmark").foregroundStyle(Theme.clay)
            VStack(alignment: .leading, spacing: 6) {
                Text(daysSinceBackup.map { "백업한 지 \($0)일 지났어요" } ?? "아직 백업하지 않았어요").font(.subheadline.weight(.bold))
                Text("캡쳐는 이 아이폰에만 있어요. 구글로 로그인해 기기 간 동기화를 켜면 드라이브에 자동으로 보관되고, 백업 파일을 iCloud Drive에 저장해 둘 수도 있어요.")
                    .font(.caption).foregroundStyle(.secondary)
                HStack(spacing: 16) {
                    Button("동기화 켜기") { syncing = true }
                    Button("백업 파일 만들기") { Backup.export(context) }
                }
                    .font(.subheadline.weight(.semibold)).padding(.top, 2)
            }
            Spacer(minLength: 0)
            Button { backupTipClosed = true } label: {
                Image(systemName: "xmark").font(.caption.weight(.bold)).foregroundStyle(.secondary).frame(width: 44, height: 44)
            }
            .accessibilityLabel("백업 안내 닫기")
            .padding(.top, -12).padding(.trailing, -12)
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 14).fill(Theme.claySoft))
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
                    BookMenuItems(book: b, shelves: shelves, onEdit: { sheet = .editBook(b) }, onDelete: { deletingBook = b })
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
            BookMenuItems(book: b, shelves: shelves, onEdit: { sheet = .editBook(b) }, onDelete: { deletingBook = b })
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
