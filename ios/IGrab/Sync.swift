import Foundation
import SwiftData
import SwiftUI
import UIKit

/// 기기 간 동기화: 구글로 로그인하면 폴더 · 스크랩북 · 캡쳐(그림 포함) · 사이트를 구글 드라이브의 「앱 전용 숨김 폴더」에 두고 기기끼리 맞춘다.
/// 독서 아틀라스 · 영어 서재와 같은 구글 프로젝트(Reading Atlas)의 아이폰 클라이언트 ID를 쓰고, 파일 이름은 모두 igrab- 으로 시작한다.
///
/// 드라이브 파일
///  - igrab-index.json: 폴더 · 스크랩북 · 캡쳐 정보(그림 빼고) · 사이트 · 지운 것 목록(tomb)
///  - igrab-c-<uid>.jpg / igrab-t-<uid>.jpg: 캡쳐 그림 / 작은 그림
///
/// 맞추는 법(세 갈래 비교): 지난번 동기화 때의 모습(snapshot)과 이 기기 · 드라이브를 비교해서
///  - 이 기기에서 바뀐 것은 이 기기 것을, 아니면 드라이브 것을 쓴다
///  - 지난번에 있었는데 이 기기에서 없어졌으면 지운 것으로 보고 다른 기기에서도 지운다
enum SyncFiles {
    static let index = "igrab-index.json"
    static func image(_ uid: String) -> String { "igrab-c-\(uid).jpg" }
    static func thumb(_ uid: String) -> String { "igrab-t-\(uid).jpg" }
}

struct SyncIndex: Codable, Equatable {
    var app = "I-grab"
    var v = 1
    var shelves: [String: ShelfRec] = [:]
    var books: [String: BookRec] = [:]
    var captures: [String: CapRec] = [:]
    var sites: [String: SiteRec] = [:]
    /// 지운 것: "s:uid" · "b:uid" · "c:uid" · "w:key" → 지운 때
    var tomb: [String: Double] = [:]

    struct ShelfRec: Codable, Equatable { var name: String; var createdAt: Date }
    struct BookRec: Codable, Equatable { var name: String; var createdAt: Date; var shelf: String? }
    struct CapRec: Codable, Equatable {
        var width: Double; var height: Double
        var siteName: String?; var siteURL: String?; var pageURL: String?; var imageURL: String?
        var memo: String; var tags: [String]; var createdAt: Date; var book: String?
    }
    struct SiteRec: Codable, Equatable {
        var name: String; var url: String; var category: String; var note: String
        var order: Int; var builtin: Bool; var hidden: Bool; var key: String
    }
}

struct DriveAuthError: LocalizedError {
    var errorDescription: String? { "로그인이 풀렸어요. 다시 로그인해 주세요." }
}

/// 구글 드라이브 앱 전용 폴더(appDataFolder) 읽기 · 쓰기. 권한은 drive.appdata 하나라 다른 파일은 볼 수 없다
struct Drive {
    let token: String
    private let api = "https://www.googleapis.com/drive/v3"
    private let up = "https://www.googleapis.com/upload/drive/v3"

    private func send(_ req: URLRequest) async throws -> Data {
        var r = req
        r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let pair: (Data, URLResponse)
        do {
            pair = try await URLSession.shared.data(for: r)
        } catch {
            throw NSError(domain: "Drive", code: 0, userInfo: [NSLocalizedDescriptionKey: "구글 드라이브에 연결하지 못했어요. 인터넷 연결을 확인해 주세요."])
        }
        let data = pair.0
        let resp = pair.1
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code == 401 { throw DriveAuthError() }
        guard (200..<300).contains(code) else {
            let body = String(data: data, encoding: .utf8) ?? ""
            if code == 403, body.contains("insufficient") { throw DriveAuthError() }
            throw NSError(domain: "Drive", code: code, userInfo: [NSLocalizedDescriptionKey: "구글 드라이브 오류(\(code))"])
        }
        return data
    }

