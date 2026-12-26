# The iPhone app

A Swift app around the live studio (`StudioURL` in `Studio/Info.plist`). The screens come from the site, so a site update reaches the app without a reinstall. Needs Xcode 27 and iOS 26 or later; no packages.

| File | Does |
|---|---|
| `Studio/bridge.js` | runs in the page: hides the web tab bar, reports what is on screen. It relies on the class names `app`, `door`, `sidebar`, `tabbar`, `count` and `prompter` |
| `Studio/Studio.swift` | the web view, links, downloads, retrying; the list of sections (keep in step with `TABS` in `src/App.tsx`) |
| `Studio/Root.swift` | tab bar, More, cover, share sheet and previews |
| `Studio/Phone.swift` | Face ID lock and the This iPhone page |
| `Studio/Reminders.swift` | local reminders read from the calendar link's format (`calendar()` in `server/more.ts`) |

**Install or renew:** plug the phone in, then `TEAM=<Apple team id> PHONE=<UDID> ios/install.sh`. A free Apple team's signature lasts 7 days, then the app won't open until this is run again. The first time, trust the developer under Settings, General, VPN & Device Management.

**Test:** `npm run build`, then `ios/test.sh`. It starts its own servers and data. To try the app by hand, launch a Debug build with `-server http://localhost:4170`.

**Why reminders aren't push:** push needs a paid Apple account, so the phone plans up to 60 ahead from her calendar whenever the app is opened or left. If she doesn't open it, later changes aren't picked up.
