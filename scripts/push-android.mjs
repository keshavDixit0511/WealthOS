// Keep signing local. Publish the source, APK and update metadata in a single Git push.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { downloads, releaseSchema } from '../src/updates.ts';

const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const clean = () => {
  if (git('branch', '--show-current') !== 'main' || git('status', '--porcelain', '--', '.', ':(exclude).agents'))
    throw Error('Commit your source changes on main first.');
};
clean();
if (!process.env.WEALTH_KEY_DIR || !process.env.WEALTH_PREVIOUS_APK || !process.env.ANDROID_HOME)
  throw Error('Set WEALTH_KEY_DIR, WEALTH_PREVIOUS_APK and ANDROID_HOME before publishing.');
run('git', 'fetch', 'origin', 'main', 'android-downloads');
run('git', 'merge-base', '--is-ancestor', 'origin/main', 'HEAD');
const parent = git('rev-parse', 'origin/android-downloads');
const config = read('app.json');
const { expo } = config;
if (git('ls-tree', '--name-only', parent, 'latest.json')) {
  const previous = releaseSchema.parse(JSON.parse(git('show', parent + ':latest.json')));
  if (expo.version === previous.version && expo.android.versionCode === previous.versionCode) {
    expo.version = expo.version.replace(/\d+$/, (n) => String(Number(n) + 1));
    expo.android.versionCode++;
    writeFileSync('app.json', JSON.stringify(config, null, 2) + '\n');
    run('npm', 'version', expo.version, '--no-git-tag-version', '--ignore-scripts');
    run(
      'git',
      'commit',
      '-m',
      'Prepare Android ' + expo.version,
      '--',
      'app.json',
      'package.json',
      'package-lock.json'
    );
  }
  if (expo.android.versionCode <= previous.versionCode) throw Error('Increase the Android version code.');
}
const source = git('rev-parse', 'HEAD');
const {
  version,
  android: { versionCode },
} = expo;
const name = 'WealthOS-v' + version + '-android.apk';
if (git('ls-tree', '--name-only', parent, name)) throw Error('Choose a new version for this APK.');
run('bash', 'scripts/build-preview.sh');
clean();
if (source !== git('rev-parse', 'HEAD')) throw Error('Source changed during build.');
const apk = readFileSync(join(process.env.WEALTH_OUTPUT_DIR || '..', name));
const sha256 = createHash('sha256').update(apk).digest('hex');
const manifest = releaseSchema.parse({ version, versionCode, bytes: apk.length, sha256 });
const readme = `# WealthOS for Android

[Download WealthOS ${version}](${downloads}/${name})

Back up your records first. Keep your current preview installed and tap **Update**.
For future versions open **More → Check for updates**.

[Source](https://github.com/keshavDixit0511/WealthOS/commit/${source})

SHA-256 \`${sha256}\`
`;
const temp = mkdtempSync(join(tmpdir(), 'wealthos-'));
process.env.GIT_INDEX_FILE = join(temp, 'index');
try {
  git('read-tree', parent);
  for (const [file, input] of [
    [name, apk],
    ['latest.json', JSON.stringify(manifest) + '\n'],
    ['README.md', readme],
  ]) {
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { input, encoding: 'utf8' }).trim();
    git('update-index', '--add', '--cacheinfo', '100644', blob, file);
  }
  const commit = git(
    'commit-tree',
    git('write-tree'),
    '-p',
    parent,
    '-m',
    'Publish signed WealthOS ' + version + ' from ' + source
  );
  run('git', 'push', '--atomic', 'origin', source + ':refs/heads/main', commit + ':refs/heads/android-downloads');
  console.log(downloads.replace('android-downloads', commit) + '/' + name);
} finally {
  rmSync(temp, { recursive: true });
}
