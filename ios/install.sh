#!/bin/zsh
# Builds, signs and installs the app on a cabled iPhone: TEAM=<Apple team id> PHONE=<device UDID> ios/install.sh
# A free Apple team's signature lasts 7 days; run this again to renew it. Data on the phone stays.
set -e
cd "$(dirname "$0")"
: ${TEAM:?Set TEAM to the Apple team id} ${PHONE:?Set PHONE to the UDID from: xcrun devicectl list devices}
DD=${DD:-$(mktemp -d)}
if ! xcodebuild -project AvniStudio.xcodeproj -scheme Studio -configuration Release -destination "id=$PHONE" -derivedDataPath $DD -allowProvisioningUpdates DEVELOPMENT_TEAM=$TEAM build >$DD.log 2>&1; then grep -E "error:|BUILD" $DD.log | sort -u; exit 1; fi
xcrun devicectl device install app --device $PHONE $DD/Build/Products/Release-iphoneos/Studio.app
