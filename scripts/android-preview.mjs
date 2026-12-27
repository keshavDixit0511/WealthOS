// Apply only to Expo-generated Android files. Keep v1.2 and preview installs independent.
import { readFileSync, writeFileSync } from 'node:fs';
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
