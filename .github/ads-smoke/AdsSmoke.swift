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
        var t: Int { Int(Date().timeIntervalSince(start)) }
        while t < 240 {
            Thread.sleep(forTimeInterval: 3)
            clearAlerts()
            let s = status()
            if !s.isEmpty { last = s }
            let buttons = app.buttons.allElementsBoundByIndex.prefix(14).map { "\($0.label)@\(Int($0.frame.midX)),\(Int($0.frame.midY))" }
            let texts = app.staticTexts.allElementsBoundByIndex.prefix(8).map { $0.label.prefix(40) }
            print("ADS_SMOKE t=\(t) \(s) || alerts=\(springboard.alerts.count) buttons=\(buttons) texts=\(texts)")
            n += 1
            if s.contains("RESULT") { break }
            // Give the reward time to be earned, then close the ad the way a player would.
            if t > 60 {
                let close = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'close' OR label CONTAINS[c] 'dismiss' OR label CONTAINS[c] 'skip'")).allElementsBoundByIndex.first { $0.isHittable }
                if let close = close { close.tap() } else {
                    let spots: [(Double, Double)] = [(0.92, 0.08), (0.08, 0.08), (0.92, 0.05), (0.08, 0.05), (0.94, 0.11)]
                    let p = spots[n % spots.count]
                    app.coordinate(withNormalizedOffset: CGVector(dx: p.0, dy: p.1)).tap()
                }
            }
        }
        shot("end")
        print("ADS_SMOKE_FINAL \(last)")
        XCTAssertTrue(last.contains("SHOWED"), "No test ad was shown: \(last)")
        XCTAssertTrue(last.contains("RESULT ok"), "The game did not get the right answer back: \(last)")
    }
}
