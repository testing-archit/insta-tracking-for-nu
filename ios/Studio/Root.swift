import QuickLook
import SwiftUI
import WebKit

/// The web view with a native tab bar over it, and whatever has to cover them.
final class Root: UIViewController, UITabBarDelegate, @MainActor QLPreviewControllerDataSource {
    private let studio = Studio.shared, page = UIViewController(), bar = UITabBar()
    private var cover: UIHostingController<Cover>!
    private let invite = UIButton(configuration: .gray())
    private var progress: UIHostingController<Busy>?
    private var preview: URL?
    private var started = false

    override func viewDidLoad() {
        view.backgroundColor = .canvas
        addChild(page); view.addSubview(page.view); page.didMove(toParent: self)
        let web = studio.web!
        page.view.addSubview(web)
        bar.delegate = self
        bar.items = Section.tabs.enumerated().map { UITabBarItem(title: $1.name, image: UIImage(systemName: $1.symbol), tag: $0) } + [UITabBarItem(title: "More", image: UIImage(systemName: "ellipsis"), tag: Section.tabs.count)]
        bar.tintColor = UIColor(named: "AccentColor")
        bar.isHidden = true
        invite.configuration?.title = "I have an invite link"
        invite.configuration?.cornerStyle = .capsule
        invite.addAction(UIAction { [weak self] _ in self?.askForInvite() }, for: .touchUpInside)
        invite.isHidden = true
        cover = UIHostingController(rootView: Cover(trouble: nil))
        addChild(cover)
        for v in [bar, invite, cover.view!] { view.addSubview(v) }
        cover.didMove(toParent: self)
        for v in [page.view!, web, bar, invite, cover.view!] { v.translatesAutoresizingMaskIntoConstraints = false }
        func fill(_ a: UIView, _ b: UIView) -> [NSLayoutConstraint] { [a.topAnchor.constraint(equalTo: b.topAnchor), a.bottomAnchor.constraint(equalTo: b.bottomAnchor), a.leadingAnchor.constraint(equalTo: b.leadingAnchor), a.trailingAnchor.constraint(equalTo: b.trailingAnchor)] }
        NSLayoutConstraint.activate(fill(page.view, view) + fill(cover.view, view) + [
            web.topAnchor.constraint(equalTo: page.view.safeAreaLayoutGuide.topAnchor), web.bottomAnchor.constraint(equalTo: page.view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: page.view.leadingAnchor), web.trailingAnchor.constraint(equalTo: page.view.trailingAnchor),
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor), bar.trailingAnchor.constraint(equalTo: view.trailingAnchor), bar.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            invite.centerXAnchor.constraint(equalTo: view.centerXAnchor), invite.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor, constant: -16),
        ])
        studio.root = self
        update()
    }
    override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); makeRoom() }
    override var preferredStatusBarStyle: UIStatusBarStyle { !started || studio.trouble != nil || studio.screen.dark ? .lightContent : .darkContent }

    /// The page keeps its last lines clear of the tab bar through the safe area.
    private func makeRoom() {
        let room = bar.isHidden ? 0 : max(0, bar.frame.height - view.safeAreaInsets.bottom)
        if page.additionalSafeAreaInsets.bottom != room { page.additionalSafeAreaInsets.bottom = room }
    }

    func update() {
        guard isViewLoaded else { return }
        let s = studio.screen
        if s.app || s.door { started = true }
        // Once the studio is open it says itself when the connection drops, so it is only covered if it never loaded.
        cover.rootView = Cover(trouble: studio.trouble)
        cover.view.isHidden = started && studio.trouble == nil
        bar.isHidden = !s.app || s.modal
        invite.isHidden = !s.door || s.invited
        view.backgroundColor = UIColor(red: CGFloat(s.ground[0]) / 255, green: CGFloat(s.ground[1]) / 255, blue: CGFloat(s.ground[2]) / 255, alpha: 1)
        invite.configuration?.baseForegroundColor = s.dark ? .white : .night
        invite.configuration?.baseBackgroundColor = s.dark ? .white.withAlphaComponent(0.16) : .night.withAlphaComponent(0.08)
        let at = Section.all.firstIndex { $0.id == s.section } ?? 0
        bar.selectedItem = bar.items?[min(at, Section.tabs.count)]
        bar.items?.last?.badgeValue = s.waiting > 0 ? (s.waiting > 99 ? "99+" : "\(s.waiting)") : nil
        studio.web.scrollView.bounces = !s.modal
        setNeedsStatusBarAppearanceUpdate()
        makeRoom()
    }

    func tabBar(_ bar: UITabBar, didSelect item: UITabBarItem) {
        if item.tag < Section.tabs.count { studio.tapped(Section.tabs[item.tag].id); return }
        let more = UIHostingController(rootView: More(at: studio.screen.section, waiting: studio.screen.waiting, go: { [weak self] id in
            self?.dismiss(animated: true); self?.studio.tapped(id)
        }, phone: { [weak self] in self?.dismiss(animated: true) { self?.showPhone() } }))
        more.sheetPresentationController?.detents = [.medium(), .large()]
        more.sheetPresentationController?.prefersGrabberVisible = true
        present(more, animated: true)
        update() // stay on the section that is open until another is picked
    }

    // Things shown over the studio
    var top: UIViewController { var c: UIViewController = self; while let n = c.presentedViewController, !n.isBeingDismissed { c = n }; return c }
    func showPhone() { top.present(UIHostingController(rootView: Phone()), animated: true) }
    func tell(_ title: String, _ text: String) {
        let a = UIAlertController(title: title, message: text, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default))
        top.present(a, animated: true)
    }
    func askForInvite() {
        let a = UIAlertController(title: "Invite link", message: "Paste the link you were sent.", preferredStyle: .alert)
        a.addTextField { $0.placeholder = "https://…"; $0.keyboardType = .URL; $0.autocorrectionType = .no; $0.autocapitalizationType = .none }
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        a.addAction(UIAlertAction(title: "Open", style: .default) { [weak self, weak a] _ in
            if self?.studio.useInvite(a?.textFields?.first?.text ?? "") == false { self?.tell("That isn’t an invite link", "Copy the whole link, then try again.") }
        })
        top.present(a, animated: true)
    }
    func busy(_ p: Progress?) {
        progress?.view.removeFromSuperview(); progress = nil
        guard let p else { return }
        let h = UIHostingController(rootView: Busy(progress: p))
        h.view.backgroundColor = .clear
        h.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(h.view)
        NSLayoutConstraint.activate([h.view.centerXAnchor.constraint(equalTo: view.centerXAnchor), h.view.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8)])
        progress = h
    }
    func hand(over file: URL, look: Bool) {
        if look, QLPreviewController.canPreview(file as NSURL) {
            preview = file
            let q = QLPreviewController(); q.dataSource = self
            top.present(q, animated: true)
        } else { top.present(UIActivityViewController(activityItems: [file], applicationActivities: nil), animated: true) }
    }
    func numberOfPreviewItems(in c: QLPreviewController) -> Int { preview == nil ? 0 : 1 }
    func previewController(_ c: QLPreviewController, previewItemAt i: Int) -> any QLPreviewItem { preview! as NSURL }
}

