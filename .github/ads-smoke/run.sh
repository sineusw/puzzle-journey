#!/usr/bin/env bash
# usage: run.sh <-project|-workspace> <path>
set -euo pipefail
ID=$(xcrun simctl list devices available -j | python3 -c 'import json,sys;d=json.load(sys.stdin)["devices"];print([x["udid"] for r in sorted(d,reverse=True) if "iOS" in r for x in d[r] if x["name"].startswith("iPhone")][0])')
xcrun simctl boot "$ID" || true
xcrun simctl bootstatus "$ID" -b
set +e
xcodebuild test "$1" "$2" -scheme AdsSmoke -configuration Debug -destination "platform=iOS Simulator,id=$ID" \
  -resultBundlePath "$RUNNER_TEMP/smoke.xcresult" CODE_SIGNING_ALLOWED=NO > "$RUNNER_TEMP/smoke.log" 2>&1
RC=$?
set -e
grep -E "ADS_SMOKE|error:|Test Case|BUILD FAILED|TEST (SUCCEEDED|FAILED)" "$RUNNER_TEMP/smoke.log" | tail -60 || true
mkdir -p "$RUNNER_TEMP/shots"
xcrun xcresulttool export attachments --path "$RUNNER_TEMP/smoke.xcresult" --output-path "$RUNNER_TEMP/shots" || true
exit $RC
