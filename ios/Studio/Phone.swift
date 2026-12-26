import LocalAuthentication
import SwiftUI
import UserNotifications

/// Settings that belong to this phone rather than to the studio.
struct Phone: View {
    @AppStorage("lock") private var lock = false
    @AppStorage("reminders") private var reminders = false
    @AppStorage("morningHour") private var hour = 9
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var blocked = false
    @State private var planned: Int?

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Section {
                    Toggle("Ask for Face ID", isOn: Binding(get: { lock }, set: { on in Task { if await Lock.check(on ? "Turn on the lock" : "Turn off the lock") { lock = on } } }))
                } footer: { Text("When you open the app, or come back to it after a minute.") }
                if Studio.shared.screen.admin { SwiftUI.Section {
                    Toggle("Reminders", isOn: Binding(get: { reminders }, set: turn))
                    if reminders {
                        Picker("Each morning at", selection: $hour) { ForEach(6..<13) { Text($0 == 12 ? "12 noon" : "\($0) am").tag($0) } }.onChange(of: hour) { Reminders.refresh(now: true) }
                    }
                } footer: {
                    Text(!reminders ? "What’s on today, and an hour before anything with a time." : planned.map { $0 == 0 ? "Nothing coming up in your calendar yet." : "\($0) coming up. The list is read from your calendar each time you open the app." } ?? "Reading your calendar.")
                } }
            }
            .navigationTitle("This iPhone").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .alert("Notifications are off", isPresented: $blocked) {
                Button("Open Settings") { openURL(URL(string: UIApplication.openNotificationSettingsURLString)!) }
                Button("Not now", role: .cancel) {}
            } message: { Text("Allow them for Avni’s Studio in Settings, then turn this on.") }
            .task { planned = await Reminders.count() }
            .onReceive(NotificationCenter.default.publisher(for: Reminders.changed)) { _ in Task { planned = await Reminders.count() } }
        }
    }
    private func turn(_ on: Bool) {
        guard on else { reminders = false; Reminders.clear(); return }
        Task {
            if (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) == true { reminders = true; planned = nil; Reminders.refresh(now: true) } else { blocked = true }
        }
    }
}

/// Covers everything, sheets included, until Face ID or the phone's passcode says yes.
final class Lock {
    private let window: UIWindow
    private var since: Date? = .distantPast // locked from a fresh start
    private var asking = false
    private static var on: Bool { UserDefaults.standard.bool(forKey: "lock") }

    init(scene: UIWindowScene) {
        window = UIWindow(windowScene: scene)
        window.windowLevel = .alert + 1
        window.rootViewController = UIHostingController(rootView: LockScreen { [weak self] in self?.ask() })
        window.isHidden = !Self.on
    }
    func left() { if Self.on { window.isHidden = false } }
    func away() { if since == nil { since = .now } }
    func opened() {
        guard Self.on else { window.isHidden = true; since = nil; return }
        guard !asking else { return }
        if let since, since.timeIntervalSinceNow < -60 { ask() } else { window.isHidden = true; since = nil }
    }
    private func ask() {
        guard !asking else { return }
        asking = true
        Task {
            if await Self.check("Open your studio") { window.isHidden = true; since = nil }
            try? await Task.sleep(for: .milliseconds(500)) // the Face ID panel makes the app inactive and active again
            asking = false
        }
    }
    static func check(_ why: String) async -> Bool {
        let c = LAContext()
        guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else { return true } // no passcode on the phone, so nothing to check
        return (try? await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: why)) ?? false
    }
}
private struct LockScreen: View {
    let open: () -> Void
    var body: some View {
        ZStack { Color(.night).ignoresSafeArea(); Image("Mark"); Button("Unlock", systemImage: "faceid", action: open).buttonStyle(.glass).controlSize(.large).foregroundStyle(.white).offset(y: 165) }
    }
}
