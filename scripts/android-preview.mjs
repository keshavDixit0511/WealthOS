// Apply only to Expo-generated Android files. Keep v1.2 and preview installs independent.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { expo } = JSON.parse(readFileSync('app.json', 'utf8'));
const dir = 'android/app/';
function update(path, pattern, replacement) {
  const current = readFileSync(dir + path, 'utf8');
  if (!pattern.test(current)) throw Error('Check generated Android file ' + path);
  writeFileSync(dir + path, current.replace(pattern, replacement));
}
update('build.gradle', /versionCode \d+/, 'versionCode ' + expo.android.versionCode);
update('build.gradle', /versionName "[^"]+"/, 'versionName "' + expo.version + '"');
update(
  'build.gradle',
  /        release \{(?:\n +applicationIdSuffix '.preview')?/,
  "        release {\n            applicationIdSuffix '.preview'",
);
update('src/main/AndroidManifest.xml', /android:scheme="wealthos(?:preview)?"/, 'android:scheme="wealthospreview"');
update(
  'src/main/res/values/strings.xml',
  /<string name="app_name">[^<]+</,
  '<string name="app_name">WEALTH OS ' + expo.version.split('.').slice(0, 2).join('.') + '<',
);
const root = dir + 'src/main/';
const app = 'java/app/wealthos/tracker/';
for (const [path, file] of [
  [app, 'TodayWidget.java'],
  ['res/layout/', 'wealth_today.xml'],
  ['res/xml/', 'widget_info.xml'],
]) {
  mkdirSync(root + path, { recursive: true });
  copyFileSync('scripts/widget/' + file, root + path + file);
}
if (!readFileSync(root + 'AndroidManifest.xml', 'utf8').includes('TodayWidget')) {
  update(
    'src/main/AndroidManifest.xml',
    /<\/application>/,
    `<receiver android:name="app.wealthos.tracker.TodayWidget" android:exported="false">
 <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
 <meta-data android:name="android.appwidget.provider" android:resource="@xml/widget_info" />
 </receiver></application>`,
  );
}
if (!readFileSync(root + app + 'MainActivity.kt', 'utf8').includes('TodayWidget.refresh')) {
  update(
    'src/main/' + app + 'MainActivity.kt',
    /override fun onCreate/,
    'override fun onPause() { super.onPause(); TodayWidget.refresh(this) }\n  override fun onCreate',
  );
}
