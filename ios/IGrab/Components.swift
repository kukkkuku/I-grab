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
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.black.opacity(0.06)))
    }
}

/// 캡쳐 카드 격자. 누르면 크게 보기, 꾹 눌러 끌면 스크랩북 표지에 넣기
struct CaptureGrid: View {
    let captures: [Capture]
    @State private var viewing: ViewerTarget?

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
        ZStack(alignment: .bottomLeading) {
            Theme.pastel(book.name)
            if let img = items.first?.thumbImage {
                Image(uiImage: img).resizable().scaledToFill()
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                    .clipped()
            }
            LinearGradient(colors: [.clear, .black.opacity(0.65)], startPoint: .center, endPoint: .bottom)
            VStack(alignment: .leading, spacing: 1) {
                Text(book.name).font(.subheadline.weight(.bold)).foregroundStyle(.white).lineLimit(2)
                Text("\(items.count)장").font(.caption2).foregroundStyle(.white.opacity(0.8))
            }
            .padding(.leading, 14).padding([.trailing, .bottom], 8)
            HStack(spacing: 0) {
                Theme.spine(book.uid).frame(width: 8)
                LinearGradient(colors: [.black.opacity(0.25), .clear], startPoint: .leading, endPoint: .trailing).frame(width: 6)
                Spacer()
            }
        }
        .aspectRatio(3.0 / 4.0, contentMode: .fit)
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 3, bottomLeadingRadius: 3, bottomTrailingRadius: 9, topTrailingRadius: 9))
        .shadow(color: .black.opacity(0.18), radius: 5, x: 2, y: 3)
        .overlay(
            UnevenRoundedRectangle(topLeadingRadius: 3, bottomLeadingRadius: 3, bottomTrailingRadius: 9, topTrailingRadius: 9)
                .stroke(Theme.clay, lineWidth: highlighted ? 4 : 0)
        )
        .scaleEffect(highlighted ? 1.05 : 1)
        .animation(.easeOut(duration: 0.15), value: highlighted)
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
            Spacer(minLength: 0)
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

    var body: some View {
        VStack(spacing: 4) {
            Image(systemName: (shelf.scrapbooks ?? []).isEmpty ? "folder" : "folder.fill")
                .font(.system(size: 44))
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

/// 이름 받기 창(새 폴더 · 새 스크랩북 · 이름 바꾸기 · 합치기)
struct NameSheet: View {
    let title: String
    @State var name: String
    var shelves: [Shelf] = []
    @State var shelfUID: String? = nil
    var showShelfPicker = false
    var removeLabel: String? = nil
    var onRemove: (() -> Void)? = nil
    let onSave: (String, String?) -> Void
    @Environment(\.dismiss) private var dismiss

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
                        Button(removeLabel, role: .destructive) {
                            onRemove()
                            dismiss()
                        }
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
