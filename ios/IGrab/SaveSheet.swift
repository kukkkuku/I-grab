import SwiftUI
import SwiftData

/// 담은 캡쳐 저장: 스크랩북을 고르지 않으면 사이트 이름으로 새 스크랩북을 만든다
struct SaveSheet: View {
    /// 여기서 뺀 그림은 「계속 담기」로 돌아가도 빠져 있다
    @Binding var shots: [Shot]
    /// 아직 받고 있는 그림 수. 다 받을 때까지 저장을 기다린다
    var receiving = 0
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

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ForEach(shots) { s in
                                Image(uiImage: s.image).resizable().scaledToFill()
                                    .frame(width: 96, height: 128).clipShape(RoundedRectangle(cornerRadius: 10))
                                    .allowsHitTesting(false) // 잘려 안 보이는 부분이 옆 그림의 빼기 버튼을 덮지 않게
                                    .overlay(alignment: .topTrailing) {
                                        Button { shots.removeAll { $0.id == s.id } } label: {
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
                    Button("\(shots.count)장 저장") { save() }.disabled(shots.isEmpty || receiving > 0)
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
        for (i, s) in shots.enumerated() {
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
