import SwiftUI
import SwiftData

/// 담은 캡쳐 저장: 스크랩북을 고르지 않으면 사이트 이름으로 새 스크랩북을 만든다
struct SaveSheet: View {
    let shots: [Shot]
    let site: SiteItem
    let initialBook: Scrapbook?
    let onDone: (Scrapbook?) -> Void

    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Scrapbook.createdAt) private var books: [Scrapbook]

    /// "" = 새 스크랩북, "none" = 넣지 않음, 그 밖 = 스크랩북 uid
    @State private var bookUID = ""
    @State private var memo = ""
    @State private var tagText = ""
    @State private var removed: Set<UUID> = []

    private var kept: [Shot] { shots.filter { !removed.contains($0.id) } }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ForEach(kept) { s in
                                Image(uiImage: s.image).resizable().scaledToFill()
                                    .frame(width: 96, height: 128).clipShape(RoundedRectangle(cornerRadius: 10))
                                    .overlay(alignment: .topTrailing) {
                                        Button { removed.insert(s.id) } label: {
                                            Image(systemName: "xmark.circle.fill").font(.title3).foregroundStyle(.white, .black.opacity(0.6))
                                        }
                                        .padding(4)
                                    }
                            }
                        }
                    }
                }
                Section("어느 스크랩북에 담을까요?") {
                    Picker("스크랩북", selection: $bookUID) {
                        Text("+ 새 스크랩북 만들기 (\(site.name))").tag("")
                        Text("스크랩북에 넣지 않음").tag("none")
                        ForEach(books, id: \.uid) { b in Text(b.name).tag(b.uid) }
                    }
                }
                Section("태그 (띄어쓰기로 나눔)") {
                    TextField("예: 타이포 그리드 다크모드", text: $tagText)
                }
                Section("메모") {
                    TextField("어디가 좋았는지 적어 두기", text: $memo, axis: .vertical).lineLimit(2...5)
                }
            }
            .navigationTitle("캡쳐 저장")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("계속 담기") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("\(kept.count)장 저장") { save() }.disabled(kept.isEmpty)
                }
            }
            .onAppear { bookUID = initialBook?.uid ?? "" }
        }
    }

    private func save() {
        var target: Scrapbook?
        switch bookUID {
        case "none": target = nil
        case "":
            let b = Scrapbook(name: Naming.unique(site.name, taken: books.map(\.name)))
            context.insert(b)
            target = b
        default: target = books.first { $0.uid == bookUID }
        }
        let tags = Array(Set(tagText.split(whereSeparator: { $0 == " " || $0 == "," || $0 == "#" }).map(String.init))).sorted()
        let base = Date()
        for (i, s) in kept.enumerated() {
            let c = Capture(image: s.image, siteName: site.name, siteURL: site.url, pageURL: s.pageURL, imageURL: s.imageURL, scrapbook: target)
            c.memo = memo.trimmingCharacters(in: .whitespacesAndNewlines)
            c.tags = tags
            c.createdAt = base.addingTimeInterval(-Double(i) * 0.001)
            context.insert(c)
        }
        try? context.save()
        dismiss()
        onDone(target)
    }
}
