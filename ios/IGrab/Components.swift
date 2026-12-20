import SwiftUI
import SwiftData

/// 캡쳐 카드(3:4 썸네일 + 사이트 · 태그)
struct CaptureCard: View {
    let capture: Capture
    var showSite = true

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.gray.opacity(0.12)
                .aspectRatio(3.0 / 4.0, contentMode: .fit)
                .overlay(alignment: .top) {
                    if let img = capture.thumbImage {
                        Image(uiImage: img).resizable().scaledToFill()
                    }
                }
                .clipped()
            VStack(alignment: .leading, spacing: 2) {
                if showSite {
                    Text(capture.siteName ?? "사이트 없음")
                        .font(.caption2.weight(.semibold)).foregroundStyle(.secondary).lineLimit(1)
                }
                if !capture.tags.isEmpty {
                    Text(capture.tags.map { "#\($0)" }.joined(separator: " "))
                        .font(.caption2).foregroundStyle(Theme.clay).lineLimit(1)
                } else if !capture.memo.isEmpty {
                    Text(capture.memo).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 34, alignment: .leading)
            .padding(.horizontal, 9).padding(.vertical, 6)
        }
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .contentShape(Rectangle())
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.black.opacity(0.06)))
    }
}

/// 캡쳐 카드 격자. 누르면 크게 보기, 꾹 눌러 끌면 스크랩북 표지에 넣기
struct CaptureGrid: View {
    let captures: [Capture]
    @State private var viewing: ViewerTarget?
    @Query(sort: \Scrapbook.createdAt) private var books: [Scrapbook]

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 10)], spacing: 10) {
            ForEach(Array(captures.enumerated()), id: \.element.uid) { i, c in
                Button { viewing = ViewerTarget(captures: captures, index: i) } label: {
                    CaptureCard(capture: c)
                }
                .buttonStyle(.plain)
                .draggable(DragItem.capture(c.uid)) {
                    CaptureCard(capture: c).frame(width: 110)
                }
                .contextMenu {
                    ExportMenuItems(captures: [c], name: c.scrapbook?.name ?? c.siteName ?? "I-grab")
                    // 끌어 넣기를 몰라도 옮길 수 있게
                    if !books.isEmpty {
                        Menu("스크랩북에 넣기", systemImage: "book.closed") {
                            ForEach(books.filter { $0.uid != c.scrapbook?.uid }, id: \.uid) { b in
                                Button(b.name) { c.scrapbook = b }
                            }
                            if c.scrapbook != nil {
                                Divider()
                                Button("스크랩북에서 빼기") { c.scrapbook = nil }
                            }
                        }
                    }
                }
            }
        }
        .fullScreenCover(item: $viewing) { t in
            CaptureViewer(captures: t.captures, index: t.index)
        }
    }
}

struct ViewerTarget: Identifiable {
    let id = UUID()
    let captures: [Capture]
    let index: Int
}

/// 끌어 넣기에 쓰는 표시(캡쳐 또는 스크랩북의 uid)
enum DragItem {
    static func capture(_ uid: String) -> String { "c:" + uid }
    static func book(_ uid: String) -> String { "b:" + uid }
}

/// 스크랩북 표지: 왼쪽 책등 + 맨 앞 캡쳐 + 제목
struct BookCover: View {
    let book: Scrapbook
    var highlighted = false

