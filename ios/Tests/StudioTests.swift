import XCTest

/// Drives the real app against throwaway servers started by ios/test.sh. Each class stands alone.
class Base: XCTestCase {
    @MainActor lazy var app = XCUIApplication()
    @MainActor var web: XCUIElement { app.webViews.firstMatch }
    @MainActor var bar: XCUIElement { app.tabBars.firstMatch }
    override func setUp() async throws { continueAfterFailure = false }

    @MainActor func open(_ server: String, _ more: [String] = []) { app.launchArguments = ["-server", server, "-fresh", "YES"] + more; app.launch() }
    @MainActor func see(_ e: XCUIElement, _ wait: TimeInterval = 15, _ line: UInt = #line) { XCTAssertTrue(e.waitForExistence(timeout: wait), "\(e) never appeared", line: line) }
    @MainActor func gone(_ e: XCUIElement, _ line: UInt = #line) { XCTAssertTrue(e.waitForNonExistence(timeout: 8), "\(e) is still there", line: line) }
    @MainActor func shot(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    @MainActor func text(_ s: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", s)).firstMatch }
    @MainActor func signIn(_ email: String? = nil) {
        if let email { let e = web.textFields.firstMatch; see(e); e.tap(); e.typeText(email) }
        let field = web.secureTextFields.firstMatch
        see(field); field.tap(); field.typeText("terrace-song\n")
        let later = app.buttons["Not Now"]
        if later.waitForExistence(timeout: 3) { later.tap() }
        see(bar)
    }
    static func env(_ k: String) -> String { ProcessInfo.processInfo.environment[k] ?? "" }
}

final class FirstRun: Base {
    @MainActor func testInviteThenRoundTheTabs() {
        open(Base.env("SERVER_NEW"))
        let invite = app.buttons["I have an invite link"]
        see(invite); shot("door"); XCTAssertFalse(bar.exists, "no tab bar before signing in")
        invite.tap()
        let field = app.alerts.textFields.firstMatch
        see(field); field.typeText("hello"); app.alerts.buttons["Open"].tap()
        see(app.alerts["That isn’t an invite link"]); app.alerts.buttons["OK"].tap()
        invite.tap(); see(field); field.typeText(Base.env("INVITE")); app.alerts.buttons["Open"].tap()
        see(text("Welcome, admin")); gone(invite); shot("welcome")
        signIn(); shot("home")

        for name in ["Content", "Calendar", "Music"] {
            bar.buttons[name].tap(); see(web.staticTexts[name].firstMatch); XCTAssertTrue(bar.buttons[name].isSelected); shot(name)
        }
        bar.buttons["More"].tap(); let brands = app.collectionViews.buttons["Brands"]; see(brands); XCTAssertTrue(app.collectionViews.buttons["Team"].exists); shot("more"); brands.tap()
        gone(brands); see(web.staticTexts["Brands"].firstMatch); XCTAssertTrue(bar.buttons["More"].isSelected); shot("brands")
        bar.buttons["Home"].tap(); see(web.textViews.firstMatch)
    }
}

final class SignedIn: Base {
    @MainActor func testSheetsFilesAndReminders() {
        open(Base.env("SERVER_USED")); signIn("admin@example.com")
        // Stays signed in, and opens on the page it is sent to.
        app.terminate(); app.launchArguments = ["-server", Base.env("SERVER_USED")]; app.launch(); see(bar)

        bar.buttons["Content"].tap(); see(web.staticTexts["Content"].firstMatch)
        web.links["Ideas"].firstMatch.tap()
        let add = web.buttons.matching(NSPredicate(format: "label BEGINSWITH 'New idea' OR label BEGINSWITH 'Add'")).firstMatch
        see(add); add.tap(); see(web.buttons["Done"]); gone(bar); shot("sheet"); web.buttons["Done"].tap(); see(bar)

        bar.buttons["More"].tap(); app.collectionViews.buttons["Profile"].tap()
        web.links["Settings"].firstMatch.tap()
        let once = web.links["Download once"]; see(once); shot("settings")
        for _ in 0..<12 where !once.isHittable { web.swipeUp() }
        once.tap(); see(app.otherElements["ActivityListView"]); shot("share")
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).tap(); gone(app.otherElements["ActivityListView"])

        let phone = web.buttons["Reminders on this iPhone"]
        for _ in 0..<12 where !phone.isHittable { web.swipeDown(velocity: .slow) }
        phone.tap(); let toggle = app.switches["Reminders"]; see(toggle); toggle.switches.firstMatch.tap()
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow"]; see(allow); allow.tap()
        see(text("coming up")); shot("phone")
    }
}

final class Member: Base {
    @MainActor func testSeesOnlyTheirSections() {
        open(Base.env("SERVER_USED")); signIn("member@example.com")
        bar.buttons["More"].tap(); see(app.collectionViews.buttons["Profile"]); shot("member")
        for name in ["Agents", "Brands", "Team"] { XCTAssertFalse(app.collectionViews.buttons[name].exists, "\(name) should be hidden") }
        app.collectionViews.buttons["This iPhone"].tap(); see(app.switches["Ask for Face ID"]); XCTAssertFalse(app.switches["Reminders"].exists)
    }
}

final class Unreachable: Base {
    @MainActor func testSaysSoAndOffersAnotherTry() {
        open("http://localhost:4199") // nothing listens here
        see(app.staticTexts["The studio isn’t answering"], 30); shot("unreachable")
        app.buttons["Try again"].tap(); see(app.staticTexts["The studio isn’t answering"]); XCTAssertFalse(bar.exists)
    }
}
