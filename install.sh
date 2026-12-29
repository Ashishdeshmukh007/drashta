#!/bin/sh
# Installs the newest Drashta, or puts a newer one over the old one. Your data is not touched.
#   curl -fsSL https://raw.githubusercontent.com/Ashishdeshmukh007/drashta/main/install.sh | sh
# Into a folder of your own:
#   curl -fsSL https://raw.githubusercontent.com/Ashishdeshmukh007/drashta/main/install.sh | sh -s -- ~/Applications
# It downloads two files from the newest GitHub release, compares the checksum, and copies the app. Nothing else.
set -eu

stop() { echo "Drashta was not installed: $1" >&2; exit 1; }

# All of it is one function, so a download that breaks off half way does nothing.
install() {
  from="${DRASHTA_FROM:-https://github.com/Ashishdeshmukh007/drashta/releases/latest/download}"
  to="${1:-/Applications}"

  [ "$(uname)" = Darwin ] || stop "this is not a Mac. The live demo runs in every browser: https://ashishdeshmukh007.github.io/drashta/demo/"
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || stop "it needs macOS 14 or newer, and this is $(sw_vers -productVersion)."
  mkdir -p "$to"
  [ -w "$to" ] || stop "you may not write to $to. Add a folder of your own at the end: ... | sh -s -- ~/Applications"
  if pgrep -xq Drashta; then stop "it is open. Quit it and run this again."; fi

  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  echo "Downloading Drashta ..."
  curl -fsSL "$from/Drashta.zip" -o "$work/Drashta.zip" || stop "the download did not work."
  curl -fsSL "$from/SHA256SUMS" -o "$work/SHA256SUMS" || stop "the download did not work."
  (cd "$work" && grep ' Drashta.zip$' SHA256SUMS | shasum -a 256 -c - >/dev/null 2>&1) || stop "the checksum is not right, so the file was thrown away."

  ditto -x -k "$work/Drashta.zip" "$work/new"
  if [ -e "$to/Drashta.app" ]; then mv "$to/Drashta.app" "$work/old.app"; fi
  if ! mv "$work/new/Drashta.app" "$to/Drashta.app"; then
    if [ -e "$work/old.app" ]; then mv "$work/old.app" "$to/Drashta.app"; fi
    stop "it could not be copied to $to."
  fi
  echo "Ready: $to/Drashta.app, version $(plutil -extract CFBundleShortVersionString raw "$to/Drashta.app/Contents/Info.plist")"
  echo "Open it from Applications, or with: open '$to/Drashta.app'"
}

install "$@"
