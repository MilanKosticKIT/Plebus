#!/bin/sh
# Screenshots of the app on the iPhone 17 Pro Max simulator (dev server): main menu, then
# whatever the app shows after the given seconds. Builds first. Mac only.
# Usage: apple/scripts/shots.sh [seconds-between-shots]
set -eu
cd "$(dirname "$0")/.."
WAIT="${1:-6}"
DEVICE='iPhone 17 Pro Max'
OUT=../ui-shots/app
mkdir -p "$OUT" build
xcodegen
xcodebuild build -project Plebus.xcodeproj -scheme Plebus \
  -destination "platform=iOS Simulator,name=$DEVICE" -derivedDataPath build/dd
xcrun simctl boot "$DEVICE" 2>/dev/null || true
APP=$(find build/dd/Build/Products -name Plebus.app -maxdepth 3 | head -1)
xcrun simctl install booted "$APP"
xcrun simctl launch booted ch.milan-kostic.plebus -plebus.server dev
sleep "$WAIT"
xcrun simctl io booted screenshot "$OUT/main.png"
echo "Play to the game, panel, research and market by hand; press return for each shot."
for step in game panel research market; do
  printf '%s: ' "$step"
  read -r _
  xcrun simctl io booted screenshot "$OUT/$step.png"
done
# 390 pt wide crops (1290 px at 3x would be too big to show): scale to 390 px wide.
for f in "$OUT"/*.png; do sips --resampleWidth 390 "$f" --out "${f%.png}-390.png" >/dev/null; done
echo "screenshots: ui-shots/app/"
