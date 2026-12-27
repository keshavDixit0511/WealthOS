import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixture, sample } from './db-fixture.mjs';
import { changes, decode } from '../src/rows.ts';
import { upgrade, rawWorkspace, readRows, commit, revision, sqlVersion } from '../src/sql.ts';
import { balances, criteria, immutable, validateState, validateUpdate } from '../src/domain.ts';

test('v1 upgrade verifies order, amounts, duplicate audit IDs, attachments and prior recovery', async () => {
  const state = sample(520);
  const score = {
    id: 'score',
    day: '2027-01-01',
    programme: state.active,
    note: '',
    savedAt: 'now',
    rule: state.rule,
    components: criteria.map((c) => ({ ...c, status: 'Complete', fraction: 1 })),
  };
  state.scores = [score];
  state.scoreAudit = [score, { ...score, note: 'revision' }];
  state.records[0].fields['Local photo'] = 'progress.jpg';
  state.taskLogs[state.tasks[0].id + ':2027-01-01'] = 'Completed';
  const { db, sql, atomic } = fixture(state);
  db.prepare('INSERT INTO recovery(saved,document) VALUES (?,?)').run('then', '{}');
  await atomic(upgrade);
  await atomic(upgrade);
  assert.equal(await sqlVersion(sql), 3);
  const loaded = immutable(decode(await readRows(sql)));
  assert.deepEqual(loaded, validateState(state));
  assert.deepEqual(balances(loaded), balances(state));
  assert.equal(db.prepare('SELECT count(*) AS n FROM attachments').get().n, 2);
  assert.equal(db.prepare('SELECT id FROM investments').get().id, 'fund');
  assert.equal(db.prepare('SELECT saved FROM recovery').get().saved, 'then');
  assert.throws(() => validateUpdate(loaded, { ...loaded, scoreAudit: [] }), /immutable/);
  const restored = validateState(sample(3));
  await atomic((tx) => commit(tx, 0, loaded, changes(loaded, restored), 'restore'));
  const recovery = db.prepare('SELECT * FROM recovery WHERE id=2').get();
  assert.deepEqual(JSON.parse(recovery.document), loaded);
  await atomic((tx) => commit(tx, 1, restored, changes(restored, loaded), 2));
  assert.deepEqual(decode(await readRows(sql)), loaded);
  await atomic((tx) => commit(tx, 2, loaded, changes(loaded, restored), 'erase'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM recovery').get().n, 0);
  db.close();
});

test('interrupted or corrupt migration keeps original row and version', async () => {
  const { db, sql, atomic } = fixture(sample(4));
  const raw = await rawWorkspace(sql);
  const read = sql.getAllAsync;
  sql.getAllAsync = async (query, ...args) => (query.includes('FROM transactions') ? [] : read(query, ...args));
  await assert.rejects(atomic(upgrade), /verification failed/);
  assert.equal(await rawWorkspace(sql), raw);
  assert.equal(await sqlVersion(sql), 1);
  sql.getAllAsync = read;
  await atomic(upgrade);
  assert.equal(await sqlVersion(sql), 3);
  db.exec('PRAGMA user_version=4');
  await assert.rejects(atomic(upgrade), /newer/);
  db.close();
});

test('small edits preserve references and order, reject invalid links and roll back stale or failed writes', async () => {
  const { db, sql, atomic } = fixture();
  await atomic(upgrade);
  let state = immutable(validateState(sample(600)));
  await atomic((tx) => commit(tx, 0, null, changes(null, state), 'save'));
  const update = async (next, count) => {
    const patches = changes(state, next);
    assert.equal(
      patches.reduce((n, p) => n + p.put.length + p.remove.length, 0),
      count,
    );
    const rev = await revision(sql);
    await atomic((tx) => commit(tx, rev, state, patches, 'save'));
    await assert.rejects(
      atomic((tx) => commit(tx, rev, state, patches, 'save')),
      /Another session/,
    );
    state = next;
    assert.deepEqual(decode(await readRows(sql)), state);
  };
  await update(validateUpdate(state, { ...state, profile: { ...state.profile, name: 'Ada' } }), 1);
  await update(validateUpdate(state, { ...state, transactions: state.transactions.filter((_, i) => i !== 200) }), 1);
  await update(validateUpdate(state, { ...state, records: [{ ...state.records[0], id: 'new' }, ...state.records] }), 1);
  await update(
    validateUpdate(state, {
      ...state,
      transactions: state.transactions.map((row, i) => (i === 45 ? { ...row, title: 'Tea' } : row)),
    }),
    1,
  );
  assert.throws(() => validateUpdate(state, { ...state, accounts: [] }), /missing account/);
  assert.throws(
    () => validateUpdate(state, { ...state, transactions: [...state.transactions, state.transactions[0]] }),
    /Duplicate/,
  );
  assert.throws(() => validateUpdate(state, { ...state, programmes: [] }), /missing/);
  assert.throws(() => {
    state.transactions[0].amount = 999;
  });
  const rev = await revision(sql);
  await assert.rejects(
    atomic((tx) =>
      commit(
        tx,
        rev,
        state,
        [{ table: 'records', put: [{ id: 'bad', position: 1, payload: 'invalid' }], remove: [] }],
        'restore',
      ),
    ),
  );
  assert.equal(await revision(sql), rev);
  assert.equal(db.prepare('SELECT count(*) AS n FROM recovery').get().n, 0);
  db.close();
});