    /// igrab- 파일 이름 → id. 같은 이름이 여럿이면 하나만 쓰고 나머지 id는 dupes로 돌려준다.
    /// (드라이브 검색어 name contains 'igrab-'는 하이픈 때문에 아무것도 못 찾을 수 있어, 전부 받아 앱에서 거른다)
    func list() async throws -> (files: [String: String], dupes: [(name: String, id: String)]) {
        var out: [String: String] = [:]
        var dupes: [(name: String, id: String)] = []
        var pageToken: String?
        repeat {
            var c = URLComponents(string: "\(api)/files")!
            var q = [
                URLQueryItem(name: "spaces", value: "appDataFolder"),
                URLQueryItem(name: "pageSize", value: "1000"),
                URLQueryItem(name: "fields", value: "nextPageToken,files(id,name)"),
            ]
            if let pageToken { q.append(URLQueryItem(name: "pageToken", value: pageToken)) }
            c.queryItems = q
            let data = try await send(URLRequest(url: c.url!))
            let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
            for f in j["files"] as? [[String: Any]] ?? [] {
                if let id = f["id"] as? String, let name = f["name"] as? String, name.hasPrefix("igrab-") {
                    if out[name] == nil { out[name] = id } else { dupes.append((name, id)) }
                }
            }
            pageToken = j["nextPageToken"] as? String
        } while pageToken != nil
        return (out, dupes)
    }

    func download(_ id: String) async throws -> Data {
        try await send(URLRequest(url: URL(string: "\(api)/files/\(id)?alt=media")!))
    }

    /// 새로 만들거나(id 없음) 내용을 바꾼다. 돌려주는 값은 파일 id
    @discardableResult
    func upload(name: String, data: Data, mime: String, id: String?) async throws -> String {
        if let id {
            var req = URLRequest(url: URL(string: "\(up)/files/\(id)?uploadType=media")!)
            req.httpMethod = "PATCH"
            req.setValue(mime, forHTTPHeaderField: "Content-Type")
            req.httpBody = data
            _ = try await send(req)
            return id
        }
        let boundary = "igrab-\(UUID().uuidString)"
        var body = Data()
        let meta = try JSONSerialization.data(withJSONObject: ["name": name, "parents": ["appDataFolder"]])
        body.append("--\(boundary)\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".data(using: .utf8)!)
        body.append(meta)
        body.append("\r\n--\(boundary)\r\nContent-Type: \(mime)\r\n\r\n".data(using: .utf8)!)
        body.append(data)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
        var req = URLRequest(url: URL(string: "\(up)/files?uploadType=multipart&fields=id")!)
        req.httpMethod = "POST"
        req.setValue("multipart/related; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        req.httpBody = body
        let out = try await send(req)
        let j = (try? JSONSerialization.jsonObject(with: out)) as? [String: Any] ?? [:]
        return j["id"] as? String ?? ""
    }

    func remove(_ id: String) async throws {
        var req = URLRequest(url: URL(string: "\(api)/files/\(id)")!)
        req.httpMethod = "DELETE"
        _ = try await send(req)
    }

    func email() async throws -> String {
        let data = try await send(URLRequest(url: URL(string: "\(api)/about?fields=user(emailAddress)")!))
        let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        return ((j["user"] as? [String: Any])?["emailAddress"] as? String) ?? ""
    }
}

@MainActor
final class SyncManager: ObservableObject {
    static let shared = SyncManager()
    /// 독서 아틀라스 · 영어 서재와 같은 구글 프로젝트(Reading Atlas)의 아이폰용 공개 클라이언트 ID
    static let clientId = "954915020108-uo2lfpt42svcf3fjattvs6i94p6743tv.apps.googleusercontent.com"

