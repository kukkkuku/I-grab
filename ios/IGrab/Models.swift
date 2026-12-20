import Foundation
import SwiftData
import UIKit

// 폴더 › 스크랩북 › 캡쳐. 웹 버전(I-grab 웹)과 같은 구조.

/// 폴더: 스크랩북 여러 권을 묶는 상위 칸
@Model
final class Shelf {
    var uid: String = UUID().uuidString
    var name: String = ""
    var createdAt: Date = Date()
    @Relationship(deleteRule: .nullify, inverse: \Scrapbook.shelf)
    var scrapbooks: [Scrapbook]? = []

    init(name: String) {
        self.name = name
    }
}

/// 스크랩북: 캡쳐 모음
@Model
final class Scrapbook {
    var uid: String = UUID().uuidString
    var name: String = ""
    var createdAt: Date = Date()
    var shelf: Shelf?
    @Relationship(deleteRule: .nullify, inverse: \Capture.scrapbook)
    var captures: [Capture]? = []

    init(name: String, shelf: Shelf? = nil) {
        self.name = name
        self.shelf = shelf
    }

    /// 스크랩북을 지운다. withCaptures가 아니면 캡쳐는 스크랩북 밖에 남는다
    func delete(in context: ModelContext, state: AppState, withCaptures: Bool) {
        if state.targetBook?.uid == uid { state.targetBook = nil }
        let title = name
        let items = captures ?? []
        for c in items {
            if withCaptures { context.delete(c) } else { c.scrapbook = nil }
        }
        context.delete(self)
        state.show("「\(title)」 스크랩북\(withCaptures && !items.isEmpty ? "과 캡쳐 \(items.count)장" : "")을 지웠어요")
    }

    /// 최근에 담은 것부터
    var sortedCaptures: [Capture] {
        (captures ?? []).sorted { $0.createdAt > $1.createdAt }
    }
}

/// 캡쳐 한 장
@Model
final class Capture {
    var uid: String = UUID().uuidString
    @Attribute(.externalStorage) var imageData: Data = Data()
    @Attribute(.externalStorage) var thumbData: Data = Data()
    var width: Double = 0
    var height: Double = 0
    var siteName: String?
    var siteURL: String?
    /// 찍은 페이지 주소
    var pageURL: String?
    /// 「그림 고르기」로 담은 그림의 원래 주소
    var imageURL: String?
    var memo: String = ""
    var tags: [String] = []
    var createdAt: Date = Date()
    var scrapbook: Scrapbook?

    init(image: UIImage, siteName: String?, siteURL: String?, pageURL: String?, imageURL: String?, scrapbook: Scrapbook?) {
        let prepared = ImageTools.prepare(image)
        self.imageData = prepared.jpeg
        self.thumbData = ImageTools.thumbnail(prepared.image)
        self.width = Double(prepared.image.size.width)
        self.height = Double(prepared.image.size.height)
        self.siteName = siteName
        self.siteURL = siteURL
        self.pageURL = pageURL
        self.imageURL = imageURL
        self.scrapbook = scrapbook
    }

    /// 백업에서 되살릴 때: 그림을 다시 줄이지 않고 그대로 넣는다
    init(restoring uid: String, imageData: Data, thumbData: Data, width: Double, height: Double,
         siteName: String?, siteURL: String?, pageURL: String?, imageURL: String?,
         memo: String, tags: [String], createdAt: Date, scrapbook: Scrapbook?) {
        self.uid = uid
        self.imageData = imageData
        self.thumbData = thumbData
        self.width = width
        self.height = height
        self.siteName = siteName
        self.siteURL = siteURL
        self.pageURL = pageURL
        self.imageURL = imageURL
        self.memo = memo
        self.tags = tags
        self.createdAt = createdAt
        self.scrapbook = scrapbook
    }

    var thumbImage: UIImage? { UIImage(data: thumbData) }
    var fullImage: UIImage? { UIImage(data: imageData) }
}

/// 레퍼런스 사이트
@Model
final class SiteItem {
    var uid: String = UUID().uuidString
    var name: String = ""
    var url: String = ""
    var category: String = ""
    var note: String = ""
    var order: Int = 0
    var builtin: Bool = false
    var hidden: Bool = false
    /// 내장 사이트를 알아보는 이름(cosmos 등)
    var key: String = ""

