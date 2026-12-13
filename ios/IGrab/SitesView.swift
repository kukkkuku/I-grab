import SwiftUI
import SwiftData

/// 사이트 목록: 누르면 앱 안 브라우저로 열린다
struct SitesView: View {
    @Environment(\.modelContext) private var context
    @Environment(AppState.self) private var state
    @Query(sort: \SiteItem.order) private var sites: [SiteItem]
    @Query private var captures: [Capture]
    @State private var category = ""
    @State private var editing: SiteItem?
    @State private var adding = false
    @State private var link = ""
    @State private var linkError = ""
    @FocusState private var typing: Bool

    private var shown: [SiteItem] { sites.filter { !$0.hidden } }
    private var categories: [String] {
        var seen: [String] = []
        for s in shown where !seen.contains(s.category) { seen.append(s.category) }
        return seen
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let b = state.targetBook {
                    HStack {
                        Text("담을 스크랩북: ").font(.subheadline) + Text(b.name).font(.subheadline.bold())
                        Spacer()
                        Button("그만 담기") { state.targetBook = nil }.font(.caption)
                    }
                    .padding(12).background(RoundedRectangle(cornerRadius: 12).fill(Theme.claySoft))
                }
                linkBox
                Text("추천 사이트").font(.headline).padding(.top, 10)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        chip("전체", on: category.isEmpty) { category = "" }
                        ForEach(categories, id: \.self) { c in chip(c, on: category == c) { category = c } }
                    }
                }
                ForEach(shown.filter { category.isEmpty || $0.category == category }, id: \.uid) { s in
                    row(s)
                }
                Button { adding = true } label: {
                    Label("사이트 추가", systemImage: "plus").font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity).padding(.vertical, 14)
                        .background(RoundedRectangle(cornerRadius: 14).strokeBorder(style: StrokeStyle(lineWidth: 2, dash: [6])).foregroundStyle(.secondary.opacity(0.5)))
                }
                .buttonStyle(.plain).foregroundStyle(.secondary)
            }
            .padding(16)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.bg)
        .navigationTitle("사이트")
        .sheet(item: $editing) { s in SiteEditSheet(site: s) }
        .sheet(isPresented: $adding) { SiteEditSheet(site: nil, nextOrder: (sites.map(\.order).max() ?? 0) + 1) }
    }

    /// 주소를 붙여넣거나 적어서 바로 연다
    private var linkBox: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("링크로 열기").font(.headline)
            HStack(spacing: 8) {
                HStack(spacing: 8) {
                    Image(systemName: "link").foregroundStyle(.secondary)
                    TextField("주소를 넣으세요", text: $link)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .submitLabel(.go).focused($typing).onSubmit { open(link) }
                    if !link.isEmpty {
                        Button { link = ""; linkError = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(.tertiary) }
                            .buttonStyle(.plain).accessibilityLabel("지우기")
                    }
                }
                .padding(.horizontal, 12).frame(height: 46)
                .background(RoundedRectangle(cornerRadius: 12).fill(Theme.bg))
                if link.isEmpty {
                    // 시스템 붙여넣기 버튼이라 「붙여넣기 허용」을 묻지 않는다
                    PasteButton(payloadType: String.self) { texts in
                        let t = texts.first ?? ""
                        DispatchQueue.main.async { link = t; open(t) }
                    }
                    .labelStyle(.titleOnly).buttonBorderShape(.roundedRectangle(radius: 12)).tint(Theme.ink)
                } else {
                    Button { open(link) } label: {
                        Text("열기").font(.subheadline.weight(.bold)).foregroundStyle(.white)
                            .padding(.horizontal, 18).frame(height: 46)
                            .background(RoundedRectangle(cornerRadius: 12).fill(Theme.ink))
                    }
                    .buttonStyle(.plain)
                }
            }
            if !linkError.isEmpty { Text(linkError).font(.caption).foregroundStyle(.red) }
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 16).fill(Color.white))
    }

    private func open(_ text: String) {
        guard let u = Naming.firstURL(text) else {
            linkError = "사이트 주소를 찾지 못했어요. 예: cosmos.so"
            return
        }
        linkError = ""
        link = ""
        typing = false
        // 목록에 있는 사이트의 링크면 그 이름으로 담는다. 목록에는 넣지 않는다(메뉴에서 따로 추가)
        let host = Naming.siteHost(u)
        let known = sites.first { Naming.siteHost($0.url) == host }
        state.browsing = SiteItem(name: known?.name ?? Naming.host(u), url: u, category: known?.category ?? "기타", order: 0)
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

    private func row(_ s: SiteItem) -> some View {
        let n = captures.filter { $0.siteName == s.name }.count
        return HStack(spacing: 0) {
            Button { state.browsing = s } label: {
                HStack(spacing: 12) {
                    Text(String(s.name.replacingOccurrences(of: "The ", with: "").prefix(1)).uppercased())
                        .font(.title3.bold()).foregroundStyle(Theme.ink.opacity(0.8))
                        .frame(width: 44, height: 44).background(RoundedRectangle(cornerRadius: 14).fill(Theme.pastel(s.name)))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.name).font(.body.weight(.bold)).foregroundStyle(Theme.ink)
                        (Text(s.category).foregroundStyle(Theme.clay).bold() + Text(" · " + (s.note.isEmpty ? Naming.host(s.url) : s.note)).foregroundStyle(.secondary))
                            .font(.caption).lineLimit(1)
                    }
                    Spacer(minLength: 0)
                    if n > 0 {
                        Text("\(n)장").font(.caption.bold()).foregroundStyle(Theme.clay)
                            .padding(.horizontal, 8).padding(.vertical, 3).background(Capsule().fill(Theme.claySoft))
                    }
                }
                .padding(.vertical, 12).padding(.leading, 12)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Menu {
                Button("고치기", systemImage: "pencil") { editing = s }
                Button("Safari로 열기", systemImage: "safari") { if let u = URL(string: s.url) { UIApplication.shared.open(u) } }
                Button(s.builtin ? "목록에서 숨기기" : "지우기", systemImage: "trash", role: .destructive) {
                    if s.builtin { s.hidden = true } else { context.delete(s) }
                }
            } label: { Image(systemName: "ellipsis").frame(width: 54, height: 44).contentShape(Rectangle()).foregroundStyle(.secondary) }
        }
        .background(RoundedRectangle(cornerRadius: 16).fill(Color.white))
    }
}