    // 화면이 바로 바뀌도록 @Published로 두고, 값은 UserDefaults에 남긴다
    @Published var email: String = UserDefaults.standard.string(forKey: "syncEmail") ?? "" {
        didSet { UserDefaults.standard.set(email, forKey: "syncEmail") }
    }
    @Published var auto: Bool = UserDefaults.standard.object(forKey: "syncAuto") as? Bool ?? true {
        didSet { UserDefaults.standard.set(auto, forKey: "syncAuto") }
    }
    @Published var last: Double = UserDefaults.standard.double(forKey: "syncLast") {
        didSet { UserDefaults.standard.set(last, forKey: "syncLast") }
    }
    @Published var busy = false
    @Published var step = ""
    /// 캡쳐를 받거나 올릴 때 몇 개 중 몇 개째인지(막대로 보여 준다). 없으면 nil
    @Published var count: (done: Int, total: Int)?
    @Published var message: String?

    var signedIn: Bool { !email.isEmpty }

    private var snapshotURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("sync-snapshot.json")
    }

    // MARK: 로그인

    private func call(_ f: (@escaping GoogleLogin.Reply) -> Void) async -> (token: String?, error: String?) {
        await withCheckedContinuation { cont in
            f { value, error in
                cont.resume(returning: (((value as? [String: Any])?["token"] as? String), error))
            }
        }
    }

    func signIn(_ context: ModelContext) async {
        message = nil
        let r = await call { GoogleLogin.shared.signIn(clientId: Self.clientId, reply: $0) }
        guard let token = r.token else {
            message = r.error ?? "로그인을 마치지 못했어요."
            return
        }
        do {
            let e = try await Drive(token: token).email()
            email = e.isEmpty ? "구글 계정" : e
            await sync(context, token: token)
        } catch {
            message = error.localizedDescription
        }
    }

    func signOut() {
        GoogleLogin.shared.signOut()
        email = ""
        message = "로그아웃했어요. 이 아이폰의 캡쳐는 그대로 남아 있어요."
    }

    /// 지난번에 다른 기기가 아직 올리는 중이라 못 받은 캡쳐가 있었는지(있으면 금방 다시 한다)
    private var unfinished = false
    /// 20초 뒤 다시는 열 때부터 15번까지만(못 받은 게 끝내 안 올라와도 끝없이 돌지 않게)
    private var fastLeft = 15
    private var tried: Double = 0

    /// 자동 동기화. 앱을 열거나 돌아왔을 때는 바로(20초에 한 번까지), 켜 둔 동안은 2분마다,
    /// 못 받은 캡쳐가 남았으면 20초 뒤에 다시. 「지금 동기화」를 누를 일이 없게 한다
    func autoSync(_ context: ModelContext, opening: Bool = false) async {
        if opening { fastLeft = 15 }
        let fast = !opening && unfinished && fastLeft > 0
        let gap: Double = opening || fast ? 20 : 120
        guard signedIn, auto, !busy, Date().timeIntervalSince1970 - max(last, tried) > gap else { return }
        if fast { fastLeft -= 1 }
        tried = Date().timeIntervalSince1970
        await sync(context, token: nil, quiet: true)
    }

    // MARK: 동기화

    func sync(_ context: ModelContext, token given: String? = nil, quiet: Bool = false) async {
        guard !busy else { return }
        busy = true
        if !quiet { message = nil }
        defer {
            busy = false
            step = ""
            count = nil
        }
        var token = given
        if token == nil { token = await call { GoogleLogin.shared.refresh(clientId: Self.clientId, reply: $0) }.token }
        guard let token else {
            if !quiet { message = "로그인이 풀렸어요. 다시 로그인해 주세요." }
            email = ""
            return
        }
        do {
            let r = try await run(context, Drive(token: token))
            last = Date().timeIntervalSince1970
            unfinished = r.waiting > 0
            if !quiet || r.got + r.sent + r.removed > 0 { message = r.summary }
        } catch is DriveAuthError {
            GoogleLogin.shared.signOut()
            email = ""
            message = "로그인이 풀렸어요. 다시 로그인해 주세요."
        } catch {
            message = error.localizedDescription
        }
    }

