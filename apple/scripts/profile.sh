#!/bin/sh
# Records a Time Profiler trace with the app's signposts (Points of Interest, #103) on the
# iPhone 17 Pro Max simulator, against the dev server. Mac only.
#   apple/scripts/profile.sh [seconds]      default 60
# Output: apple/build/profile-<time>.trace — open it with `open apple/build/profile-*.trace`.
set -eu
cd "$(dirname "$0")/.."
SECONDS_TO_RECORD="${1:-60}"
DEVICE='iPhone 17 Pro Max'
xcodegen
xcodebuild build \
  -project Plebus.xcodeproj -scheme Plebus -configuration Release \
  -destination "platform=iOS Simulator,name=$DEVICE" \
  -derivedDataPath build/profile-dd
APP=$(find build/profile-dd/Build/Products -name 'Plebus.app' -path '*iphonesimulator*' | head -n 1)
UDID=$(xcrun simctl list devices available | grep "$DEVICE (" | head -n 1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
xcrun simctl boot "$UDID" 2>/dev/null || true
OUT="build/profile-$(date +%Y%m%d-%H%M%S).trace"
xcrun xctrace record \
  --template 'Time Profiler' \
  --instrument 'Points of Interest' \
  --device "$UDID" \
  --time-limit "${SECONDS_TO_RECORD}s" \
  --output "$OUT" \
  --launch -- "$APP" -plebus.server dev
echo "trace: apple/$OUT"
