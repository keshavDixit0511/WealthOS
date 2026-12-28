import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { sample, fixture } from './db-fixture.mjs';
import { immutable, prefsDefault, validateUpdate, validateState, todayKey } from '../src/domain.ts';
import { history, protect, restoreItem } from '../src/recovery.ts';
import { upgrade, commit, safety, readRows } from '../src/sql.ts';
import { decode, changes } from '../src/rows.ts';
import { search } from '../src/search.ts';
import { widgetText } from '../src/widget-data.ts';
import { seal, unseal, unpack, archiveLimit, payloadLimit } from '../src/vault.ts';
import { verifiedBackup } from '../src/safety.ts';

test('Indexed substring search preserves order, privacy, edits and pagination', () => {
  const s = immutable(sample(105));
  assert.equal(search(s, '  OFFee ').length, 105);
  assert.equal(search(s, 'fee 104')[0].row.id, 'tx104');
  assert.equal(search(s, 'fee 104!').length, 0);
  assert.equal(search({ ...s, prefs: { ...prefsDefault, privacy: true } }, 'Coffee').length, 0);
  assert.equal(search({ ...s, transactions: s.transactions.slice(1) }, 'Coffee 0').length, 0);
  assert.equal(search(s, 'Coffee 0').length, 1);
});

test('SQLite captures deletes and first daily state atomically, recovers one item and erases history', async () => {
  const { sql, atomic, db } = fixture(sample(3));
  await atomic(upgrade);
  const s = immutable(decode(await readRows(sql)));
  const after = validateUpdate(s, { ...s, transactions: s.transactions.slice(1) });
  const patch = changes(s, after);
  await assert.rejects(atomic(async tx => { await commit(tx, 0, s, patch, 'save'); throw Error('rollback'); }));
  const store = safety(sql);
  assert.deepEqual(await history(store), { days: [], deleted: [] });
  await atomic(tx => commit(tx, 0, s, patch, 'save'));
  const { days, deleted } = await history(store);
  assert.equal(deleted.length, 1);
  assert.deepEqual(days, [todayKey(s.profile.zone)]);
  const edited = validateUpdate(after, { ...after, profile: { ...after.profile, name: 'Keep me' } });
  await atomic(tx => commit(tx, 1, after, changes(after, edited), 'save'));
  assert.deepEqual(JSON.parse(await store.get(days[0])), s);
  const recovered = validateUpdate(edited, restoreItem(edited, deleted[0]));
  assert.throws(() => restoreItem(recovered, deleted[0]), /already/);
  await atomic(tx => commit(tx, 2, edited, changes(edited, recovered), 'recover'));
  const final = decode(await readRows(sql));
  assert.deepEqual(final.transactions, s.transactions);
  assert.equal(final.profile.name, 'Keep me');
  assert.equal((await history(store)).deleted.length, 0);
  await atomic(tx => commit(tx, 3, recovered, changes(recovered, after), 'erase'));
  assert.deepEqual(await history(store), { days: [], deleted: [] });
  db.close();
});

test('Local history prunes older days and caps the bin at 100 items', async () => {
  const s = sample(115), oldDays = Array.from({ length: 7 }, (_, i) => '2020-01-0' + (i + 1));
  const map = new Map([['days', JSON.stringify(oldDays)], ...oldDays.map(d => [d, '{}'])]);
  const store = { get: async k => map.get(k), set: async (k,v) => v === undefined ? map.delete(k) : map.set(k,v) };
  await protect(store, s, changes(s, { ...s, transactions: [] }), 'save');
  const { days, deleted } = await history(store);
  assert.equal(days.length, 7);
  assert.equal(deleted.length, 100);
  assert.equal(map.has(oldDays.at(-1)), false);
});

test('IndexedDB recovery survives reload and restores a habit with its history', async () => {
  globalThis.localStorage = { getItem: () => null, removeItem: () => {} };
  const web = await import('../src/persistence.web.ts');
  await web.load();
  const s = sample(0), habit = s.habits[0], day = '2027-01-06';
  s.habitLogs = [{ id: habit.id + ':' + day, habit: habit.id, day, status:'Complete', reason:'ok' }];
  await web.persist(s);
  await web.persist({ ...s, habits: s.habits.slice(1), habitLogs: [] });
  const after = await web.load(), { days, deleted } = await web.localHistory();
  assert.deepEqual(JSON.parse(await web.dailySnapshot(days[0])), s);
  await web.persist(validateState(restoreItem(after, deleted[0])), 'recover');
  assert.deepEqual(await web.load(), validateState(s));
  await web.persist(sample(0), 'erase');
  assert.deepEqual(await web.localHistory(), { days: [], deleted: [] });
});

test('Widget contains programme-local counts only and blanks on lock, privacy or disable', () => {
  const s = sample(0);
  s.prefs = { ...prefsDefault, widget: true, privacy: false };
  s.profile.zone = 'Asia/Kolkata';
  const now = new Date('2027-01-05T21:00:00Z');
  s.sessions = [{ programme: s.active, day: '2027-01-06', minutes: 12 }];
  assert.match(widgetText(s, now), /^Asia\/Kolkata\n2027-01-06\n\d+ open tasks .*12 min focus .*\d+ reviews due$/);
  assert.equal(widgetText({ ...s, profile: { ...s.profile, lock: true } }), '');
  assert.equal(widgetText({ ...s, prefs: { ...s.prefs, privacy: true } }), '');
  assert.equal(widgetText({ ...s, prefs: { ...s.prefs, widget: false } }), '');
});

test('Encrypted archive above 20 MB reopens while plain exports remain bounded', async () => {
  const s = sample(0), password = 'test passphrase';
  s.records = Array.from({ length: 2001 }, (_, i) => ({ ...s.records[0], id: 'entry'+i, fields:{ Notes:'a'.repeat(10000) } }));
  assert.throws(() => verifiedBackup(s), /20 MB/);
  const data = verifiedBackup(s, payloadLimit);
  const raw = await seal('{"data":'+data+',"files":{}}', password, crypto.getRandomValues(new Uint8Array(28)));
  assert.ok(raw.length > 20_000_000 && raw.length < archiveLimit);
  assert.equal(unpack(await unseal(raw,password),s).incoming.records.length, 2001);
});

test('Opening a v1.9 database preserves its revision, tasks and logs through a delete and restore', async () => {
  const s = sample(5), task = s.tasks[0];
  s.taskLogs[task.id + ':' + task.day] = 'Completed';
  const { sql, atomic, db } = fixture(s);
  await atomic(upgrade);
  db.exec('DROP TABLE safety; UPDATE revision SET value=19; PRAGMA user_version=4;');
  await atomic(upgrade);
  const loaded = immutable(decode(await readRows(sql)));
  assert.deepEqual(loaded, validateState(s));
  const after = validateUpdate(loaded, { ...loaded, tasks: loaded.tasks.slice(1), taskLogs: {} });
  await atomic(tx => commit(tx, 19, loaded, changes(loaded, after), 'save'));
  const { deleted } = await history(safety(sql));
  assert.deepEqual(validateUpdate(after, restoreItem(after, deleted[0])), loaded);
  db.close();
});
