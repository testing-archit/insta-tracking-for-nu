import Network
import SafariServices
import UIKit
import WebKit

/// What the page says is on screen. Sent by bridge.js.
struct Screen: Equatable {
    var route = "", door = false, invited = false, app = false, modal = false, dark = false, playing = false, waiting = 0, ground = [237, 242, 242], sections = Section.usual
    init() {}
    init(_ m: [String: Any]) {
        route = m["route"] as? String ?? ""; waiting = m["waiting"] as? Int ?? 0
        if let list = m["sections"] as? [[String: String]], list.count > Section.inBar { sections = list.map { Section(id: $0["id"] ?? "", name: $0["name"] ?? "") } }
        if let g = m["ground"] as? [Int], g.count == 3 { ground = g }
        func on(_ k: String) -> Bool { m[k] as? Bool ?? false }
        door = on("door"); invited = on("invited"); app = on("app"); modal = on("modal"); dark = on("dark"); playing = on("playing")
    }
    var section: String { let s = route.split(separator: "/").first.map(String.init) ?? "home"; return sections.contains { $0.id == s } ? s : "home" }
    var more: [Section] { Array(sections.dropFirst(Section.inBar)) }
    /// Her plans, and so the reminders, are for admins only, like on the site.
    var admin: Bool { sections.contains { $0.id == "team" } }
}

struct Section: Identifiable, Equatable {
    let id: String, name: String
    var symbol: String { Self.symbols[id] ?? "square.grid.2x2" }
    private static let symbols = ["home": "house", "content": "rectangle.stack", "calendar": "calendar", "music": "music.note", "instagram": "camera", "agents": "bubble.left.and.text.bubble.right", "brands": "briefcase", "insights": "chart.bar", "team": "person.2", "profile": "person"]
    /// The first four are in the tab bar, as on the site. The rest come from the page, which knows what this person may open.
    static let inBar = 4
    static let usual = [Section(id: "home", name: "Home"), Section(id: "content", name: "Content"), Section(id: "calendar", name: "Calendar"), Section(id: "music", name: "Music")]
}

enum Trouble { case noInternet, noAnswer }

/// The one web view and everything it needs from the phone.
final class Studio: NSObject {
    static let shared = Studio()
    let base: URL
    private(set) var web: WKWebView!
    private(set) var screen = Screen()
    private(set) var trouble: Trouble?
    weak var root: Root?
    private var waitingRoute: String?
    private var timer: Timer?
    private var looksOnly = Set<ObjectIdentifier>() // downloads to show rather than share
    private var saved: [ObjectIdentifier: URL] = [:]
    private let network = NWPathMonitor()
    private var online = true

