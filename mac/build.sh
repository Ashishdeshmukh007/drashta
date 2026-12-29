#!/bin/sh
# Builds Drashta.app from the screens in src/ and puts it in Applications, or in the folder you name:
#   sh mac/build.sh [folder]
# For Apple chips and Intel in one app (what a release has):
#   CPUS="arm64 x86_64" sh mac/build.sh [folder]
set -e
to="$(cd "${1:-/Applications}" && pwd)/Drashta.app"
cd "$(dirname "$0")/../src"
work="$(mktemp -d)"
made="$work/Drashta.app"
mkdir -p "$made/Contents/MacOS" "$made/Contents/Resources/web/vendor"
# Only the files the page names go in. A bank statement lying next to them never does.
cp index.html styles.css $(grep -o 'src="[a-z]*\.js"' index.html | cut -d'"' -f2) "$made/Contents/Resources/web/"
cp vendor/*.js vendor/LICENSE* "$made/Contents/Resources/web/vendor/"
cp ../mac/Info.plist "$made/Contents/"
cp ../mac/icon.icns "$made/Contents/Resources/"
for cpu in ${CPUS:-$(uname -m)}; do swiftc -O -target "$cpu-apple-macos14.0" ../mac/Drashta.swift -o "$work/for-$cpu"; done
lipo -create "$work"/for-* -output "$made/Contents/MacOS/Drashta"
codesign --force --sign - "$made"
rm -rf "$to"
mv "$made" "$to"
rm -rf "$work"
echo "Ready: $to"
