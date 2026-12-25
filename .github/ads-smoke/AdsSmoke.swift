import XCTest

/// Opens one Google TEST ad in the simulator, watches it, closes it and checks what the game got back.
/// The page prints its progress in a line that starts with "SMOKE" (see inject.py).
final class AdsSmoke: XCTestCase {
    let app = XCUIApplication()
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    struct Seen { let label: String; let frame: CGRect; let type: XCUIElement.ElementType }

    /// One snapshot per look: asking for elements one by one fails while the screen is changing.
    func look(_ a: XCUIApplication) -> [Seen] {
        guard let root = try? a.snapshot() else { return [] }
        var out: [Seen] = [], queue: [XCUIElementSnapshot] = [root]
        while let e = queue.popLast() {
            if !e.label.isEmpty && !e.frame.isEmpty { out.append(Seen(label: e.label, frame: e.frame, type: e.elementType)) }
            queue.append(contentsOf: e.children)
        }
        return out
    }

    func tap(_ a: XCUIApplication, _ x: CGFloat, _ y: CGFloat) {
        a.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)).tap()
    }

    func testAd() {
        app.launch()
        let start = Date()
        var t: Int { Int(Date().timeIntervalSince(start)) }
        var last = "", n = 0, presses = 0
        while t < 260 {
            Thread.sleep(forTimeInterval: 3)
            n += 1
            let refuse = ["Ask App Not to Track", "Don’t Allow", "Don't Allow", "Not Now", "Cancel"]
            if let b = look(springboard).first(where: { $0.type == .button && refuse.contains($0.label) }) {
                print("ADS_SMOKE t=\(t) system prompt, pressed \(b.label)")
                tap(springboard, b.frame.midX, b.frame.midY)
                continue
            }
            let seen = look(app)
            let s = seen.first { $0.label.hasPrefix("SMOKE") }?.label ?? ""
            if !s.isEmpty { last = s }
            let rest = seen.filter { !$0.label.hasPrefix("SMOKE") && $0.type != .application }.prefix(12).map { "\($0.label.prefix(28))@\(Int($0.frame.midX)),\(Int($0.frame.midY))" }
            print("ADS_SMOKE t=\(t) [\(s)] sees \(rest)")
            if s.contains("RESULT") { break }
            // Give the reward time to be earned, then close the ad the way a player would.
            if t > 60 {
                let words = ["close", "dismiss", "skip"]
                // An ad can carry more than one of these; try each in turn, the plain "Close" first.
                let found = seen.filter { e in words.contains { e.label.lowercased().contains($0) } && e.frame.width < 200 }
                    .sorted { $0.label.count < $1.label.count }
                if !found.isEmpty {
                    let c = found[presses % found.count]
                    presses += 1
                    print("ADS_SMOKE t=\(t) pressed \(c.label)")
                    tap(app, c.frame.midX, c.frame.midY)
                } else {
                    let spots: [(Double, Double)] = [(0.92, 0.08), (0.08, 0.08), (0.92, 0.05), (0.08, 0.05), (0.94, 0.11)]
                    let p = spots[n % spots.count]
                    app.coordinate(withNormalizedOffset: CGVector(dx: p.0, dy: p.1)).tap()
                }
            }
        }
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.lifetime = .keepAlways
        add(a)
        print("ADS_SMOKE_FINAL \(last)")
        XCTAssertTrue(last.contains("SHOWED"), "No test ad was shown: \(last)")
        XCTAssertTrue(last.contains("RESULT ok"), "The game did not get the right answer back: \(last)")
    }
}
