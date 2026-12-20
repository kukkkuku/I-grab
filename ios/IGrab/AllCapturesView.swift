import SwiftUI
import SwiftData

/// 전체: 모든 캡쳐를 사이트 · 태그 · 글자로 걸러 보기
struct AllCapturesView: View {
    @Query(sort: \Capture.createdAt, order: .reverse) private var captures: [Capture]
    @Environment(AppState.self) private var state
    @State private var query = ""
    @State private var site = ""
    @State private var tag = ""
    @State private var adding = false

    private var sites: [String] { Array(Set(captures.compactMap(\.siteName))).sorted() }
    private var tags: [String] { Array(Set(captures.flatMap(\.tags))).sorted() }
    private var list: [Capture] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return captures.filter { c in
            (site.isEmpty || c.siteName == site) &&
            (tag.isEmpty || c.tags.contains(tag)) &&
            (q.isEmpty || ([c.memo, c.siteName ?? "", c.scrapbook?.name ?? ""] + c.tags).contains { $0.lowercased().contains(q) })
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if !sites.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            chip("모든 사이트", on: site.isEmpty) { site = "" }
                            ForEach(sites, id: \.self) { s in chip(s, on: site == s) { site = site == s ? "" : s } }
                        }
                    }
                }
                if !tags.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(tags, id: \.self) { t in
                                Button { tag = tag == t ? "" : t } label: {
                                    Text("#\(t)").font(.caption.weight(.semibold))
                                        .padding(.horizontal, 10).padding(.vertical, 5)
                                        .foregroundStyle(tag == t ? .white : Theme.clay)
                                        .background(Capsule().fill(tag == t ? Theme.clay : Theme.claySoft))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                if list.isEmpty {
                    VStack(spacing: 12) {
                        Text(captures.isEmpty ? "아직 모은 캡쳐가 없어요." : "맞는 캡쳐가 없어요.")
                            .font(.subheadline).foregroundStyle(.secondary)
                        if captures.isEmpty {
                            Button("사이트에서 담기") { state.targetBook = nil; state.tab = 1 }
                                .buttonStyle(.borderedProminent)
                        } else {
                            Button("거르기 지우기") { site = ""; tag = ""; query = "" }
                        }
                    }
                    .frame(maxWidth: .infinity).padding(.top, 60)
                } else {
                    Text("\(list.count)장").font(.subheadline.weight(.bold)).foregroundStyle(.secondary)
                    CaptureGrid(captures: list)
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
        .navigationTitle("전체")
        .searchable(text: $query, prompt: "메모 · 태그 · 사이트 찾기")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { adding = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("사진 · 붙여넣기로 담기")
            }
        }
        .sheet(isPresented: $adding) { AddPhotosSheet(book: nil) }
    }

    private func chip(_ t: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(.subheadline.weight(.semibold))
                .padding(.horizontal, 12).padding(.vertical, 7)
                .foregroundStyle(on ? .white : Theme.ink)
                .background(Capsule().fill(on ? Theme.ink : Color.white))
        }
        .buttonStyle(.plain)
    }
}
