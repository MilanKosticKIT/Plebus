#!/bin/sh
# Sets the app's version numbers in Config/Base.xcconfig before an archive (#101):
#   MARKETING_VERSION       = "version" of the root package.json (e.g. 2.0.0)
#   CURRENT_PROJECT_VERSION = number of commits on HEAD (grows with every commit; App Store
#                             Connect needs a new build number per upload)
# Usage: apple/scripts/version.sh            (prints the numbers it set)
# Works with the BSD tools on macOS and with GNU tools on Linux.
set -eu
cd "$(dirname "$0")/.."
VERSION=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' ../package.json | head -n 1)
BUILD=$(git rev-list --count HEAD)
case "$VERSION" in
  [0-9]*.[0-9]*.[0-9]*) ;;
  *) echo "package.json version '$VERSION' is not x.y.z" >&2; exit 1 ;;
esac
FILE=Config/Base.xcconfig
TMP="$FILE.tmp"
sed -e "s/^MARKETING_VERSION = .*/MARKETING_VERSION = $VERSION/" \
    -e "s/^CURRENT_PROJECT_VERSION = .*/CURRENT_PROJECT_VERSION = $BUILD/" "$FILE" > "$TMP"
mv "$TMP" "$FILE"
echo "MARKETING_VERSION = $VERSION, CURRENT_PROJECT_VERSION = $BUILD"
