#!/bin/zsh
# Runs the app in simulators against throwaway servers with stand-in AI. Needs `npm run build` first. Results: $OUT.
set -e
cd "$(dirname "$0")"
OUT=${OUT:-$(mktemp -d)}; NEW=$(mktemp -d); USED=$(mktemp -d); pids=()
trap 'kill $pids 2>/dev/null; rm -rf $NEW $USED' EXIT
serve() { NODE_ENV=test DATA_DIR=$1 PORT=$2 PUBLIC_URL=http://localhost:$2 ADMIN_EMAILS=admin@example.com GEMINI_API_KEY= DEEPGRAM_API_KEY= META_APP_ID= META_APP_SECRET= INSTAGRAM_TEST_TOKEN= node --disable-warning=ExperimentalWarning ../e2e/server.ts >$OUT/server-$2.log 2>&1 & pids+=$!; curl -s --retry 40 --retry-delay 1 --retry-all-errors -o /dev/null http://localhost:$2/api/health; }
serve $NEW 4181; serve $USED 4182
export TEST_RUNNER_SERVER_NEW=http://localhost:4181 TEST_RUNNER_SERVER_USED=http://localhost:4182 TEST_RUNNER_INVITE=$(cat $NEW/invite.txt)
say() { curl -sf -b $USED/jar -c $USED/jar -H 'Content-Type: application/json' -d "$2" http://localhost:4182/api/$1; }
join() { say join "{\"invite\":\"${1##*invite=}\",\"name\":\"$2\",\"password\":\"terrace-song\"}" >/dev/null; }
join "$(cat $USED/invite.txt)" Avni
join "$(say team '{"email":"member@example.com","name":"Mem Ber","role":"member","access":[]}' | node -p 'JSON.parse(fs.readFileSync(0)).link')" "Mem Ber"
# One simulator, already running: several starting at once were too much for the machine and failed to open the app.
SIM=${SIM:-$(xcrun simctl list devices available | grep -m1 'iPhone 17 Pro (' | grep -oE '[0-9A-F-]{36}')}
xcrun simctl boot $SIM 2>/dev/null || true; xcrun simctl bootstatus $SIM >/dev/null
xcrun simctl uninstall $SIM tech.architgupta.avnistudio 2>/dev/null || true
rm -rf $OUT/result.xcresult
set +e
xcodebuild test -project AvniStudio.xcodeproj -scheme Studio -destination "id=$SIM" -derivedDataPath ${DD:-$OUT/dd} -resultBundlePath $OUT/result.xcresult -parallel-testing-enabled NO "$@" >$OUT/test.log 2>&1
code=$?
grep -E "^Test [Cc]ase|error:|\*\* TEST" $OUT/test.log | sort -u
echo "Screenshots and logs: $OUT"
exit $code
