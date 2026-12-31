#!/usr/bin/env bash
# Starts an image with no keys and checks it answers: smoke.sh <image> <expected build>
set -euo pipefail
name="avni-smoke-$$" url=http://127.0.0.1:4179
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" -p 127.0.0.1:4179:4170 "$1" >/dev/null
for _ in $(seq 30); do curl -fs "$url/api/health" >/dev/null && break; sleep 1; done
fail() { echo "FAILED: $1"; docker logs "$name"; exit 1; }
[ "$(curl -s "$url/api/health")" = "{\"ok\":true,\"build\":\"$2\"}" ] || fail "health"
[[ "$(curl -fs "$url/")" == *'<div id='* ]] || fail "the page"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$url/api/files")" = 401 ] || fail "files are not locked"
for at in kit links; do [[ "$(curl -fs "$url/$at")" == *'isn’t public'* ]] || fail "/$at is not closed on a new install"; done
[ "$(curl -s -o /dev/null -w '%{http_code}' "$url$(curl -fs "$url/sw.js" | grep -oE '/_next/static/[^"]+\.js' | head -1)")" = 200 ] || fail "the offline files"
docker exec "$name" sh -c 'printf "1\n00:00:00,000 --> 00:00:01,000\nनमस्ते\n" > /tmp/a.srt && ffmpeg -loglevel error -y -f lavfi -i color=black:s=320x240:d=1 -vf subtitles=/tmp/a.srt -frames:v 1 /tmp/a.png' || fail "ffmpeg cannot burn in subtitles"
echo "The image works."
