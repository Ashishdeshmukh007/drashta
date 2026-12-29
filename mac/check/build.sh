#!/bin/sh
# The test copy of Drashta, in the Mac's temporary folder and with a data folder of its own. Your app and your data are not touched.
# The Swift part is compiled again only when it changed.
cd "$(dirname "$0")/../.." || exit 1
out="${TMPDIR:-/tmp/}"; out="${out%/}/drashta-check"; app="$out/Check.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources/web"
if [ ! -f "$app/MacOS/Drashta" ] || [ mac/Drashta.swift -nt "$app/MacOS/Drashta" ]; then swiftc -D CHECK mac/Drashta.swift -o "$app/MacOS/Drashta" || exit 1; fi
if [ ! -f "$out/pages" ]; then swiftc mac/check/pages.swift -o "$out/pages" || exit 1; fi
rm -rf "$app/Resources/web"; mkdir -p "$app/Resources/web"
(cd src && cp index.html styles.css $(grep -o 'src="[a-z]*\.js"' index.html | cut -d'"' -f2) "$app/Resources/web/" && cp -R vendor "$app/Resources/web/")
# "web" is what everybody gets. "demo" is the same with the made-up family in it, for the checks and pictures that need full screens.
rm -rf "$app/Resources/demo"; cp -R "$app/Resources/web" "$app/Resources/demo"; cp samples/family.js "$app/Resources/demo/"
sed 's#<script src="read.js">#<script src="family.js"></script>&#' src/index.html > "$app/Resources/demo/index.html"
sed 's/local.drashta.app/local.drashta.check/' mac/Info.plist > "$app/Info.plist"
codesign --force --sign - "$out/Check.app" 2>/dev/null
echo "test copy ready"
