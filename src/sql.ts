import { protect, type HistoryStore } from './recovery.ts';
import { readWorkspace, type State } from './domain.ts';
import { recoveryTable, selectWorkspace, schemaVersion as version } from './migration.ts';
import {
  pageSize,
  type HistoryQuery,
  assemble,
  changes,
  decode,
  stale,
  tables,
  verifyMigration,
  type Patch,
  type Row,
  type Table,
  type WriteMode,
} from './rows.ts';

export type SQL = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...args: (string | number)[]): Promise<{ changes: number }>;
  getFirstAsync<T>(sql: string, ...args: (string | number)[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...args: (string | number)[]): Promise<T[]>;
};

const createTables = (names: readonly string[]) => `
  ${names
    .map(
      (table) => `
    CREATE TABLE ${table} (
      id TEXT PRIMARY KEY NOT NULL, position INTEGER NOT NULL,
      payload TEXT NOT NULL CHECK(json_valid(payload))
    ) WITHOUT ROWID;
    CREATE INDEX ${table}_position ON ${table}(position);
  `,
    )
    .join('')}
`;
const indexes = `
CREATE INDEX tasks_dependency ON tasks(json_extract(payload,'$.blockedBy'));
CREATE INDEX focus_by_day ON focus_sessions(json_extract(payload,'$.programme'),json_extract(payload,'$.day'));
CREATE INDEX events_by_task ON task_events(json_extract(payload,'$.task'),json_extract(payload,'$.original'));
CREATE INDEX routine_groups ON routines(json_extract(payload,'$.programme'));`;
const learningIndexes = `
CREATE INDEX IF NOT EXISTS records_parent ON records(json_extract(payload,'$.parent'),json_extract(payload,'$.kind'),json_extract(payload,'$.day'));
CREATE INDEX IF NOT EXISTS reviews_due ON records(json_extract(payload,'$.programme'),json_extract(payload,'$.fields."Revision date"'));
CREATE INDEX IF NOT EXISTS payment_links ON transactions(json_extract(payload,'$.match.bill'),json_extract(payload,'$.refundOf'));`;
const schema = `
  ${recoveryTable};
  CREATE TABLE revision (id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL);
  INSERT INTO revision VALUES (1,0);
  ${createTables(tables)}
  ${indexes}
  ${learningIndexes}
  CREATE INDEX transactions_recent ON transactions(json_extract(payload,'$.day') DESC, position);
  CREATE INDEX transactions_from ON transactions(json_extract(payload,'$.from'),json_extract(payload,'$.day'));
  CREATE INDEX transactions_to ON transactions(json_extract(payload,'$.to'),json_extract(payload,'$.day'));
  CREATE INDEX records_by_kind ON records(json_extract(payload,'$.programme'),json_extract(payload,'$.kind'),json_extract(payload,'$.day') DESC,position);
  CREATE INDEX records_by_task ON records(json_extract(payload,'$.plan.task'),json_extract(payload,'$.plan.occurrence')) WHERE json_extract(payload,'$.plan.task') IS NOT NULL;
  CREATE INDEX budgets_month ON budgets(json_extract(payload,'$.month'));
  CREATE INDEX habits_day ON habit_logs(json_extract(payload,'$.habit'),json_extract(payload,'$.day'));
  CREATE INDEX reminders_enabled ON reminders(json_extract(payload,'$.enabled'),json_extract(payload,'$.time'));
  ${['tasks', 'scores', 'score_audit', 'check_ins', 'goals', 'habits']
    .map(
      (t) => `CREATE INDEX ${t}_programme ON ${t}(json_extract(payload,'$.programme'),json_extract(payload,'$.day'));`,
    )
    .join('')}
  CREATE INDEX investment_types ON accounts(json_extract(payload,'$.type'));
  CREATE VIEW investments AS SELECT id, payload FROM accounts WHERE json_extract(payload,'$.type') IN ('Investment','EPF');
  CREATE VIEW attachments AS
    SELECT 'transaction' AS owner_type, id AS owner_id, json_extract(payload,'$.attachment') AS filename
      FROM transactions WHERE json_extract(payload,'$.attachment') <> ''
    UNION ALL SELECT 'record',id,json_extract(payload,'$.fields."Local photo"')
      FROM records WHERE json_extract(payload,'$.fields."Local photo"') <> '';
`;

export async function readRows(db: SQL) {
  const rows = {} as Record<Table, Row[]>;
  for (const table of tables) {
    const list: Row[] = [];
    // Task log keys all have position zero, so use their primary key instead.
    const column = table === 'task_occurrences' ? 'id' : 'position';
    let cursor: string | number = column === 'id' ? '' : Number.MIN_SAFE_INTEGER;
    for (;;) {
      const batch = await db.getAllAsync<Row>(
        `SELECT * FROM ${table} WHERE ${column}>? ORDER BY ${column} LIMIT 1024`,
        cursor,
      );
      list.push(...batch);
      if (batch.length < 1024) break;
      cursor = batch[batch.length - 1][column];
    }
    rows[table] = list;
  }
  return rows;
}

