#!/bin/sh
# Screenshots of the app on the iPhone 17 Pro Max simulator (dev server): main menu, then
# whatever the app shows after the given seconds. Builds first. Mac only.
# Usage: apple/scripts/shots.sh [seconds-between-shots]
#        apple/scripts/shots.sh --store <dev-game-id>   App Store shots (apple/store/screenshots.md)
set -eu
cd "$(dirname "$0")/.."
DEVICE='iPhone 17 Pro Max'
if [ "${1:-}" = "--store" ]; then
  GAME="${2:?usage: shots.sh --store <dev-game-id>}"
  OUT=../ui-shots/store
  mkdir -p "$OUT" build
  xcodegen
  xcodebuild build -project Plebus.xcodeproj -scheme Plebus -configuration Release \
    -destination "platform=iOS Simulator,name=$DEVICE" -derivedDataPath build/dd-store
  xcrun simctl boot "$DEVICE" 2>/dev/null || true
  xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100 \
    --cellularMode active --cellularBars 4 --wifiBars 3
  APP=$(find build/dd-store/Build/Products -name Plebus.app -maxdepth 3 | head -1)
  xcrun simctl install booted "$APP"
  # Opens the prepared game at once, nerd mode off (core InitData.openGame, #101).
  xcrun simctl launch booted ch.milan-kostic.plebus -plebus.server dev -plebus.game "$GAME"
  n=1
  for step in map panel market research news main stats; do
    printf 'Set up "%s" (see apple/store/screenshots.md), then press return: ' "$step"
    read -r _
    xcrun simctl io booted screenshot "$OUT/$n-$step.png"
    n=$((n + 1))
  done
  xcrun simctl status_bar booted clear
  echo "store screenshots (1320 x 2868): ui-shots/store/"
  exit 0
fi
WAIT="${1:-6}"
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
