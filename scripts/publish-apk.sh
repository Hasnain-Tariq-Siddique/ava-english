#!/usr/bin/env bash
# The code repo is private. This copies ONLY the finished, checked APK to the public repo that the app updates from.
# Run it after the "Build Android APK" run on main is green:  bash scripts/publish-apk.sh
set -euo pipefail
FROM=Hasnain-Tariq-Siddique/ava-english
TO=Hasnain-Tariq-Siddique/ava-english-app
CERT=072e9b2bc102dd7567d6ff47b491138f718d609c6071afcf158463d648fff590   # public fingerprint of Ava's certificate
here=$(cd "$(dirname "$0")" && pwd)
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT; cd "$d"
name=$(gh release view apk-latest -R $FROM --json name -q .name)
build=$(echo "$name" | grep -oE 'build [0-9]+' | grep -oE '[0-9]+')
gh release download apk-latest -R $FROM -p 'Ava-English.apk*' -D .
sha256sum -c Ava-English.apk.sha256
got=$(python -I "$here/apk-cert.py" Ava-English.apk)
[ "$got" = "$CERT" ] || { echo "Wrong signing certificate: $got"; exit 1; }
old=$(gh release view apk-latest -R $TO --json name -q .name 2>/dev/null | grep -oE 'build [0-9]+' | grep -oE '[0-9]+' || echo 0)
[ "$build" -gt "$old" ] || { echo "Build $old is already public"; exit 0; }
sum=$(cut -d' ' -f1 Ava-English.apk.sha256)
[ "$old" = 0 ] || gh release delete apk-latest -R $TO --yes --cleanup-tag
gh release create apk-latest Ava-English.apk Ava-English.apk.sha256 -R $TO --latest --title "Ava English, latest Android app (build $build)" \
  --notes "Open Ava-English.apk on your Android phone to install or update. Your progress stays. SHA-256: $sum"
echo "Public: build $build"
