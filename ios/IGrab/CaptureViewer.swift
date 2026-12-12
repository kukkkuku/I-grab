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

    init(captures: [Capture], index: Int) {
        self.captures = captures
        _index = State(initialValue: index)
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            TabView(selection: $index) {
                ForEach(Array(captures.enumerated()), id: \.element.uid) { i, c in
                    ScrollView {
                        if let img = c.fullImage ?? c.thumbImage {
                            Image(uiImage: img).resizable().scaledToFit()
                        }
                    }
                    .tag(i)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            VStack {
                HStack {
                    Button { dismiss() } label: { Image(systemName: "xmark").font(.title3).padding(12) }
                    Spacer()
                    Text("\(index + 1) / \(captures.count)").font(.subheadline.monospacedDigit()).foregroundStyle(.white.opacity(0.7))
                    Spacer()
                    Color.clear.frame(width: 44, height: 44)
                }
                .foregroundStyle(.white)
                Spacer()
                if captures.indices.contains(index) { info(captures[index]) }
            }
        }
        .sheet(item: $editing) { c in EditCaptureSheet(capture: c) }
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
                Button(role: .destructive) {
                    context.delete(c)
                    dismiss()
                } label: { action("지우기", "trash") }
            }
            .padding(.top, 6)
        }
        .foregroundStyle(.white)
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LinearGradient(colors: [.clear, .black.opacity(0.85)], startPoint: .top, endPoint: .center))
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
