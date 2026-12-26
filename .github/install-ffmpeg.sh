#!/usr/bin/env bash
# GitHub's package mirror sometimes hangs for minutes, so each try gets a limit.
set -uo pipefail
for try in 1 2 3; do
  sudo timeout 100 sh -c 'dpkg --configure -a && apt-get -o Acquire::http::Timeout=15 -o Acquire::Retries=2 update -qq && apt-get install -yqq --no-install-recommends ffmpeg' && exec ffmpeg -hide_banner -version
  echo "Try $try failed."
done
exit 1
