#!/bin/zsh
# Runs the app in simulators against throwaway servers with stand-in AI. Needs `npm run build` first. Results: $OUT.
set -e
cd "$(dirname "$0")"
OUT=${OUT:-$(mktemp -d)}; NEW=$(mktemp -d); USED=$(mktemp -d); pids=()
trap 'kill $pids 2>/dev/null; rm -rf $NEW $USED' EXIT
serve() { NODE_ENV=test DATA_DIR=$1 PORT=$2 PUBLIC_URL=http://localhost:$2 GEMINI_API_KEY= DEEPGRAM_API_KEY= META_APP_ID= META_APP_SECRET= INSTAGRAM_TEST_TOKEN= node --disable-warning=ExperimentalWarning ../e2e/server.ts >$OUT/server-$2.log 2>&1 & pids+=$!; curl -s --retry 40 --retry-delay 1 --retry-all-errors -o /dev/null http://localhost:$2/api/health; }
serve $NEW 4181; serve $USED 4182
export TEST_RUNNER_SERVER_NEW=http://localhost:4181 TEST_RUNNER_SERVER_USED=http://localhost:4182 TEST_RUNNER_INVITE=$(cat $NEW/invite.txt)
curl -sf -o /dev/null -H 'Content-Type: application/json' -d "{\"invite\":\"$(sed 's/.*invite=//' $USED/invite.txt)\",\"passcode\":\"terrace-song\"}" http://localhost:4182/api/setup
rm -rf $OUT/result.xcresult
set +e
xcodebuild test -project AvniStudio.xcodeproj -scheme Studio -destination "platform=iOS Simulator,name=${SIM:-iPhone 17 Pro}" -derivedDataPath ${DD:-$OUT/dd} -resultBundlePath $OUT/result.xcresult -parallel-testing-enabled YES -parallel-testing-worker-count 3 "$@" >$OUT/test.log 2>&1
code=$?
grep -E "^Test [Cc]ase|error:|\*\* TEST" $OUT/test.log | sort -u
echo "Screenshots and logs: $OUT"
exit $code
