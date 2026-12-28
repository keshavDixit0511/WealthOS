import { history } from './recovery';
import * as SQLite from 'expo-sqlite';
import { safety, historyIds, commit, rawWorkspace, readRows, revision, upgrade } from './sql';
import { type HistoryQuery, changes, decode, type WriteMode } from './rows';
import { todayKey, type State } from './domain';
import { deleteAttachment, unusedFiles } from './attachments';
import { names } from './safety';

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
  await db.withExclusiveTransactionAsync(async (tx) => {
    await upgrade(tx);
    const data = decode(await readRows(tx));
    generation = await revision(tx);
    current = data;
  });
  return current;
}

// Files stay available while a snapshot, recovery copy or deleted row refers to them.
let swept = '';
async function prune(db: SQLite.SQLiteDatabase, state: State) {
  const day = todayKey(state.profile.zone);
  if (swept === day) return;
  swept = day;
  for (const file of unusedFiles(names(state))) {
    const kept = await db.getFirstAsync('SELECT 1 FROM safety WHERE instr(value, ?) UNION ALL SELECT 1 FROM recovery WHERE instr(document, ?) LIMIT 1', file, file);
    if (!kept && current === state) deleteAttachment(file);
  }
}

export async function persist(next: State, mode: WriteMode = 'save') {
  const db = await database();
  const patches = changes(current, next);
  if (!patches.length && mode === 'save') return;
  await db.withExclusiveTransactionAsync((tx) => commit(tx, generation, current, patches, mode));
  current = next;
  generation++;
  if (mode !== 'erase') await prune(db, next).catch(() => console.warn('Attachment cleanup deferred.'));
}

export async function readData() {
  return rawWorkspace(await database());
}
export const localHistory = async () => history(safety(await database()));
export const dailySnapshot = async (day: string) => safety(await database()).get(day);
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