    private struct Result {
        var got = 0, sent = 0, removed = 0, waiting = 0
        var summary: String {
            var p: [String] = []
            if got > 0 { p.append("받은 캡쳐 \(got)장") }
            if sent > 0 { p.append("올린 캡쳐 \(sent)장") }
            if removed > 0 { p.append("지운 것 \(removed)개") }
            if waiting > 0 { p.append("아직 못 받은 캡쳐 \(waiting)장(다음에 이어서)") }
            return p.isEmpty ? "동기화했어요. 모두 같아요." : "동기화했어요. " + p.joined(separator: " · ")
        }
    }

    /// 이 기기의 지금 모습
    private func localIndex(_ context: ModelContext) throws -> SyncIndex {
        var x = SyncIndex()
        for s in try context.fetch(FetchDescriptor<Shelf>()) { x.shelves[s.uid] = .init(name: s.name, createdAt: s.createdAt) }
        for b in try context.fetch(FetchDescriptor<Scrapbook>()) { x.books[b.uid] = .init(name: b.name, createdAt: b.createdAt, shelf: b.shelf?.uid) }
        for c in try context.fetch(FetchDescriptor<Capture>()) {
            x.captures[c.uid] = .init(width: c.width, height: c.height, siteName: c.siteName, siteURL: c.siteURL, pageURL: c.pageURL, imageURL: c.imageURL,
                                      memo: c.memo, tags: c.tags, createdAt: c.createdAt, book: c.scrapbook?.uid)
        }
        for s in try context.fetch(FetchDescriptor<SiteItem>()) {
            x.sites[Self.siteKey(s.key, s.url)] = .init(name: s.name, url: s.url, category: s.category, note: s.note, order: s.order, builtin: s.builtin, hidden: s.hidden, key: s.key)
        }
        return x
    }

    private static func siteKey(_ key: String, _ url: String) -> String { key.isEmpty ? "u:\(url)" : "k:\(key)" }

    /// 세 갈래 비교. 돌려주는 값: 맞춘 결과(nil = 없앰)
    private static func merge<T: Equatable>(_ ids: Set<String>, kind: String, local: [String: T], remote: [String: T], snap: [String: T],
                                            tomb: inout [String: Double]) -> [String: T] {
        var out: [String: T] = [:]
        let now = Date().timeIntervalSince1970
        for id in ids {
            let t = "\(kind):\(id)"
            let l = local[id], r = remote[id], s = snap[id]
            if tomb[t] != nil {
                // 지운 뒤에 이 기기에서 새로 고쳤으면 살린다
                if let l, s != nil, l != s! { out[id] = l; tomb[t] = nil }
                continue
            }
            if l == nil {
                if s != nil { tomb[t] = now; continue } // 이 기기에서 지움
                if let r { out[id] = r }                // 다른 기기에서 새로 만듦
                continue
            }
            if let r, let s, l! == s { out[id] = r; continue } // 이 기기는 그대로 → 드라이브 것(바뀌었으면 그것)
            out[id] = l
        }
        return out
    }

