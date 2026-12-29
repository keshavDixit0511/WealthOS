import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUpdate, downloads, releaseSchema } from '../src/updates.ts';

const release = { version: '2.4.0', versionCode: 17, bytes: 57275000, sha256: 'a'.repeat(64) };

test('updates use Android build order and only the public WealthOS feed', async (t) => {
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, downloads + '/latest.json');
    assert.deepEqual(options, { signal, credentials: 'omit' });
    return Response.json({ ...release, url: 'https://example.org/untrusted.apk' });
  });
  assert.deepEqual(await checkUpdate(16, signal), release);
  assert.equal(await checkUpdate(17, signal), null);
  assert.equal(await checkUpdate(18, signal), null);
});

test('reject malformed versions, missing hashes and oversized updates', () => {
  for (const invalid of [
    { version: '../2.4.0' },
    { versionCode: 0 },
    { versionCode: 1.1 },
    { bytes: 0 },
    { bytes: 104857601 },
    { sha256: undefined },
    { sha256: '0'.repeat(63) },
  ]) {
    assert.equal(releaseSchema.safeParse({ ...release, ...invalid }).success, false);
  }
});

test('an unavailable or invalid update feed never reports up to date', async (t) => {
  const signal = new AbortController().signal;
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  await assert.rejects(checkUpdate(16, signal));
  mock.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(checkUpdate(16, signal));
});
