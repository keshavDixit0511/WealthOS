import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUpdate, downloads, releaseSchema, watchUpdates } from '../src/updates.ts';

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

test('automatic checks are quiet offline, throttled after success and paused in the background', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] });
  const results = [];
  const response = t.mock.method(globalThis, 'fetch', async () => Response.json(release));
  response.mock.mockImplementationOnce(async () => {
    throw Error('offline');
  });
  const watch = watchUpdates(16, (value) => results.push(value));
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  try {
    watch.active(true);
    await flush();
    assert.deepEqual(results, []);
    watch.active(false);
    watch.active(true);
    await flush();
    assert.deepEqual(results, [release]);
    watch.active(true);
    assert.equal(response.mock.callCount(), 2);
    t.mock.timers.tick(900000);
    await flush();
    assert.equal(response.mock.callCount(), 3);
    watch.active(false);
    t.mock.timers.tick(900000);
    assert.equal(response.mock.callCount(), 3);
  } finally {
    watch.active(false);
  }
});

test('closing the app during a check cancels it and ignores late responses', async (t) => {
  let finish;
  const fetcher = t.mock.method(
    globalThis,
    'fetch',
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const results = [];
  const watch = watchUpdates(16, (value) => results.push(value));
  watch.active(true);
  watch.active(false);
  assert.equal(fetcher.mock.calls[0].arguments[1].signal.aborted, true);
  finish(Response.json(release));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(results, []);
});
