#!/usr/bin/env bash
# usage: run.sh <-project|-workspace> <path>
set -euo pipefail
ID=$(xcrun simctl list devices available -j | python3 -c 'import json,sys;d=json.load(sys.stdin)["devices"];print([x["udid"] for r in sorted(d,reverse=True) if "iOS" in r for x in d[r] if x["name"].startswith("iPhone")][0])')
xcrun simctl boot "$ID" || true
xcrun simctl bootstatus "$ID" -b
XC=(xcodebuild "$1" "$2" -scheme AdsSmoke -configuration Debug -destination "platform=iOS Simulator,id=$ID" CODE_SIGNING_ALLOWED=NO)
show() { while IFS= read -r l; do printf '%s %s\n' "$(date +%T)" "$l"; done; }
echo "$(date +%T) building"
"${XC[@]}" build-for-testing > "$RUNNER_TEMP/build.log" 2>&1 || { grep -E "error:|BUILD" "$RUNNER_TEMP/build.log" | tail -20; exit 1; }
echo "$(date +%T) built"
set +e
# Stop a stuck test after 10 minutes so its log is still readable.
perl -e 'alarm 600; exec @ARGV' "${XC[@]}" test-without-building -resultBundlePath "$RUNNER_TEMP/smoke.xcresult" 2>&1 \
  | tee "$RUNNER_TEMP/smoke.log" | grep --line-buffered -E "ADS_SMOKE|error:|Test Case|t = |TEST " | cut -c1-240 | show
RC=${PIPESTATUS[0]}
set -e
mkdir -p "$RUNNER_TEMP/shots"
xcrun xcresulttool export attachments --path "$RUNNER_TEMP/smoke.xcresult" --output-path "$RUNNER_TEMP/shots" || true
exit $RC