    private func run(_ context: ModelContext, _ drive: Drive) async throws -> Result {
        var res = Result()
        step = "드라이브 확인 중…"
        let listed = try await drive.list()
        var files = listed.files
        var remote = SyncIndex()
        if let id = files[SyncFiles.index] {
            let data = try await drive.download(id)
            // 못 읽으면 빈 목록으로 덮어쓰지 않고 멈춘다(다른 기기 자료를 지키려고)
            guard let r = try? JSONDecoder().decode(SyncIndex.self, from: data) else {
                throw NSError(domain: "Drive", code: 1, userInfo: [NSLocalizedDescriptionKey: "드라이브의 동기화 목록을 읽지 못했어요. 앱을 최신으로 바꾼 뒤 다시 해 주세요."])
            }
            remote = r
        }
        // 두 기기가 처음에 따로 목록을 만들었으면 목록 파일이 여럿: 빠진 항목을 모두 합친다
        var extraIndex = false
        for d in listed.dupes where d.name == SyncFiles.index {
            guard let r = try? JSONDecoder().decode(SyncIndex.self, from: try await drive.download(d.id)) else { continue }
            extraIndex = true
            remote.shelves.merge(r.shelves) { a, _ in a }
            remote.books.merge(r.books) { a, _ in a }
            remote.captures.merge(r.captures) { a, _ in a }
            remote.sites.merge(r.sites) { a, _ in a }
            remote.tomb.merge(r.tomb) { a, b in max(a, b) }
        }
        let snap = (try? JSONDecoder().decode(SyncIndex.self, from: Data(contentsOf: snapshotURL))) ?? SyncIndex()
        try context.save()
        let local = try localIndex(context)

        var tomb = remote.tomb.merging(snap.tomb) { a, b in max(a, b) }
        var merged = SyncIndex()
        merged.shelves = Self.merge(Set(local.shelves.keys).union(remote.shelves.keys).union(snap.shelves.keys), kind: "s",
                                    local: local.shelves, remote: remote.shelves, snap: snap.shelves, tomb: &tomb)
        merged.books = Self.merge(Set(local.books.keys).union(remote.books.keys).union(snap.books.keys), kind: "b",
                                  local: local.books, remote: remote.books, snap: snap.books, tomb: &tomb)
        merged.captures = Self.merge(Set(local.captures.keys).union(remote.captures.keys).union(snap.captures.keys), kind: "c",
                                     local: local.captures, remote: remote.captures, snap: snap.captures, tomb: &tomb)
        merged.sites = Self.merge(Set(local.sites.keys).union(remote.sites.keys).union(snap.sites.keys), kind: "w",
                                  local: local.sites, remote: remote.sites, snap: snap.sites, tomb: &tomb)
        // 지운 폴더 · 스크랩북을 가리키는 것은 밖으로
        for (id, var b) in merged.books where b.shelf != nil && merged.shelves[b.shelf!] == nil { b.shelf = nil; merged.books[id] = b }
        for (id, var c) in merged.captures where c.book != nil && merged.books[c.book!] == nil { c.book = nil; merged.captures[id] = c }

        // ── 이 기기에 반영 ──
        step = "이 아이폰에 맞추는 중…"
        let allShelves = try context.fetch(FetchDescriptor<Shelf>())
        let allBooks = try context.fetch(FetchDescriptor<Scrapbook>())
        let allCaps = try context.fetch(FetchDescriptor<Capture>())
        let allSites = try context.fetch(FetchDescriptor<SiteItem>())
        var shelves: [String: Shelf] = [:]
        for x in allShelves where shelves[x.uid] == nil { shelves[x.uid] = x }
        var books: [String: Scrapbook] = [:]
        for x in allBooks where books[x.uid] == nil { books[x.uid] = x }
        var caps: [String: Capture] = [:]
        for x in allCaps where caps[x.uid] == nil { caps[x.uid] = x }
        var sites: [String: SiteItem] = [:]
        for x in allSites where sites[Self.siteKey(x.key, x.url)] == nil { sites[Self.siteKey(x.key, x.url)] = x }

        for (id, s) in merged.shelves {
            if let o = shelves[id] { if o.name != s.name { o.name = s.name } } else {
                let n = Shelf(name: s.name)
                n.uid = id
                n.createdAt = s.createdAt
                context.insert(n)
                shelves[id] = n
            }
        }
        for (id, b) in merged.books {
            let shelf = b.shelf.flatMap { shelves[$0] }
            if let o = books[id] {
                if o.name != b.name { o.name = b.name }
                if o.shelf?.uid != b.shelf { o.shelf = shelf }
            } else {
                let n = Scrapbook(name: b.name, shelf: shelf)
                n.uid = id
                n.createdAt = b.createdAt
                context.insert(n)
                books[id] = n
            }
        }
        let toGet = merged.captures.keys.filter { caps[$0] == nil && files[SyncFiles.image($0)] != nil && files[SyncFiles.thumb($0)] != nil }.count
        for (id, c) in merged.captures {
            let book = c.book.flatMap { books[$0] }
            if let o = caps[id] {
                if o.memo != c.memo { o.memo = c.memo }
                if o.tags != c.tags { o.tags = c.tags }
                if o.scrapbook?.uid != c.book { o.scrapbook = book }
            } else {
                // 다른 기기에서 담은 캡쳐: 그림을 받아 온다(아직 안 올라왔으면 다음에)
                guard let iid = files[SyncFiles.image(id)], let tid = files[SyncFiles.thumb(id)] else {
                    res.waiting += 1
                    merged.captures[id] = nil
                    continue
                }
                step = "캡쳐 받는 중"
                count = (res.got, toGet)
                let img = try await drive.download(iid)
                let th = try await drive.download(tid)
                context.insert(Capture(restoring: id, imageData: img, thumbData: th, width: c.width, height: c.height,
                                       siteName: c.siteName, siteURL: c.siteURL, pageURL: c.pageURL, imageURL: c.imageURL,
                                       memo: c.memo, tags: c.tags, createdAt: c.createdAt, scrapbook: book))
                res.got += 1
                count = (res.got, toGet)
            }
        }
        count = nil
        for (key, s) in merged.sites {
            if let o = sites[key] {
                if o.name != s.name { o.name = s.name }
                if o.hidden != s.hidden { o.hidden = s.hidden }
                if o.note != s.note { o.note = s.note }
                if o.category != s.category { o.category = s.category }
            } else {
                let n = SiteItem(name: s.name, url: s.url, category: s.category, note: s.note, order: s.order, builtin: s.builtin, key: s.key)
                n.hidden = s.hidden
                context.insert(n)
            }
        }
        // 다른 기기에서 지운 것
        for (id, c) in caps where merged.captures[id] == nil && tomb["c:\(id)"] != nil { context.delete(c); res.removed += 1 }
        for (id, b) in books where merged.books[id] == nil && tomb["b:\(id)"] != nil { context.delete(b); res.removed += 1 }
        for (id, s) in shelves where merged.shelves[id] == nil && tomb["s:\(id)"] != nil { context.delete(s); res.removed += 1 }
        for (key, s) in sites where merged.sites[key] == nil && tomb["w:\(key)"] != nil { context.delete(s) }
        try context.save()

        // ── 드라이브에 올리기 ──
        // 목록을 그림보다 먼저 올린다(그림이 이미 드라이브에 있는 캡쳐만 넣어서). 그래야 캡쳐가 많아도 다른 기기가 폴더 · 스크랩북부터 바로 받는다
        merged.tomb = tomb
        var uploaded: SyncIndex? = extraIndex ? nil : remote
        func pushIndex() async throws {
            var idx = merged
            idx.captures = merged.captures.filter { files[SyncFiles.image($0.key)] != nil && files[SyncFiles.thumb($0.key)] != nil }
            guard idx != uploaded || files[SyncFiles.index] == nil else { return }
            let data = try JSONEncoder().encode(idx)
            files[SyncFiles.index] = try await drive.upload(name: SyncFiles.index, data: data, mime: "application/json", id: files[SyncFiles.index])
            uploaded = idx
        }
        step = "목록 저장 중…"
        try await pushIndex()
        let toSend = caps.filter { merged.captures[$0.key] != nil && (files[SyncFiles.image($0.key)] == nil || files[SyncFiles.thumb($0.key)] == nil) }
        for (id, c) in toSend {
            step = "캡쳐 올리는 중"
            count = (res.sent, toSend.count)
            if files[SyncFiles.image(id)] == nil { files[SyncFiles.image(id)] = try await drive.upload(name: SyncFiles.image(id), data: c.imageData, mime: "image/jpeg", id: nil) }
            if files[SyncFiles.thumb(id)] == nil { files[SyncFiles.thumb(id)] = try await drive.upload(name: SyncFiles.thumb(id), data: c.thumbData, mime: "image/jpeg", id: nil) }
            res.sent += 1
            count = (res.sent, toSend.count)
            if res.sent % 10 == 0 { try await pushIndex() }
        }
        count = nil
        // 지운 캡쳐의 그림 파일 정리
        for (key, _) in tomb where key.hasPrefix("c:") {
            let id = String(key.dropFirst(2))
            for name in [SyncFiles.image(id), SyncFiles.thumb(id)] {
                if let fid = files[name] { try? await drive.remove(fid); files[name] = nil }
            }
        }
        step = "목록 저장 중…"
        try await pushIndex()
        // 예전에 겹쳐 올라간 같은 이름 파일 정리
        for d in listed.dupes { try? await drive.remove(d.id) }
        try JSONEncoder().encode(merged).write(to: snapshotURL, options: .atomic)
        return res
    }
}