    var body: some View {
        let items = book.sortedCaptures
        // 크기는 바탕색이 정하고 그림은 그 위에 얹는다(가로로 긴 그림이 표지를 늘리지 않게)
        Theme.pastel(book.name)
            .aspectRatio(3.0 / 4.0, contentMode: .fit)
            .overlay(alignment: .top) {
                if let img = items.first?.thumbImage {
                    Image(uiImage: img).resizable().scaledToFill()
                }
            }
            .clipped()
            .overlay { coverText(count: items.count) }
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 3, bottomLeadingRadius: 3, bottomTrailingRadius: 9, topTrailingRadius: 9))
            .contentShape(Rectangle())
            .shadow(color: .black.opacity(0.18), radius: 5, x: 2, y: 3)
            .overlay(
                UnevenRoundedRectangle(topLeadingRadius: 3, bottomLeadingRadius: 3, bottomTrailingRadius: 9, topTrailingRadius: 9)
                    .stroke(Theme.clay, lineWidth: highlighted ? 4 : 0)
            )
            .scaleEffect(highlighted ? 1.05 : 1)
            .animation(.easeOut(duration: 0.15), value: highlighted)
    }

    private func coverText(count: Int) -> some View {
        ZStack(alignment: .bottomLeading) {
            LinearGradient(colors: [.clear, .black.opacity(0.65)], startPoint: .center, endPoint: .bottom)
            VStack(alignment: .leading, spacing: 1) {
                Text(book.name).font(.subheadline.weight(.bold)).foregroundStyle(.white).lineLimit(2)
                Text("\(count)장").font(.caption2).foregroundStyle(.white.opacity(0.8))
            }
            .padding(.leading, 14).padding([.trailing, .bottom], 8)
            HStack(spacing: 0) {
                Theme.spine(book.uid).frame(width: 8)
                LinearGradient(colors: [.black.opacity(0.25), .clear], startPoint: .leading, endPoint: .trailing).frame(width: 6)
                Spacer()
            }
        }
    }
}

/// 스크랩북 리스트 카드(독서 아틀라스 서재와 같은 모양)
struct BookRow: View {
    let book: Scrapbook
    var highlighted = false

    var body: some View {
        let items = book.sortedCaptures
        let sites = Array(Set(items.compactMap(\.siteName))).sorted()
        HStack(spacing: 12) {
            Color.gray.opacity(0.15)
                .frame(width: 62, height: 84)
                .overlay {
                    if let img = items.first?.thumbImage {
                        Image(uiImage: img).resizable().scaledToFill()
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 6))
                .shadow(color: .black.opacity(0.18), radius: 3, y: 2)
            VStack(alignment: .leading, spacing: 3) {
                Text("\(Naming.date(book.createdAt)) 만듦" + (sites.isEmpty ? "" : " · " + sites.prefix(2).joined(separator: ", ")))
                    .font(.caption).foregroundStyle(.secondary).lineLimit(1)
                Text(book.name).font(.body.weight(.bold)).lineLimit(2)
                Text("캡쳐 \(items.count)장")
                    .font(.caption.weight(.heavy)).foregroundStyle(Theme.clay)
                    .padding(.horizontal, 8).padding(.vertical, 2)
                    .background(Capsule().fill(Theme.claySoft))
            }
            Spacer(minLength: 36) // 오른쪽 ⋯ 버튼 자리
        }
        .padding(8)
        .background(Theme.paper)
        .overlay(alignment: .leading) { Theme.spine(book.uid).frame(width: 6) }
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(highlighted ? Theme.clay : Color.black.opacity(0.08), lineWidth: highlighted ? 3 : 1))
    }
}

/// 폴더 아이콘(폴더 안 스크랩북 수)
struct ShelfIcon: View {
    let shelf: Shelf
    var highlighted = false
    /// 아이폰 글자 크기 설정을 따라 아이콘도 커진다
    @ScaledMetric(relativeTo: .largeTitle) private var iconSize: CGFloat = 44

    var body: some View {
        VStack(spacing: 4) {
            Image(systemName: (shelf.scrapbooks ?? []).isEmpty ? "folder" : "folder.fill")
                .font(.system(size: iconSize))
                .foregroundStyle(Theme.pastel(shelf.uid).opacity(1), Theme.spine(shelf.uid))
                .symbolRenderingMode(.palette)
                .scaleEffect(highlighted ? 1.15 : 1)
            Text(shelf.name).font(.caption.weight(.semibold)).lineLimit(1)
            Text("\((shelf.scrapbooks ?? []).count)권").font(.caption2).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 6)
        .background(RoundedRectangle(cornerRadius: 12).fill(highlighted ? Theme.claySoft : .clear))
        .animation(.easeOut(duration: 0.15), value: highlighted)
    }
}

