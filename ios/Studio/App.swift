import UIKit
import UserNotifications

@main final class AppDelegate: UIResponder, UIApplicationDelegate, @MainActor UNUserNotificationCenterDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UserDefaults.standard.register(defaults: ["morningHour": 9])
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .sound] }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        if let route = response.notification.request.content.userInfo["route"] as? String { Studio.shared.go(route) }
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var lock: Lock?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        if let item = options.shortcutItem { Studio.shared.go(item.type) }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = Root()
        window.makeKeyAndVisible()
        self.window = window
        lock = Lock(scene: scene)
    }
    func windowScene(_ scene: UIWindowScene, performActionFor item: UIApplicationShortcutItem) async -> Bool { Studio.shared.go(item.type); return true }
    func sceneDidBecomeActive(_ scene: UIScene) { lock?.opened(); Studio.shared.retryIfNeeded(); Reminders.refresh() }
    func sceneWillResignActive(_ scene: UIScene) { lock?.left() }
    func sceneDidEnterBackground(_ scene: UIScene) { lock?.away(); Reminders.refreshBeforeSleep() }
}
