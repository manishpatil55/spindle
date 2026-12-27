#!/bin/sh
# Builds Spindle.app and reader.dylib with Apple's Command Line Tools: build.sh <folder>
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
mkdir -p -- "${1:?Usage: build.sh <folder>}"
out=$(CDPATH= cd -- "$1" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/spindle.XXXXXX")
trap 'rm -rf "$work"' EXIT
cd "$work" # the compilers may leave files where they run

app="$work/Spindle.app/Contents"
mkdir -p "$app/MacOS"
cp "$here/Info.plist" "$app/"

# Listening to the computer needs a macOS 14.2 SDK. Without it, everything else still builds.
sdk=$(xcrun --sdk macosx --show-sdk-version)
major=${sdk%%.*} minor=${sdk#*.}
if [ "$sdk" = "$major" ]; then minor=0; fi
tap=
if [ "$major" -gt 14 ] || { [ "$major" -eq 14 ] && [ "${minor%%.*}" -ge 2 ]; }; then tap='-D TAP'; fi

xcrun swiftc -O -wmo -swift-version 5 -parse-as-library -module-name Spindle $tap ${CHECK:+-D CHECK "$here/test/check.swift"} \
	-target "$(uname -m)-apple-macosx13.0" -module-cache-path "$work/cache" \
	-o "$app/MacOS/Spindle" "$here/Desk.swift" "$here/Ears.swift"
codesign --force --sign - "$work/Spindle.app"

xcrun clang -O2 -fobjc-arc -Wall -dynamiclib -mmacosx-version-min=13.0 -arch arm64 -arch arm64e -arch x86_64 \
	-framework Foundation -framework ImageIO -framework CoreGraphics \
	-o "$work/reader.dylib" "$here/reader.m"
codesign --force --sign - "$work/reader.dylib"

rm -rf "$out/Spindle.app"
mv "$work/Spindle.app" "$out/"
mv -f "$work/reader.dylib" "$out/"