struct SiteEditSheet: View {
    let site: SiteItem?
    var nextOrder: Int = 100
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var url = ""
    @State private var category = ""
    @State private var note = ""
    @State private var error = ""

    var body: some View {
        NavigationStack {
            Form {
                TextField("주소 (예: savee.com)", text: $url).keyboardType(.URL).textInputAutocapitalization(.never)
                TextField("이름 (비워 두면 주소로)", text: $name)
                TextField("분류 (예: 웹 디자인)", text: $category)
                TextField("한 줄 설명", text: $note)
                if !error.isEmpty { Text(error).foregroundStyle(.red).font(.caption) }
            }
            .navigationTitle(site == nil ? "사이트 추가" : "사이트 고치기")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("취소") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("저장") { save() } }
            }
            .onAppear {
                if let site { name = site.name; url = site.url; category = site.category; note = site.note }
            }
        }
    }

    private func save() {
        guard let u = Naming.normalizeURL(url) else { error = "사이트 주소를 확인해 주세요."; return }
        let n = name.trimmingCharacters(in: .whitespaces).isEmpty ? Naming.host(u) : name
        let cat = category.trimmingCharacters(in: .whitespaces).isEmpty ? "기타" : category
        if let site {
            site.name = n; site.url = u; site.category = cat; site.note = note
        } else {
            context.insert(SiteItem(name: n, url: u, category: cat, note: note, order: nextOrder))
        }
        dismiss()
    }
}
