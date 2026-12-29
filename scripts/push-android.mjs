// Keep signing local. Publish the signed APK and feed together. Never rewrite a pushed source commit.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
process.env.WEALTH_PUBLISHING = '1';
const source = git('rev-parse', 'HEAD');
const pushed = process.argv[2];
run('git', 'fetch', 'origin', 'main', 'android-downloads');
if (pushed && (source !== pushed || git('rev-parse', 'origin/main') !== source))
  throw Error('Only the current main commit can be released.');
run('git', 'merge-base', '--is-ancestor', 'origin/main', 'HEAD');
const parent = git('rev-parse', 'origin/android-downloads');
const { expo } = read('app.json');
let {
  version,
  android: { versionCode },
} = expo;
if (git('ls-tree', '--name-only', parent, 'latest.json')) {
  const last = JSON.parse(git('show', parent + ':latest.json'));
  const previous = releaseSchema.parse(last);
  if (last.source === source) {
    console.log('Already published ' + previous.version);
    process.exit(0);
  }
  const parts = previous.version.split('.').map(Number);
  const delta = version
    .split('.')
    .map((n, i) => Number(n) - parts[i])
    .find((n) => n !== 0);
  if (!delta || delta < 0) version = previous.version.replace(/\d+$/, (n) => String(Number(n) + 1));
  versionCode = Math.max(versionCode, previous.versionCode + 1);
}
process.env.WEALTH_VERSION = version;
process.env.WEALTH_CODE = String(versionCode);
const name = 'WealthOS-v' + version + '-android.apk';
if (git('ls-tree', '--name-only', parent, name)) throw Error('Choose a new version for this APK.');
run('bash', 'scripts/build-preview.sh');
clean();
if (source !== git('rev-parse', 'HEAD')) throw Error('Source changed during build.');
const apk = readFileSync(join(process.env.WEALTH_OUTPUT_DIR || '..', name));
const sha256 = createHash('sha256').update(apk).digest('hex');
const manifest = { ...releaseSchema.parse({ version, versionCode, bytes: apk.length, sha256 }), source };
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
  if (pushed && git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0] !== source)
    throw Error('A newer push superseded this build.');
  run(
    'git',
    'push',
    '--atomic',
    'origin',
    ...(pushed ? [] : [source + ':refs/heads/main']),
    commit + ':refs/heads/android-downloads'
  );
  console.log(downloads.replace('android-downloads', commit) + '/' + name);
} finally {
  rmSync(temp, { recursive: true });
}
