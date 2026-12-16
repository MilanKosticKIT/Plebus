#!/bin/sh
# Generates the Xcode project, runs the UI tests on the iPhone 17 Pro Max simulator against the
# dev server, and exports the screenshots to ui-shots/app/. Mac only.
set -eu
cd "$(dirname "$0")/.."
xcodegen
rm -rf build/ui.xcresult
xcodebuild test \
  -project Plebus.xcodeproj -scheme Plebus \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro Max' \
  -resultBundlePath build/ui.xcresult
mkdir -p ../ui-shots/app
xcrun xcresulttool export attachments --path build/ui.xcresult --output-path ../ui-shots/app
echo "screenshots: ui-shots/app/"
