import SwiftUI
import SwiftData
import UIKit

/// 백업: 폴더 · 스크랩북 · 캡쳐(그림 포함) · 사이트를 파일 하나(JSON)로 만들고, 그 파일에서 되살린다.
/// 자료는 이 아이폰 안에만 있어서, 앱을 지우거나 폰을 바꾸면 사라진다. 백업 파일을 iCloud Drive 등에 저장해 두면 지킬 수 있다.
enum Backup {
    struct File: Codable {
        var app = "I-grab"
        var version = 1
        var createdAt = Date()
        var shelves: [ShelfDTO] = []
        var books: [BookDTO] = []
        var captures: [CaptureDTO] = []
        var sites: [SiteDTO] = []
    }
    struct ShelfDTO: Codable { var uid: String; var name: String; var createdAt: Date }
    struct BookDTO: Codable { var uid: String; var name: String; var createdAt: Date; var shelf: String? }
    struct CaptureDTO: Codable {
        var uid: String; var imageData: Data; var thumbData: Data; var width: Double; var height: Double
        var siteName: String?; var siteURL: String?; var pageURL: String?; var imageURL: String?
        var memo: String; var tags: [String]; var createdAt: Date; var book: String?
    }
    struct SiteDTO: Codable {
        var name: String; var url: String; var category: String; var note: String
        var order: Int; var builtin: Bool; var hidden: Bool; var key: String
    }

    static let lastKey = "lastBackupAt"

    /// 백업 파일을 만들어 공유 창(파일에 저장 · AirDrop 등)을 연다
    @MainActor
    static func export(_ context: ModelContext) {
        do {
            var f = File()
            f.shelves = try context.fetch(FetchDescriptor<Shelf>()).map { ShelfDTO(uid: $0.uid, name: $0.name, createdAt: $0.createdAt) }
            f.books = try context.fetch(FetchDescriptor<Scrapbook>()).map { BookDTO(uid: $0.uid, name: $0.name, createdAt: $0.createdAt, shelf: $0.shelf?.uid) }
            f.captures = try context.fetch(FetchDescriptor<Capture>()).map {
                CaptureDTO(uid: $0.uid, imageData: $0.imageData, thumbData: $0.thumbData, width: $0.width, height: $0.height,
                           siteName: $0.siteName, siteURL: $0.siteURL, pageURL: $0.pageURL, imageURL: $0.imageURL,
                           memo: $0.memo, tags: $0.tags, createdAt: $0.createdAt, book: $0.scrapbook?.uid)
            }
            f.sites = try context.fetch(FetchDescriptor<SiteItem>()).map {
                SiteDTO(name: $0.name, url: $0.url, category: $0.category, note: $0.note,
                        order: $0.order, builtin: $0.builtin, hidden: $0.hidden, key: $0.key)
            }
            let enc = JSONEncoder()
            enc.dateEncodingStrategy = .iso8601
            let data = try enc.encode(f)
            let df = DateFormatter()
            df.dateFormat = "yyyyMMdd"
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("I-grab-백업-\(df.string(from: Date())).json")
            try data.write(to: url, options: .atomic)
            let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            vc.completionWithItemsHandler = { _, completed, _, _ in
                if completed { UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: lastKey) }
                try? FileManager.default.removeItem(at: url)
            }
            Export.present(vc)
        } catch {
            Export.notice("백업 파일을 만들지 못했어요. 저장 공간을 확인해 주세요.")
        }
    }

    /// 백업 파일에서 되살린다. 이미 있는 것(같은 uid · 같은 주소의 사이트)은 건너뛰고 없는 것만 더한다
    @MainActor
    static func restore(from url: URL, into context: ModelContext) -> String {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            let dec = JSONDecoder()
            dec.dateDecodingStrategy = .iso8601
            let f = try dec.decode(File.self, from: Data(contentsOf: url))
            guard f.app == "I-grab" else { return "I-grab 백업 파일이 아니에요." }

            let allShelves = try context.fetch(FetchDescriptor<Shelf>())
            let allBooks = try context.fetch(FetchDescriptor<Scrapbook>())
            let allCaptures = try context.fetch(FetchDescriptor<Capture>())
            let haveSites = try context.fetch(FetchDescriptor<SiteItem>())
            var shelves: [String: Shelf] = [:]
            for s in allShelves where shelves[s.uid] == nil { shelves[s.uid] = s }
            var books: [String: Scrapbook] = [:]
            for b in allBooks where books[b.uid] == nil { books[b.uid] = b }
            let haveCaptures = Set(allCaptures.map(\.uid))

            var added = 0
            for s in f.shelves where shelves[s.uid] == nil {
                let n = Shelf(name: s.name)
                n.uid = s.uid
                n.createdAt = s.createdAt
                context.insert(n)
                shelves[s.uid] = n
            }
            for b in f.books where books[b.uid] == nil {
                let n = Scrapbook(name: b.name, shelf: b.shelf.flatMap { shelves[$0] })
                n.uid = b.uid
                n.createdAt = b.createdAt
                context.insert(n)
                books[b.uid] = n
            }
            for c in f.captures where !haveCaptures.contains(c.uid) {
                context.insert(Capture(restoring: c.uid, imageData: c.imageData, thumbData: c.thumbData, width: c.width, height: c.height,
                                       siteName: c.siteName, siteURL: c.siteURL, pageURL: c.pageURL, imageURL: c.imageURL,
                                       memo: c.memo, tags: c.tags, createdAt: c.createdAt, scrapbook: c.book.flatMap { books[$0] }))
                added += 1
            }
            for s in f.sites {
                if let same = haveSites.first(where: { (!s.key.isEmpty && $0.key == s.key) || $0.url == s.url }) {
                    same.hidden = s.hidden
                } else {
                    let n = SiteItem(name: s.name, url: s.url, category: s.category, note: s.note, order: s.order, builtin: s.builtin, key: s.key)
                    n.hidden = s.hidden
                    context.insert(n)
                }
            }
            try context.save()
            return added == 0 ? "새로 더할 캡쳐가 없어요. 이미 다 들어 있어요." : "캡쳐 \(added)장을 되살렸어요."
        } catch {
            return "백업 파일을 읽지 못했어요. I-grab에서 만든 백업 파일인지 확인해 주세요."
        }
    }

    /// 마지막으로 백업한 지 며칠 지났는지(한 번도 안 했으면 nil)
    static var daysSinceLast: Int? {
        let t = UserDefaults.standard.double(forKey: lastKey)
        guard t > 0 else { return nil }
        return Calendar.current.dateComponents([.day], from: Date(timeIntervalSince1970: t), to: Date()).day
    }
}
