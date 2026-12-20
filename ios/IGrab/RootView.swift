import SwiftUI
import SwiftData

/// 앱 전체에서 같이 쓰는 상태: 앱 안 브라우저로 열 사이트, 담을 스크랩북
@Observable
final class AppState {
    var browsing: SiteItem?
    /// 스크랩북 안에서 「사이트에서 담기」를 누르면 여기에 그 스크랩북을 둔다
    var targetBook: Scrapbook?
    var tab: Int = 0
    var toast: String?

    func show(_ text: String) {
        toast = text
        let t = text
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.4) { [weak self] in
            if self?.toast == t { self?.toast = nil }
        }
    }
}

struct RootView: View {
    @Environment(\.modelContext) private var context
    @State private var state = AppState()
    @Environment(\.scenePhase) private var phase

    var body: some View {
        TabView(selection: $state.tab) {
            NavigationStack { ShelfView() }
                .tabItem { Label("스크랩북", systemImage: "books.vertical") }
                .tag(0)
            NavigationStack { SitesView() }
                .tabItem { Label("사이트", systemImage: "globe") }
                .tag(1)
            NavigationStack { AllCapturesView() }
                .tabItem { Label("전체", systemImage: "square.grid.2x2") }
                .tag(2)
        }
        .environment(state)
        .fullScreenCover(item: $state.browsing) { site in
            BrowserView(site: site)
                .environment(state)
        }
        .overlay(alignment: .top) {
            if let t = state.toast {
                Text(t)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .background(Capsule().fill(Theme.ink))
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(.easeOut(duration: 0.2), value: state.toast)
        .task {
            BuiltinSites.seed(context)
            await SyncManager.shared.autoSync(context, opening: true) // 로그인해 두었으면 앱을 열 때 기기 간 동기화
            // 켜 둔 동안에도 다른 기기의 변경을 저절로 받는다(2분마다, 못 받은 게 남았으면 20초 뒤)
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                if phase == .active { await SyncManager.shared.autoSync(context) }
            }
        }
        .onChange(of: phase) { _, p in
            if p == .active { Task { await SyncManager.shared.autoSync(context, opening: true) } }
        }
    }
}