    override init() {
        var address = Bundle.main.object(forInfoDictionaryKey: "StudioURL") as! String
        #if DEBUG
        address = UserDefaults.standard.string(forKey: "server") ?? address // launch argument: -server http://localhost:4180
        #endif
        base = URL(string: address)!
        super.init()
        let c = WKWebViewConfiguration()
        c.limitsNavigationsToAppBoundDomains = true
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.applicationNameForUserAgent = "AvniStudio/1.0"
        c.userContentController.add(Ear(self), name: "studio")
        let bridge = try! String(contentsOf: Bundle.main.url(forResource: "bridge", withExtension: "js")!, encoding: .utf8)
        c.userContentController.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.allowsLinkPreview = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = .canvas
        web.scrollView.backgroundColor = .canvas
        #if DEBUG
        web.isInspectable = true
        #endif
        let pull = UIRefreshControl()
        pull.addAction(UIAction { [weak self] _ in self?.reload() }, for: .valueChanged)
        web.scrollView.refreshControl = pull
        network.pathUpdateHandler = { path in
            let up = path.status == .satisfied
            Task { @MainActor in Studio.shared.online = up; if up { Studio.shared.retryIfNeeded() } }
        }
        network.start(queue: .main)
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "fresh") { // launch argument for tests: -fresh YES
            Task { await WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast); load() }
            return
        }
        #endif
        load()
    }

    // Getting around
    private func load() {
        var url = base.absoluteString + "/"
        if let r = waitingRoute { url += "#/\(r)"; waitingRoute = nil } else if !screen.route.isEmpty, screen.app { url += "#/\(screen.route)" }
        web.load(URLRequest(url: URL(string: url) ?? base))
    }
    func reload() { if web.url == nil || trouble != nil { load() } else { web.reload() } }
    func retryIfNeeded() { if trouble != nil, !web.isLoading { load() } }
    /// Opens a page such as "calendar" or "content/project/<id>".
    func go(_ route: String) {
        guard route.wholeMatch(of: /[\w\/-]+/) != nil else { return }
        if screen.app, trouble == nil { run("location.hash = '#/' + route", ["route": route]) } else { waitingRoute = route }
    }
    func tapped(_ section: String) {
        run("if (location.hash === '#/' + s || (s === 'home' && !location.hash)) scrollTo({ top: 0, behavior: 'smooth' }); else location.hash = '#/' + s", ["s": section])
    }
    /// Takes a whole invite link, or a message with one in it.
    func useInvite(_ text: String) -> Bool {
        guard let code = text.firstMatch(of: /invite=([\w-]+)/)?.1 else { return false }
        run("location.hash = '#invite=' + code; location.reload()", ["code": String(code)])
        return true
    }
    private func run(_ js: String, _ args: [String: Any] = [:]) { Task { _ = try? await web.callAsyncJavaScript(js, arguments: args, contentWorld: .page) } }

    /// Her plans in calendar format, through the page so her sign-in is used. Nil when signed out or offline.
    func plans() async -> String? {
        guard screen.app, trouble == nil else { return nil }
        let js = "const r = await fetch('/api/calendar'); if (!r.ok) return null; const p = await fetch(new URL((await r.json()).url).pathname); return p.ok ? await p.text() : null"
        return try? await web.callAsyncJavaScript(js, contentWorld: .page) as? String
    }

    // What the page says
    fileprivate func heard(_ m: [String: Any]) {
        if let title = m["print"] as? String { printPage(title); return }
        if m["phone"] != nil { root?.showPhone(); return }
        let next = Screen(m), cameIn = next.app && !screen.app
        screen = next
        web.scrollView.refreshControl?.endRefreshing()
        set(nil)
        UIApplication.shared.isIdleTimerDisabled = next.playing
        root?.update()
        if next.door, !next.invited { Reminders.clear() } // signed out: nothing of hers stays on the phone
        if cameIn { if let r = waitingRoute { waitingRoute = nil; go(r) }; Reminders.refresh() }
    }
    private func set(_ t: Trouble?) {
        trouble = t
        timer?.invalidate(); timer = nil
        if t != nil { timer = .scheduledTimer(withTimeInterval: 10, repeats: false) { _ in Task { @MainActor in Studio.shared.retryIfNeeded() } } }
        root?.update()
    }
    private func printPage(_ title: String) {
        let info = UIPrintInfo(dictionary: nil), sheet = UIPrintInteractionController.shared
        info.jobName = title; info.outputType = .general
        sheet.printInfo = info
        sheet.printFormatter = web.viewPrintFormatter()
        sheet.present(animated: true)
    }

    // Links that leave the studio
    private func open(_ url: URL) {
        guard ["http", "https"].contains(url.scheme) else { UIApplication.shared.open(url); return }
        if url.path.contains("/dialog/oauth") { safari(url); return } // Instagram sign-in has to stay in a browser
        UIApplication.shared.open(url, options: [.universalLinksOnly: true]) { done in if !done { self.safari(url) } }
    }
    private func safari(_ url: URL) {
        let s = SFSafariViewController(url: url)
        s.delegate = self
        root?.top.present(s, animated: true)
    }
    private func ours(_ url: URL) -> Bool { url.scheme == "blob" || (url.host() == base.host() && url.port == base.port) }
}

