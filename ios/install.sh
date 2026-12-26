#!/bin/zsh
# Builds, signs and installs the app on a cabled iPhone: TEAM=<Apple team id> PHONE=<device UDID> ios/install.sh
# A free Apple team's signature lasts 7 days; run this again to renew it. Data on the phone stays.
set -e
cd "$(dirname "$0")"
: ${TEAM:?Set TEAM to the Apple team id} ${PHONE:?Set PHONE to the UDID from: xcrun devicectl list devices}
DD=${DD:-$(mktemp -d)}
# Her photo as the icon, like on the site. The drawn one goes back afterwards, so the photo never reaches git.
ICON=Studio/Assets.xcassets/AppIcon.appiconset/icon.png; KEEP=$(mktemp -d); cp $ICON $KEEP/icon.png; trap 'cp $KEEP/icon.png $ICON; rm -rf $KEEP' EXIT
PHOTO=${PHOTO:-$PWD/../data/ig/profile.jpg}; SITE=$(plutil -extract StudioURL raw Studio/Info.plist)
if [[ -f $PHOTO ]] && NODE_ENV=test DATA_DIR=$KEEP/data node --disable-warning=ExperimentalWarning --input-type=module -e "import { faceIcon } from '$PWD/../server/media.ts'; await faceIcon('$PHOTO', 1024, '$KEEP/photo.png')"; then cp $KEEP/photo.png $ICON; echo "Icon: her photo"
elif curl -sf -m 15 -o $KEEP/photo.png $SITE/api/icon/512.png && sips -z 1024 1024 $KEEP/photo.png --out $ICON >/dev/null; then echo "Icon: from the site"
else cp $KEEP/icon.png $ICON; echo "Icon: the drawn one"; fi
[[ -n $ICON_ONLY ]] && { cp $ICON $ICON_ONLY; exit 0; }
if ! xcodebuild -project AvniStudio.xcodeproj -scheme Studio -configuration Release -destination "id=$PHONE" -derivedDataPath $DD -allowProvisioningUpdates DEVELOPMENT_TEAM=$TEAM build >$DD.log 2>&1; then grep -E "error:|BUILD" $DD.log | sort -u; exit 1; fi
xcrun devicectl device install app --device $PHONE $DD/Build/Products/Release-iphoneos/Studio.app
