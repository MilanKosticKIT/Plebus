#!/bin/sh
# Sets the build number in Config/Base.xcconfig before an archive (#101):
#   CURRENT_PROJECT_VERSION = number of commits on HEAD (grows with every commit; App Store
#                             Connect needs a new build number per upload)
# MARKETING_VERSION (e.g. 2.0.0) comes from apple/scripts/version.ts, which xcodegen runs and
# which writes Config/Version.xcconfig; this script does not touch it.
# Usage: apple/scripts/version.sh   (BSD tools on macOS, GNU tools on Linux)
set -eu
cd "$(dirname "$0")/.."
BUILD=$(git rev-list --count HEAD)
FILE=Config/Base.xcconfig
TMP="$FILE.tmp"
sed -e "s/^CURRENT_PROJECT_VERSION = .*/CURRENT_PROJECT_VERSION = $BUILD/" "$FILE" > "$TMP"
mv "$TMP" "$FILE"
echo "CURRENT_PROJECT_VERSION = $BUILD"