    init(name: String, url: String, category: String, note: String = "", order: Int, builtin: Bool = false, key: String = "") {
        self.name = name
        self.url = url
        self.category = category
        self.note = note
        self.order = order
        self.builtin = builtin
        self.key = key
    }
}

// MARK: - 그림 준비

enum ImageTools {
    /// 긴 변 3600px 이하로 줄이고 JPEG로
    static func prepare(_ image: UIImage, maxEdge: CGFloat = 3600) -> (image: UIImage, jpeg: Data) {
        let size = image.size
        let long = max(size.width, size.height)
        var out = image
        if long > maxEdge {
            let k = maxEdge / long
            out = resize(image, to: CGSize(width: size.width * k, height: size.height * k))
        }
        return (out, out.jpegData(compressionQuality: 0.88) ?? Data())
    }

    static func thumbnail(_ image: UIImage, width: CGFloat = 480) -> Data {
        let k = width / max(1, image.size.width)
        let t = resize(image, to: CGSize(width: width, height: max(1, image.size.height * k)))
        return t.jpegData(compressionQuality: 0.72) ?? Data()
    }

    static func resize(_ image: UIImage, to size: CGSize) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            image.draw(in: CGRect(origin: .zero, size: size))
        }
    }

    /// 0~1 비율 사각형으로 잘라 내기
    static func crop(_ image: UIImage, unitRect r: CGRect) -> UIImage {
        guard let cg = image.cgImage else { return image }
        let w = CGFloat(cg.width), h = CGFloat(cg.height)
        let rect = CGRect(x: r.minX * w, y: r.minY * h, width: r.width * w, height: r.height * h).integral
        guard let c = cg.cropping(to: rect) else { return image }
        return UIImage(cgImage: c, scale: image.scale, orientation: image.imageOrientation)
    }
}

// MARK: - 이름 짓기

enum Naming {
    /// 같은 이름이 있으면 뒤에 2, 3…
    static func unique(_ name: String, taken: [String]) -> String {
        if !taken.contains(name) { return name }
        var i = 2
        while taken.contains("\(name) \(i)") { i += 1 }
        return "\(name) \(i)"
    }

    static func dateBookName(_ d: Date = Date()) -> String {
        let c = Calendar.current.dateComponents([.month, .day], from: d)
        return "스크랩 \(c.month ?? 1).\(c.day ?? 1)"
    }

    static func host(_ url: String?) -> String {
        guard let s = url, let h = URL(string: s)?.host else { return "" }
        return h.hasPrefix("www.") ? String(h.dropFirst(4)) : h
    }

    /// 나라별 · 휴대폰용 앞부분을 뗀 주소(kr.pinterest.com과 www.pinterest.com은 같은 사이트)
    static func siteHost(_ url: String?) -> String {
        let h = host(url)
        let p = h.split(separator: ".")
        return p.count > 2 && p[0].count <= 2 ? p.dropFirst().joined(separator: ".") : h
    }

    /// 글 속의 첫 링크(앱에서 공유한 「제목 + 주소」를 그대로 붙여도 된다)
    static func firstURL(_ text: String) -> String? {
        let s = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let d = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)
        for m in d?.matches(in: s, range: NSRange(s.startIndex..., in: s)) ?? [] {
            guard let u = m.url, let r = Range(m.range, in: s) else { continue }
            if u.scheme == "https" { return u.absoluteString }
            // 앞을 안 적은 주소는 http로 읽히므로 https로 바꾼다
            if u.scheme == "http" { return s[r].lowercased().hasPrefix("http") ? u.absoluteString : normalizeURL(String(s[r])) }
        }
        return s.contains(" ") ? nil : normalizeURL(s)
    }

    static func date(_ d: Date) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy.MM.dd"
        return f.string(from: d)
    }

    /// 주소 앞에 https:// 가 없으면 붙인다
    static func normalizeURL(_ raw: String) -> String? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { return nil }
        let withScheme = s.lowercased().hasPrefix("http") ? s : "https://\(s)"
        guard let u = URL(string: withScheme), let h = u.host, h.contains(".") else { return nil }
        return u.absoluteString
    }
}
