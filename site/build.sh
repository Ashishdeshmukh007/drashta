#!/bin/sh
# Puts the website together in _site/ (or in the folder you name): the front page, and demo/ with the app itself and the invented family.
# See it: sh site/build.sh && python3 -m http.server -d _site 8000
set -e
cd "$(dirname "$0")/.."
to="${1:-_site}"
mkdir -p "$to/demo/vendor"
cp site/*.html site/*.css site/*.js site/*.txt site/*.xml site/*.woff2 docs/art/* docs/example-report.pdf "$to/"
cp src/*.js src/*.css site/demo/demo.js samples/family.js "$to/demo/"
cp src/vendor/*.js src/vendor/LICENSE* "$to/demo/vendor/"
sed -e 's#<title>.*</title>#<title>Live demo of Drashta, the offline money app for Mac</title><meta name="description" content="Try Drashta in the browser with an invented family: spending, budget, loans, investments, net worth and a printed report. Nothing is uploaded."><link rel="canonical" href="https://ashishdeshmukh007.github.io/drashta/demo/">#' \
    -e 's#<script src="read.js">#<script src="family.js"></script>&#' \
    -e 's#</body>#<script src="demo.js"></script></body>#' src/index.html > "$to/demo/index.html"
echo "Ready: $to"
