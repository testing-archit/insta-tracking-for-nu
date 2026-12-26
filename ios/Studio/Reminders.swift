import UIKit
import UserNotifications

/// Reminders made on the phone from her calendar, because push needs a paid Apple developer account.
enum Reminders {
    static let changed = Notification.Name("reminders")
    private static let center = UNUserNotificationCenter.current()
    private static var last = Date.distantPast, running = false
    private static var on: Bool { UserDefaults.standard.bool(forKey: "reminders") }

    static func clear() { center.removeAllPendingNotificationRequests() }
    static func count() async -> Int { await center.pendingNotificationRequests().count }
    static func refresh(now: Bool = false) { if on, now || last.timeIntervalSinceNow < -300 { Task { await plan() } } }
    /// She may have just moved something, so look once more on the way out.
    static func refreshBeforeSleep() {
        guard on else { return }
        let id = UIApplication.shared.beginBackgroundTask()
        Task { try? await Task.sleep(for: .seconds(2)); await plan(); UIApplication.shared.endBackgroundTask(id) }
    }
    private static func plan() async {
        guard !running else { return }
        running = true; defer { running = false }
        guard let text = await Studio.shared.plans() else { return } // keep the old ones when there is no connection
        guard on else { return }
        clear()
        for r in requests(from: events(in: text), hour: UserDefaults.standard.integer(forKey: "morningHour"), now: .now) { try? await center.add(r) }
        last = .now
        NotificationCenter.default.post(name: changed, object: nil)
    }

    struct Event: Equatable { var uid = "", title = "", note = "", start = Date.distantPast, timed = false }
    /// Reads the format written by calendar() in server/more.ts.
    static func events(in ics: String) -> [Event] {
        let day = DateFormatter(), time = DateFormatter()
        for f in [day, time] { f.locale = Locale(identifier: "en_US_POSIX") }
        day.dateFormat = "yyyyMMdd"; time.dateFormat = "yyyyMMdd'T'HHmmss'Z'"; time.timeZone = .gmt
        let plain = { (s: Substring) -> String in String(s).replacing(/\\(.)/) { $0.1 == "n" ? " " : String($0.1) } }
        var out: [Event] = [], e = Event()
        for line in ics.replacingOccurrences(of: "\r\n ", with: "").components(separatedBy: "\r\n") {
            guard let colon = line.firstIndex(of: ":") else { continue }
            let key = line[..<colon], value = line[line.index(after: colon)...]
            switch key {
            case "BEGIN" where value == "VEVENT": e = Event()
            case "UID": e.uid = value.replacingOccurrences(of: "@avnis-studio", with: "")
            case "SUMMARY": e.title = plain(value)
            case "DESCRIPTION": e.note = plain(value)
            case "DTSTART": e.start = time.date(from: String(value)) ?? .distantPast; e.timed = true
            case "DTSTART;VALUE=DATE": e.start = day.date(from: String(value)) ?? .distantPast
            case "END" where value == "VEVENT": if e.start != .distantPast, e.note != "Posted" { out.append(e) }
            default: break
            }
        }
        return out.sorted { $0.start < $1.start }
    }
    static func requests(from events: [Event], hour: Int, now: Date) -> [UNNotificationRequest] {
        let cal = Calendar.current
        var all: [(Date, UNMutableNotificationContent, String)] = []
        for (day, list) in Dictionary(grouping: events, by: { cal.startOfDay(for: $0.start) }) {
            guard let at = cal.date(bySettingHour: hour, minute: 0, second: 0, of: day) else { continue }
            all.append((at, content(list.count == 1 ? "Today" : "\(list.count) things today", list.map(\.title).joined(separator: "\n"), "calendar/calendar"), "day-\(Int(day.timeIntervalSince1970))"))
        }
        for e in events where e.timed && e.note != "Scheduled" { // scheduled posts go out by themselves
            let project = e.uid.hasSuffix("-post") ? "content/project/\(e.uid.dropLast(5))" : "calendar/calendar"
            all.append((e.start.addingTimeInterval(-3600), content(e.title, "At \(e.start.formatted(date: .omitted, time: .shortened))", project), "at-\(e.uid)"))
        }
        // iOS keeps at most 64.
        return all.filter { $0.0 > now }.sorted { $0.0 < $1.0 }.prefix(60).map { at, c, id in
            UNNotificationRequest(identifier: id, content: c, trigger: UNCalendarNotificationTrigger(dateMatching: cal.dateComponents([.year, .month, .day, .hour, .minute], from: at), repeats: false))
        }
    }
    private static func content(_ title: String, _ body: String, _ route: String) -> UNMutableNotificationContent {
        let c = UNMutableNotificationContent()
        c.title = title; c.body = body; c.sound = .default; c.userInfo = ["route": route]
        return c
    }
}
