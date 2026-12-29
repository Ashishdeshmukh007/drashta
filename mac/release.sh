#!/bin/sh
# Makes the three files of a release in the folder you name, for Apple and Intel chips:
#   sh mac/release.sh <empty folder>
# GitHub runs this when a version tag is pushed (.github/workflows/release.yml).
set -e
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$1/disk"
cd "$1"
CPUS="arm64 x86_64" sh "$here/build.sh" .
ditto -c -k --keepParent Drashta.app Drashta.zip

mv Drashta.app disk/
ln -s /Applications disk/Applications
cat > "disk/If macOS will not open it.txt" <<'EOF'
1. Drag Drashta into Applications and open it once. macOS says it cannot check the app. Press Done.
2. Open System Settings, Privacy & Security, and scroll down.
3. Press "Open Anyway" beside Drashta.

macOS asks this only the first time. Apple checks apps only for makers in its paid
developer programme, and Drashta is not in it yet. The source is open instead:
https://github.com/Ashishdeshmukh007/drashta
EOF
# The disk tool is sometimes busy for a moment on GitHub's computers.
for wait in 5 15 0; do
  hdiutil create -quiet -ov -volname Drashta -srcfolder disk -format ULMO Drashta.dmg && break
  sleep "$wait"
done
test -s Drashta.dmg
shasum -a 256 Drashta.dmg Drashta.zip | tee SHA256SUMS