/// 스크랩북 ⋯ 메뉴에 들어가는 항목(목록 · 꾹 누르기 · 스크랩북 안에서 같이 쓴다)
struct BookMenuItems: View {
    let book: Scrapbook
    var shelves: [Shelf] = []
    let onEdit: () -> Void
    let onDelete: () -> Void

    var body: some View {
        ExportMenuItems(captures: book.sortedCaptures, name: book.name, whole: true)
        Divider()
        if !shelves.isEmpty {
            Menu("폴더로 옮기기", systemImage: "folder") {
                ForEach(shelves.filter { $0.uid != book.shelf?.uid }, id: \.uid) { s in
                    Button(s.name) { book.shelf = s }
                }
                if book.shelf != nil {
                    Divider()
                    Button("폴더 밖으로 빼기") { book.shelf = nil }
                }
            }
        }
        Button("이름 · 폴더 바꾸기", systemImage: "pencil", action: onEdit)
        Button("스크랩북 지우기", systemImage: "trash", role: .destructive, action: onDelete)
    }
}

extension View {
    /// 스크랩북을 지우기 전에 묻는다. onDelete의 두 번째 값이 true면 캡쳐까지 지운다
    func confirmDeleteBook(_ book: Binding<Scrapbook?>, onDelete: @escaping (Scrapbook, Bool) -> Void) -> some View {
        alert("「\(book.wrappedValue?.name ?? "")」 스크랩북을 지울까요?",
              isPresented: Binding(get: { book.wrappedValue != nil }, set: { if !$0 { book.wrappedValue = nil } }),
              presenting: book.wrappedValue) { b in
            let n = (b.captures ?? []).count
            if n == 0 {
                Button("지우기", role: .destructive) { onDelete(b, false) }
            } else {
                Button("스크랩북만 지우기") { onDelete(b, false) }
                Button("캡쳐 \(n)장까지 모두 지우기", role: .destructive) { onDelete(b, true) }
            }
            Button("취소", role: .cancel) {}
        } message: { b in
            let n = (b.captures ?? []).count
            Text(n == 0 ? "빈 스크랩북이에요." : "스크랩북만 지우면 캡쳐 \(n)장은 「스크랩북에 넣지 않은 캡쳐」로 남아요. 캡쳐까지 지우면 되돌릴 수 없어요.")
        }
    }
}

/// 이름 받기 창(새 폴더 · 새 스크랩북 · 이름 바꾸기 · 합치기)
struct NameSheet: View {
    let title: String
    @State var name: String
    var shelves: [Shelf] = []
    @State var shelfUID: String? = nil
    var showShelfPicker = false
    var removeLabel: String? = nil
    var removeMessage = ""
    var onRemove: (() -> Void)? = nil
    let onSave: (String, String?) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var confirmingRemove = false

    var body: some View {
        NavigationStack {
            Form {
                TextField("이름", text: $name)
                if showShelfPicker && !shelves.isEmpty {
                    Picker("폴더", selection: $shelfUID) {
                        Text("폴더 밖").tag(String?.none)
                        ForEach(shelves, id: \.uid) { s in Text(s.name).tag(Optional(s.uid)) }
                    }
                }
                if let removeLabel, let onRemove {
                    Section {
                        Button(removeLabel, role: .destructive) { confirmingRemove = true }
                            .alert("정말 지울까요?", isPresented: $confirmingRemove) {
                                Button("지우기", role: .destructive) {
                                    onRemove()
                                    dismiss()
                                }
                                Button("취소", role: .cancel) {}
                            } message: { Text(removeMessage) }
                    }
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("취소") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장") {
                        onSave(name.trimmingCharacters(in: .whitespaces), shelfUID)
                        dismiss()
                    }
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        .presentationDetents([.medium])
    }
}
