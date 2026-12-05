#!/usr/bin/env bash
# Package the extension into dist/ for Chrome (Chromium, Edge, Opera, Brave) and Firefox.
# Both use the same Manifest V3 source; each target gets a manifest without the keys the other browser
# ignores (Chrome: background.service_worker, Firefox: background.scripts + browser_specific_settings).
# Usage: ./build.sh            -> dist/kc-image-downloader-<version>-{chrome,firefox}.zip
#                                 dist/<target>/ is the unpacked build (lint / sign dist/firefox)
set -euo pipefail

root="$(cd "$(dirname "$0")" && pwd)"
src="$root/extension"
dist="$root/dist"

command -v zip >/dev/null || { echo "build.sh: 'zip' is required" >&2; exit 1; }
command -v node >/dev/null || { echo "build.sh: 'node' is required" >&2; exit 1; }

version="$(sed -n 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$src/manifest.json" | head -n1)"
[ -n "$version" ] || { echo "build.sh: no version in manifest.json" >&2; exit 1; }

# every script the manifest and background.js reference must exist
missing=0
for f in $(grep -oE '"(lib|env|widget)/[^"*]+\.js"' "$src/manifest.json" "$src/background.js" | cut -d'"' -f2 | sort -u); do
    [ -f "$src/$f" ] || { echo "build.sh: missing $f" >&2; missing=1; }
done
[ "$missing" -eq 0 ] || exit 1

find "$src" -name '*.js' -print0 | xargs -0 -n1 node --check

mkdir -p "$dist"
for target in chrome firefox; do
    stage="$dist/$target"
    out="$dist/kc-image-downloader-$version-$target.zip"
    rm -rf "$stage" "$out"
    mkdir -p "$stage"
    cp -a "$src/." "$stage/"
    find "$stage" \( -name 'README.md' -o -name '.*' \) -prune -exec rm -rf {} +
    node -e '
        const fs = require("fs"), [file, target] = process.argv.slice(1);
        const m = JSON.parse(fs.readFileSync(file, "utf8"));
        if (target == "firefox") {
            delete m.background.service_worker;
            delete m.minimum_chrome_version;
        } else {
            delete m.background.scripts;
            delete m.browser_specific_settings;
        }
        fs.writeFileSync(file, JSON.stringify(m, null, 4) + "\n");
    ' "$stage/manifest.json" "$target"
    (cd "$stage" && zip -qr -X "$out" .)
    echo "$out"
done
