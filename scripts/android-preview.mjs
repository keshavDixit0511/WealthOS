// Apply only to Expo-generated Android files. Keep v1.2 and preview installs independent.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { expo } = JSON.parse(readFileSync('app.json', 'utf8'));
if (process.env.WEALTH_VERSION) expo.version = process.env.WEALTH_VERSION;
if (process.env.WEALTH_CODE) expo.android.versionCode = Number(process.env.WEALTH_CODE);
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
  "        release {\n            applicationIdSuffix '.preview'"
);
update('src/main/AndroidManifest.xml', /android:scheme="wealthos(?:preview)?"/, 'android:scheme="wealthospreview"');
update(
  'src/main/res/values/strings.xml',
  /<string name="app_name">[^<]+</,
  '<string name="app_name">WEALTH OS ' + expo.version.split('.').slice(0, 2).join('.') + '<'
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
 </receiver></application>`
  );
}
if (!readFileSync(root + app + 'MainActivity.kt', 'utf8').includes('TodayWidget.refresh')) {
  update(
    'src/main/' + app + 'MainActivity.kt',
    /override fun onCreate/,
    'override fun onPause() { super.onPause(); TodayWidget.refresh(this) }\n  override fun onCreate'
  );
}
copyFileSync('scripts/widget/WealthDevice.kt', root + app + 'WealthDevice.kt');
copyFileSync('scripts/widget/wealth_bell.xml', root + 'res/drawable/wealth_bell.xml');
if (!readFileSync(root + app + 'MainApplication.kt', 'utf8').includes('add(WealthPackage())'))
  update('src/main/' + app + 'MainApplication.kt', /PackageList\(this\).packages.apply \{/, '$&\n          add(WealthPackage())');
if (!readFileSync(root + 'AndroidManifest.xml', 'utf8').includes('WealthAlarm')) {
  update(
    'src/main/AndroidManifest.xml',
    /<queries>/,
    `<uses-permission android:name="android.permission.RECORD_AUDIO"/>
  <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>
  <queries><intent><action android:name="android.speech.RecognitionService"/></intent>`
  );
  update(
    'src/main/AndroidManifest.xml',
    /<\/application>/,
    `<activity android:name="app.wealthos.tracker.WealthTap" android:exported="false" android:excludeFromRecents="true" android:taskAffinity="" android:theme="@android:style/Theme.Translucent.NoTitleBar"/>
  <receiver android:name="app.wealthos.tracker.WealthAlarm" android:exported="false">
    <intent-filter>
      <action android:name="android.intent.action.BOOT_COMPLETED"/>
      <action android:name="android.intent.action.MY_PACKAGE_REPLACED"/>
      <action android:name="android.intent.action.TIME_SET"/>
      <action android:name="android.intent.action.TIMEZONE_CHANGED"/>
      <action android:name="android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED"/>
    </intent-filter>
  </receiver></application>`
  );
}

copyFileSync('scripts/WealthUpdater.kt', root + app + 'WealthUpdater.kt');
writeFileSync(root + 'res/xml/update_paths.xml', '<paths><cache-path name="updates" path="updates/" /></paths>');
if (!readFileSync(root + 'AndroidManifest.xml', 'utf8').includes('WealthUpdateProvider')) {
  update('src/main/AndroidManifest.xml', /<queries>/,
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>\n  <queries>');
  update('src/main/AndroidManifest.xml', /<\/application>/,
    `<provider android:name="app.wealthos.tracker.WealthUpdateProvider" android:authorities="\${applicationId}.updates"
      android:exported="false" android:grantUriPermissions="true">
      <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/update_paths"/>
    </provider></application>`);
}