/// ⋯ 메뉴 → 기기 간 동기화
struct SyncView: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var sync = SyncManager.shared

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("구글로 로그인하면 폴더 · 스크랩북 · 캡쳐(그림 포함) · 사이트를 내 구글 드라이브의 **이 앱 전용 숨김 폴더**에 두고 아이폰 · 아이패드끼리 맞춰요. 드라이브의 다른 파일은 볼 수 없어요.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                if sync.signedIn {
                    Section {
                        LabeledContent("계정", value: sync.email)
                        if sync.last > 0 {
                            LabeledContent("마지막 동기화", value: Date(timeIntervalSince1970: sync.last).formatted(date: .abbreviated, time: .shortened))
                        }
                        Toggle("자동으로(열 때 · 켜 둔 동안)", isOn: $sync.auto)
                    }
                    Section {
                        Button {
                            Task { await sync.sync(context) }
                        } label: {
                            if sync.busy { SyncProgress(sync: sync) } else { Text("지금 동기화") }
                        }
                        .disabled(sync.busy)
                        Button("로그아웃", role: .destructive) { sync.signOut() }
                            .disabled(sync.busy)
                    }
                } else {
                    Section {
                        Button {
                            Task { await sync.signIn(context) }
                        } label: {
                            if sync.busy { SyncProgress(sync: sync) } else { Label("구글로 로그인", systemImage: "person.crop.circle.badge.checkmark") }
                        }
                        .disabled(sync.busy)
                    } footer: {
                        Text("로그인 창에는 앱 이름이 「Reading Atlas」로 보여요(독서 아틀라스 · 영어 서재와 같은 로그인이에요).")
                    }
                }
                if let m = sync.message {
                    Section { Text(m).font(.footnote) }
                }
            }
            .navigationTitle("기기 간 동기화")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("닫기") { dismiss() } }
            }
        }
    }
}

/// 동기화 진행: 캡쳐를 주고받을 때는 「캡쳐 올리는 중 12 / 31」과 막대, 그 밖의 단계는 글만
struct SyncProgress: View {
    @ObservedObject var sync: SyncManager
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(sync.step.isEmpty ? "동기화하는 중…" : sync.step)
                Spacer()
                if let c = sync.count { Text("\(c.done) / \(c.total)").monospacedDigit().foregroundStyle(.secondary) }
            }
            if let c = sync.count, c.total > 0 {
                ProgressView(value: Double(c.done), total: Double(c.total))
            }
        }
        .accessibilityElement(children: .combine)
    }
}