async function apply(db: SQL, patches: Patch[]) {
  for (const { table, put, remove } of patches) {
    for (let i = 0; i < remove.length; i += 200) {
      const ids = remove.slice(i, i + 200);
      await db.runAsync(`DELETE FROM ${table} WHERE id IN (${ids.map(() => '?')})`, ...ids);
    }
    for (let i = 0; i < put.length; i += 128) {
      const batch = put.slice(i, i + 128);
      await db.runAsync(
        `INSERT INTO ${table}(id,position,payload) VALUES ${batch.map(() => '(?,?,?)')}
        ON CONFLICT(id) DO UPDATE SET position=excluded.position,payload=excluded.payload`,
        ...batch.flatMap((r) => [r.id, r.position, r.payload]),
      );
    }
  }
}

export async function sqlVersion(db: SQL) {
  return (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version;
}

// Caller wraps this entire operation in an exclusive transaction. The v1 row
// remains intact until the new representation has been read back and verified.
export async function upgrade(db: SQL) {
  const found = await sqlVersion(db);
  if (found > version) throw new Error('This app needs a newer database reader.');
  if (found === version) return;
  await db.execAsync('CREATE TABLE IF NOT EXISTS safety (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID');
  if (found >= 2) {
    if (found === 2) await db.execAsync(createTables(['focus_sessions', 'task_events', 'routines']) + indexes);
    if (found < 4) {
      await db.execAsync(learningIndexes);
      decode(await readRows(db));
    }
    await db.execAsync('PRAGMA user_version = ' + version);
    return;
  }
  const legacy = found === 1 ? await db.getFirstAsync<{ document: string }>(selectWorkspace) : null;
  const original = legacy && readWorkspace(legacy.document);
  await db.execAsync(schema);
  if (original) {
    await apply(db, changes(null, original));
    verifyMigration(original, decode(await readRows(db)));
  }
  if (found === 1) await db.execAsync('DROP TABLE workspace;');
  await db.execAsync(`PRAGMA user_version = ${version};`);
}

export async function rawWorkspace(db: SQL) {
  const found = await sqlVersion(db);
  if (found === 1) return (await db.getFirstAsync<{ document: string }>(selectWorkspace))?.document ?? null;
  if (found !== version) return null;
  const data = assemble(await readRows(db));
  return data && JSON.stringify(data);
}

export async function revision(db: SQL) {
  return (await db.getFirstAsync<{ value: number }>('SELECT value FROM revision WHERE id=1'))!.value;
}

export function safety(db: SQL): HistoryStore {
  return {
    get: async key => (await db.getFirstAsync<{ value: string }>('SELECT value FROM safety WHERE key=?', key))?.value,
    set: async (key, value) => {
      if (value === undefined) await db.runAsync('DELETE FROM safety WHERE key=?', key);
      else await db.runAsync('INSERT OR REPLACE INTO safety VALUES (?, ?)', key, value);
    },
  };
}

export async function commit(db: SQL, expected: number, before: State | null, patches: Patch[], mode: WriteMode) {
  const updated = await db.runAsync('UPDATE revision SET value=value+1 WHERE id=1 AND value=?', expected);
  if (!updated.changes) throw new Error(stale);
  await protect(safety(db), before, patches, mode);
  if (mode === 'erase') await db.runAsync('DELETE FROM recovery');
  else if (mode !== 'save' && mode !== 'recover') {
    if (typeof mode === 'number') {
      const result = await db.runAsync('DELETE FROM recovery WHERE id=?', mode);
      if (!result.changes) throw new Error('Recovery copy unavailable.');
    }
    if (before)
      await db.runAsync(
        'INSERT INTO recovery(saved,document) VALUES (?,?)',
        new Date().toISOString(),
        JSON.stringify(before),
      );
  }
  await apply(db, patches);
}

export async function historyIds(db: SQL, query: HistoryQuery, page: number) {
  const where =
    query.table === 'records' ? "WHERE json_extract(payload,'$.programme')=? AND json_extract(payload,'$.kind')=?" : '';
  const args = query.table === 'records' ? [query.programme, query.kind] : [];
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT id FROM ${query.table} ${where}
    ORDER BY json_extract(payload,'$.day') DESC, position LIMIT ? OFFSET ?`,
    ...args,
    pageSize,
    page * pageSize,
  );
  return rows.map((r) => r.id);
}
