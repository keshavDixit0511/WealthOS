import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { recoveryTable, replaceWorkspace, migrationOne, saveWorkspace, legacyVersion, selectWorkspace } from '../src/migration.ts';
import { initialState } from '../src/seed.ts';
import { parseBackup, validateState } from '../src/domain.ts';

test('SQLite migration and parameterized writes retain valid data after reopening', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wealth-os-db-'));
  const path = join(directory, 'test.db');
  try {
    let database = new DatabaseSync(path);
    database.exec(migrationOne);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, legacyVersion);
    const state = { ...initialState(), tasks: [{
      id: 'offline', programme: 'transformation-2027', title: "A founder’s 'next step'", notes: '', pillar: 'business',
      day: '2027-02-01', time: '', end: '', priority: 'High', status: 'Planned', repeat: 'Once', minutes: 0, actual: 0, eligibility: true, goal: '', dependency: '',
    }] };
    database.prepare(saveWorkspace).run(JSON.stringify(validateState(state)), '2027-02-01T00:00:00Z');
    assert.throws(() => database.prepare(saveWorkspace).run('invalid json', '2027-02-02T00:00:00Z'), /constraint/i);
    database.close();
    database = new DatabaseSync(path);
    assert.equal(parseBackup(database.prepare(selectWorkspace).get().document).tasks[0].title, state.tasks[0].title);
    database.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('SQLite restore keeps attachment references, rolls back failures and erases recovery data', async () => {
  const db = new DatabaseSync(':memory:');
  const tx = {runAsync: async (sql, ...args) => db.prepare(sql).run(...args)};
  const change = async (mode, document) => {
    db.exec('BEGIN EXCLUSIVE');
    try {
      await replaceWorkspace(tx, mode, document, 'now');
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  try {
    db.exec(migrationOne);
    const old = '{"attachment":"receipt.pdf"}';
    db.prepare(saveWorkspace).run(old, 'then');
    db.exec(recoveryTable);
    const copies = () => db.prepare('SELECT * FROM recovery').all();
    await change('restore', '{}');
    assert.equal(copies()[0].document, old);
    await assert.rejects(change(1, 'invalid'));
    assert.equal(copies()[0].document, old);
    assert.equal(db.prepare(selectWorkspace).get().document, '{}');
    await change(1, old);
    assert.equal(copies()[0].document, '{}');
    assert.equal(db.prepare(selectWorkspace).get().document, old);
    await change('erase', '{}');
    assert.equal(copies().length, 0);
  } finally { db.close(); }
});
