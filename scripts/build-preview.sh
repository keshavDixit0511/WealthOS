#!/usr/bin/env bash
# Run from the repository root. Signing material and APKs stay outside Git.
set -euo pipefail
: "${ANDROID_HOME:?Set ANDROID_HOME}" "${WEALTH_KEY_DIR:?Set WEALTH_KEY_DIR}" "${WEALTH_PREVIOUS_APK:?Set WEALTH_PREVIOUS_APK}"
tools="$ANDROID_HOME/build-tools/37.0.0"
version=${WEALTH_VERSION:-$(node -p "require('./app.json').expo.version")}
code=${WEALTH_CODE:-$(node -p "require('./app.json').expo.android.versionCode")}
output="${WEALTH_OUTPUT_DIR:-..}/WealthOS-v$version-android.apk"
test -r "$WEALTH_KEY_DIR/preview.p12"
test -r "$WEALTH_KEY_DIR/preview.pass"
export NODE_ENV=production
if [[ ! -f android/app/build.gradle ]]; then npx --no-install expo prebuild --platform android --no-install; fi
node scripts/android-preview.mjs
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64 --max-workers "${WEALTH_WORKERS:-4}" ${WEALTH_OFFLINE:+--offline} '-Dorg.gradle.jvmargs=-Xmx4500m -XX:MaxMetaspaceSize=1280m' --console=plain)
apk=android/app/build/outputs/apk/release/app-release.apk
"$tools/apksigner" sign --ks "$WEALTH_KEY_DIR/preview.p12" --ks-pass "file:$WEALTH_KEY_DIR/preview.pass" --ks-key-alias wealthospreview --v4-signing-enabled false --out "$output.pending" "$apk"
certificate() {
 "$tools/apksigner" verify --print-certs "$1" | awk '/certificate SHA-256 digest:/ {print $NF}'
}
package_line() {
 "$tools/aapt" dump badging "$1" | sed -n '1p'
}
old=$(package_line "$WEALTH_PREVIOUS_APK")
new=$(package_line "$output.pending")
cert=$(certificate "$WEALTH_PREVIOUS_APK")
[[ -n "$cert" && "$cert" == "$(certificate "$output.pending")" ]]
[[ "$old" == "package: name='app.wealthos.tracker.preview' "* ]]
[[ "$new" == "package: name='app.wealthos.tracker.preview' versionCode='$code' versionName='$version' "* ]]
previous=$(echo "$old" | cut -d"'" -f4)
(( code > previous ))
"$tools/zipalign" -c -P 16 4 "$output.pending"
mv "$output.pending" "$output"
echo "Verified package, signature and version increase ($previous to $code)"
sha256sum "$output"
