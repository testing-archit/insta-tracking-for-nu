#!/usr/bin/env bash
# Installs ffmpeg from the packages the workflow keeps between runs, or downloads them. GitHub's package mirror sometimes hangs for minutes, so each try gets a limit.
set -uo pipefail
kept="$HOME/ffmpeg-debs"; mkdir -p "$kept/partial"
if ls "$kept"/*.deb >/dev/null 2>&1 && sudo dpkg -i "$kept"/*.deb >/dev/null 2>&1; then echo "From the cache"; exec ffmpeg -hide_banner -version; fi
for try in 1 2 3; do
  sudo timeout 100 sh -c "dpkg --configure -a && apt-get -o Acquire::http::Timeout=15 -o Acquire::Retries=2 update -qq && apt-get install -yqq --no-install-recommends -o Dir::Cache::archives='$kept' -o APT::Keep-Downloaded-Packages=true ffmpeg" && sudo rm -rf "$kept/partial" "$kept/lock" && sudo chown -R "$USER" "$kept" && exec ffmpeg -hide_banner -version
  echo "Try $try failed."
done
exit 1
