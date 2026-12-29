#!/usr/bin/env bash
# Real Git pushes to a disposable bare repository with a simulated Android build.
set -eu
root=$PWD
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
git init -q --bare "$temp/remote"
git init -q -b main "$temp/app"
cd "$temp/app"
git config user.email tests@example.org
git config user.name Test
git remote add origin "$temp/remote"
git switch -q --orphan android-downloads
echo retained > previous
git add previous
git commit -qm previous
git push -q origin android-downloads
git switch -q --orphan main
mkdir -p src scripts
cp "$root/scripts/push-android.mjs" scripts/
cp "$root/src/updates.ts" src/
ln -s "$root/node_modules" node_modules
echo node_modules >.gitignore
echo '{"expo":{"version":"1.0.0","android":{"versionCode":1}}}' >app.json
cat >scripts/build-preview.sh <<'BUILD'
echo "version $WEALTH_VERSION code $WEALTH_CODE" > "../WealthOS-v$WEALTH_VERSION-android.apk"
BUILD
git add .
git commit -qm initial
cp "$root/scripts/reference-transaction" .git/hooks/
echo "export WEALTH_ORIGIN=$temp/remote WEALTH_KEY_DIR=test WEALTH_PREVIOUS_APK=test ANDROID_HOME=test" >.git/wealthos-release.env
git push --dry-run origin main
test ! -f .git/wealthos-release.log
git push -u origin main
git show origin/android-downloads:WealthOS-v1.0.0-android.apk | grep 'code 1'
git commit -qm second --allow-empty
git push
git show origin/android-downloads:WealthOS-v1.0.1-android.apk | grep 'code 2'
git show origin/android-downloads:latest.json | grep "$(git rev-parse HEAD)"
git show origin/android-downloads:previous | grep retained
tip=$(git rev-parse origin/android-downloads)
git push origin HEAD:topic
git fetch origin main
git push
test "$tip" = "$(git rev-parse origin/android-downloads)"
test -z "$(git status --porcelain)"
echo 'Automatic publishing passed'
