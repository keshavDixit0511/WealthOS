import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { migrationOne, saveWorkspace, schemaVersion, selectWorkspace } from '../src/migration.ts';
import { initialState } from '../src/seed.ts';
import { parseBackup, validateState } from '../src/domain.ts';

test('SQLite migration and parameterized writes retain valid data after reopening', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wealth-os-db-'));
  const path = join(directory, 'test.db');
  try {
    let database = new DatabaseSync(path);
    database.exec(migrationOne);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, schemaVersion);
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
