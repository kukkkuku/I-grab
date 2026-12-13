import SwiftUI
import SwiftData

@main
struct IGrabApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
                .tint(Theme.clay)
        }
        .modelContainer(for: [Shelf.self, Scrapbook.self, Capture.self, SiteItem.self])
    }
}

enum Theme {
    static let clay = Color(red: 0.769, green: 0.325, blue: 0.184)
    static let claySoft = Color(red: 0.965, green: 0.890, blue: 0.855)
    static let ink = Color(red: 0.114, green: 0.114, blue: 0.122)
    static let paper = Color(red: 0.984, green: 0.980, blue: 0.969)
    static let bg = Color(red: 0.953, green: 0.945, blue: 0.925)

    // 사이트 캡쳐 화면(다크)
    static let night = Color(red: 0.090, green: 0.102, blue: 0.129)
    static let nightField = Color(red: 0.192, green: 0.216, blue: 0.278)
    static let nightLine = Color(red: 0.251, green: 0.278, blue: 0.349)
    static let nightIcon = Color(red: 0.706, green: 0.737, blue: 0.816)

    static let spines: [Color] = [
        Color(red: 0.77, green: 0.33, blue: 0.18), Color(red: 0.18, green: 0.31, blue: 0.44),
        Color(red: 0.31, green: 0.42, blue: 0.23), Color(red: 0.48, green: 0.29, blue: 0.42),
        Color(red: 0.60, green: 0.48, blue: 0.18), Color(red: 0.25, green: 0.35, blue: 0.35),
        Color(red: 0.42, green: 0.29, blue: 0.23), Color(red: 0.18, green: 0.18, blue: 0.18),
    ]
    static let pastels: [Color] = [
        Color(red: 0.91, green: 0.84, blue: 0.76), Color(red: 0.84, green: 0.89, blue: 0.82),
        Color(red: 0.83, green: 0.86, blue: 0.92), Color(red: 0.94, green: 0.84, blue: 0.86),
        Color(red: 0.91, green: 0.88, blue: 0.77), Color(red: 0.85, green: 0.83, blue: 0.92),
    ]

    static func hash(_ s: String) -> Int {
        var h: UInt32 = 0
        for u in s.unicodeScalars { h = h &* 31 &+ u.value }
        return Int(h % 100000)
    }
    static func spine(_ id: String) -> Color { spines[hash(id) % spines.count] }
    static func pastel(_ s: String) -> Color { pastels[hash(s) % pastels.count] }
}

/// 처음부터 들어 있는 사이트(웹 버전 목록 + Pinterest부터는 앱에만 있음)
enum BuiltinSites {
    static let list: [(key: String, name: String, url: String, category: String, note: String)] = [
        ("cosmos", "Cosmos", "https://www.cosmos.so/", "고감도 이미지", "취향 좋은 이미지를 모아 무드보드 만들기"),
        ("tbi", "The Brand Identity", "https://the-brandidentity.com/", "로고", "그래픽 · 아이덴티티 작업 큐레이션"),
        ("tagwalk", "Tagwalk", "https://www.tag-walk.com/", "패션 트렌드", "런웨이 룩을 키워드로 찾는 패션 검색"),
        ("sos", "Site of Sites", "https://www.siteofsites.co/", "웹 디자인", "매주 골라 올리는 웹사이트 아카이브"),
        ("brandnew", "Brand New", "https://www.underconsideration.com/brandnew/", "브랜딩", "새 로고 · 리브랜딩 소개와 비평"),
        ("designreviewed", "Design Reviewed", "https://www.designreviewed.com/", "트렌드 디깅", "150년 그래픽 디자인 자료 아카이브"),
        ("dieline", "Dieline", "https://thedieline.com/", "패키지 디자인", "패키지 디자인 소식 · 사례"),
        ("mobbin", "Mobbin", "https://mobbin.com/", "앱 UI", "실제 앱 화면 · 흐름 모음"),
        ("awwwards", "Awwwards", "https://www.awwwards.com/", "웹 디자인", "웹 디자인 어워드 · 오늘의 사이트"),
        ("arena", "Are.na", "https://www.are.na/", "고감도 이미지", "링크 · 이미지를 채널로 모으는 리서치 도구"),
        ("pinterest", "Pinterest", "https://www.pinterest.com/ideas/", "고감도 이미지", "주제별로 이미지를 찾아 모으기"),
        ("fontsinuse", "Fonts In Use", "https://fontsinuse.com/", "타이포그래피", "실제 작업에 쓰인 서체 모음"),
        ("notefolio", "노트폴리오", "https://notefolio.net/", "국내 작업", "국내 디자이너 포트폴리오"),
        ("logobook", "Logobook", "https://logobook.com/", "로고", "글자 · 동물 · 자연 등 모양별 로고"),
        ("bpando", "BP&O", "https://bpando.org/", "브랜딩", "브랜드 · 패키지 사례와 해설"),
        ("recent", "Recent", "https://recent.design/", "웹 디자인", "매일 골라 올리는 웹 · UI · 브랜딩"),
        ("designspiration", "Designspiration", "https://www.designspiration.com/", "고감도 이미지", "색으로도 찾는 디자인 이미지"),
    ]

    /// 저장소에 없는 내장 사이트를 넣는다(사용자가 고친 값은 그대로)
    @MainActor
    static func seed(_ context: ModelContext) {
        let have = (try? context.fetch(FetchDescriptor<SiteItem>())) ?? []
        let keys = Set(have.map(\.key))
        for (i, s) in list.enumerated() where !keys.contains(s.key) {
            context.insert(SiteItem(name: s.name, url: s.url, category: s.category, note: s.note, order: i + 1, builtin: true, key: s.key))
        }
        try? context.save()
    }
}
