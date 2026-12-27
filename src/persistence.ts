import * as SQLite from 'expo-sqlite';
import { historyIds, commit, rawWorkspace, readRows, revision, upgrade } from './sql';
import { type HistoryQuery, changes, decode, type WriteMode } from './rows';
import type { State } from './domain';

let connection: Promise<SQLite.SQLiteDatabase> | undefined;
async function database() {
  connection ??= (async () => {
    const db = await SQLite.openDatabaseAsync('wealth-os.db');
    await db.execAsync('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;');
    return db;
  })().catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

let current: State | null = null;
let generation = -1;
export async function load() {
  const db = await database();
  await db.withExclusiveTransactionAsync(upgrade);
  await db.withExclusiveTransactionAsync(async (tx) => {
    const data = decode(await readRows(tx));
    generation = await revision(tx);
    current = data;
  });
  return current;
}

export async function persist(next: State, mode: WriteMode = 'save') {
  const db = await database();
  const patches = changes(current, next);
  if (!patches.length && mode === 'save') return;
  await db.withExclusiveTransactionAsync((tx) => commit(tx, generation, current, patches, mode));
  current = next;
  generation++;
}

export async function readData() {
  return rawWorkspace(await database());
}
export async function listRecovery() {
  return (await database()).getAllAsync<{ id: number; saved: string }>(
    'SELECT id, saved FROM recovery ORDER BY id DESC',
  );
}
export async function readRecovery(id: number) {
  const row = await (
    await database()
  ).getFirstAsync<{ document: string }>('SELECT document FROM recovery WHERE id = ?', id);
  if (!row) throw new Error('Recovery copy unavailable.');
  return row.document;
}

export async function pageIds(query: HistoryQuery, page: number) {
  return historyIds(await database(), query, page);
}
