import XCTest

/// Opens one Google TEST ad in the simulator, watches it, closes it and checks what the game got back.
/// The page prints its progress in a line that starts with "SMOKE" (see inject.py).
final class AdsSmoke: XCTestCase {
    let app = XCUIApplication()
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    func shot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    func status() -> String {
        let q = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'SMOKE'"))
        return q.count > 0 ? q.firstMatch.label : ""
    }

    func clearAlerts() {
        for label in ["Ask App Not to Track", "Don’t Allow", "Don't Allow", "Not Now", "Cancel"] {
            for owner in [springboard, app] {
                let b = owner.buttons[label]
                if b.exists && b.isHittable { b.tap(); return }
            }
        }
    }

    func testAd() {
        app.launch()
        var last = ""
        let start = Date()
        var n = 0
        while Date().timeIntervalSince(start) < 150 {
            Thread.sleep(forTimeInterval: 4)
            clearAlerts()
            let s = status()
            if !s.isEmpty { last = s; print("ADS_SMOKE \(s)") }
            if n % 3 == 0 { shot(String(format: "%03d", Int(Date().timeIntervalSince(start)))) }
            n += 1
            if s.contains("RESULT") { break }
            // Give the reward time to be earned, then close the ad the way a player would.
            if Date().timeIntervalSince(start) > 65 && !s.contains("RESULT") {
                let close = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'close' OR label CONTAINS[c] 'dismiss'")).allElementsBoundByIndex.first { $0.isHittable }
                if let close = close { close.tap() } else {
                    app.coordinate(withNormalizedOffset: CGVector(dx: n % 2 == 0 ? 0.92 : 0.08, dy: 0.08)).tap()
                }
            }
        }
        shot("end")
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = "tree"
        tree.lifetime = .keepAlways
        add(tree)
        print("ADS_SMOKE_FINAL \(last)")
        XCTAssertTrue(last.contains("SHOWED"), "No test ad was shown: \(last)")
        XCTAssertTrue(last.contains("RESULT ok"), "The game did not get the right answer back: \(last)")
    }
}
