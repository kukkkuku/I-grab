import SwiftUI
import Photos
import UIKit

/// 캡쳐 내보내기: 공유 창 열기 · 사진 앱에 저장(한 장이든 스크랩북 전체든 같은 길)
@MainActor
enum Export {
    /// 공유 창(카카오톡 · 메일 · AirDrop · 파일에 저장 등)
    static func share(_ captures: [Capture], name: String) {
        guard !captures.isEmpty else { return }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("share-\(UUID().uuidString)")
        var urls: [URL] = []
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            for (i, c) in captures.enumerated() where !c.imageData.isEmpty {
                let u = dir.appendingPathComponent(fileName(name, i, captures.count))
                try c.imageData.write(to: u)
                urls.append(u)
            }
        } catch {
            try? FileManager.default.removeItem(at: dir)
            return notice("공유할 파일을 만들지 못했어요. 저장 공간을 확인해 주세요.")
        }
        let vc = UIActivityViewController(activityItems: urls, applicationActivities: nil)
        vc.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: dir) }
        present(vc)
    }

    /// 사진 앱에 저장
    static func save(_ captures: [Capture]) {
        let data = captures.map(\.imageData).filter { !$0.isEmpty }
        guard !data.isEmpty else { return }
        Task {
            let ok = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
            guard ok == .authorized || ok == .limited else {
                let a = UIAlertController(title: "사진 앱에 저장할 수 없어요", message: "설정에서 I-grab의 사진 추가를 허용하면 저장할 수 있어요.", preferredStyle: .alert)
                a.addAction(UIAlertAction(title: "설정 열기", style: .default) { _ in
                    if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
                })
                a.addAction(UIAlertAction(title: "닫기", style: .cancel))
                return present(a)
            }
            do {
                try await add(data)
                notice("사진 앱에 \(data.count)장 저장했어요", brief: true)
            } catch {
                notice("저장하지 못했어요. 저장 공간을 확인하고 다시 해 보세요.")
            }
        }
    }

    // 사진 앱은 이 일을 자기 줄에서 하므로 화면 쪽과 떼어 둔다
    private nonisolated static func add(_ data: [Data]) async throws {
        try await PHPhotoLibrary.shared().performChanges {
            for d in data { PHAssetCreationRequest.forAsset().addResource(with: .photo, data: d, options: nil) }
        }
    }

    private static func fileName(_ name: String, _ i: Int, _ total: Int) -> String {
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "/\\:*?\"<>|\n")).joined(separator: " ").prefix(60)
        let base = safe.trimmingCharacters(in: .whitespaces).isEmpty ? "I-grab" : String(safe)
        return total == 1 ? "\(base).jpg" : "\(base) \(String(format: "%02d", i + 1)).jpg"
    }

    private static func notice(_ text: String, brief: Bool = false) {
        let a = UIAlertController(title: nil, message: text, preferredStyle: .alert)
        if !brief { a.addAction(UIAlertAction(title: "확인", style: .default)) }
        present(a)
        if brief { DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) { a.dismiss(animated: true) } }
    }

    /// 메뉴가 닫히는 동안에는 새 창이 안 뜨므로 조금 기다렸다가 맨 위 화면에 띄운다
    private static func present(_ vc: UIViewController) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
            guard var top = scene?.keyWindow?.rootViewController else { return }
            while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
            // 아이패드는 공유 창이 어디서 나올지 정해 줘야 한다
            if let pop = vc.popoverPresentationController {
                pop.sourceView = top.view
                pop.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            top.present(vc, animated: true)
        }
    }
}

/// 공유 · 다운로드 메뉴 항목(스크랩북 전체 또는 한 장)
struct ExportMenuItems: View {
    let captures: [Capture]
    let name: String
    var whole = false

    var body: some View {
        Button(whole ? "전체 공유 (\(captures.count)장)" : "공유", systemImage: "square.and.arrow.up") { Export.share(captures, name: name) }
            .disabled(captures.isEmpty)
        Button(whole ? "전체 사진 앱에 다운로드" : "사진 앱에 다운로드", systemImage: "arrow.down.to.line") { Export.save(captures) }
            .disabled(captures.isEmpty)
    }
}