/// Shown while the studio opens, and when it can't be reached.
struct Cover: View {
    let trouble: Trouble?
    var body: some View {
        ZStack {
            Color(.night).ignoresSafeArea()
            Image("Mark")
            if let trouble {
                VStack(spacing: 10) {
                    Text(trouble == .noInternet ? "You’re offline" : "The studio isn’t answering").font(.title3.weight(.semibold))
                    Text(trouble == .noInternet ? "It opens by itself when you’re back online." : "It may be restarting. This keeps trying by itself.").font(.subheadline).foregroundStyle(.white.opacity(0.75))
                    Button("Try again") { Studio.shared.reload() }.buttonStyle(.glass).controlSize(.large).padding(.top, 14)
                }
                .multilineTextAlignment(.center).foregroundStyle(.white).padding(.horizontal, 32).offset(y: 165)
            }
        }
    }
}

struct Busy: View {
    let progress: Progress
    var body: some View {
        HStack(spacing: 10) { ProgressView(); Text("Getting the file").font(.subheadline.weight(.medium)); ProgressView(progress).labelsHidden().frame(width: 70) }
            .padding(.horizontal, 18).padding(.vertical, 12).glassEffect()
    }
}

struct More: View {
    let at: String, waiting: Int, go: (String) -> Void, phone: () -> Void
    var body: some View {
        List {
            SwiftUI.Section {
                ForEach(Section.more) { s in
                    Button { go(s.id) } label: {
                        HStack { Label(s.name, systemImage: s.symbol).fontWeight(s.id == at ? .semibold : .regular); Spacer(); if s.id == at { Image(systemName: "checkmark").foregroundStyle(.tint) } }
                    }
                    .badge(s.id == "instagram" ? waiting : 0).accessibilityAddTraits(s.id == at ? .isSelected : [])
                }
            }
            SwiftUI.Section { Button(action: phone) { Label("This iPhone", systemImage: "iphone") } }
        }
        .foregroundStyle(.primary)
    }
}