/// The web view keeps its message handler forever, so it gets this instead of Studio.
private final class Ear: NSObject, WKScriptMessageHandler {
    weak var studio: Studio?
    init(_ s: Studio) { studio = s }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { if let b = m.body as? [String: Any] { studio?.heard(b) } }
}

extension Studio: SFSafariViewControllerDelegate {
    func safariViewControllerDidFinish(_ c: SFSafariViewController) { if screen.section == "profile" || screen.section == "instagram" || screen.section == "home" { web.reload() } }
}

extension Studio: WKNavigationDelegate, WKUIDelegate {
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = a.request.url, a.targetFrame?.isMainFrame ?? false else { return .allow }
        if a.shouldPerformDownload { return .download }
        if url.scheme == "about" { return .allow }
        guard ours(url) else { open(url); return .cancel }
        return url.path.hasPrefix("/api/") ? .download : .allow
    }
    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if r.isForMainFrame, let code = (r.response as? HTTPURLResponse)?.statusCode, code >= 500 { set(.noAnswer); return .cancel }
        return r.canShowMIMEType ? .allow : .download
    }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { failed(e) }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { failed(e) }
    private func failed(_ e: Error) {
        web.scrollView.refreshControl?.endRefreshing()
        let e = e as NSError
        if (e.domain == "WebKitErrorDomain" && [102, 204].contains(e.code)) || e.code == NSURLErrorCancelled { return } // turned into a download, or replaced by a newer load
        set(online && e.code != NSURLErrorNotConnectedToInternet ? .noAnswer : .noInternet)
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { load() }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        guard let url = a.request.url else { return nil }
        if ours(url), url.path.hasPrefix("/api/") || url.scheme == "blob" {
            w.startDownload(using: a.request) { d in self.looksOnly.insert(ObjectIdentifier(d)); self.begin(d) }
        } else if ours(url) { safari(url) } else { open(url) }
        return nil
    }
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        o.host == base.host() ? .grant : .deny // iOS still asks her once for the app itself
    }
}

extension Studio: WKDownloadDelegate {
    private func begin(_ d: WKDownload) { d.delegate = self; root?.busy(d.progress) }
    func webView(_ w: WKWebView, navigationAction: WKNavigationAction, didBecome d: WKDownload) { begin(d) }
    func webView(_ w: WKWebView, navigationResponse: WKNavigationResponse, didBecome d: WKDownload) { begin(d) }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String) async -> URL? {
        if let code = (r as? HTTPURLResponse)?.statusCode, code >= 400 { root?.busy(nil); root?.tell("That file couldn’t be opened", "Try again in a moment."); return nil }
        let dir = FileManager.default.temporaryDirectory.appending(path: "files", directoryHint: .isDirectory)
        try? FileManager.default.removeItem(at: dir) // the last file has been handed over by now
        let own = dir.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: own, withIntermediateDirectories: true)
        let file = own.appending(path: name)
        saved[ObjectIdentifier(d)] = file
        return file
    }
    func downloadDidFinish(_ d: WKDownload) {
        let id = ObjectIdentifier(d)
        root?.busy(nil)
        guard let file = saved.removeValue(forKey: id) else { return }
        root?.hand(over: file, look: looksOnly.remove(id) != nil)
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) {
        let id = ObjectIdentifier(d)
        looksOnly.remove(id)
        root?.busy(nil)
        if saved.removeValue(forKey: id) != nil { root?.tell("The download stopped", "Check your internet and try again.") }
    }
}

extension UIColor {
    static let canvas = UIColor(red: 0xED / 255, green: 0xF2 / 255, blue: 0xF2 / 255, alpha: 1)
    static let night = UIColor(named: "Night")!
}
