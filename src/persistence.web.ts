import { history, protect, type HistoryStore } from './recovery.ts';
import { readWorkspace, type State } from './domain.ts';
import {
  pageSize,
  type HistoryQuery,
  assemble,
  changes,
  decode,
  stale,
  tables,
  verifyMigration,
  type Row,
  type Table,
  type WriteMode,
} from './rows.ts';

const legacy = 'wealth-os.workspace.v1';
const previous = legacy + '.previous';
const stores = ['meta', ...tables];
const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
let connection: Promise<IDBDatabase> | undefined;
function database() {
  if (!connection) {
    const open = indexedDB.open('wealth-os', 3);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains('meta')) open.result.createObjectStore('meta');
      for (const table of tables) {
        if (open.result.objectStoreNames.contains(table)) {
          const current = open.transaction!.objectStore(table);
          if (table === 'tasks' && !current.indexNames.contains('dependency'))
            current.createIndex('dependency', 'blockedBy');
          if (table === 'records') {
            current.createIndex('byParent', ['parent', 'kind', 'day']);
            current.createIndex('due', ['programme', 'due']);
            const cursor = current.openCursor();
            cursor.onsuccess = () => {
              const c = cursor.result;
              if (!c) return;
              const data = JSON.parse(c.value.payload);
              if (data.fields?.['Revision date']) c.update({ ...c.value, due: data.fields['Revision date'] });
              c.continue();
            };
          }
          continue;
        }
        const store = open.result.createObjectStore(table, { keyPath: 'id' });
        store.createIndex('position', 'position');
        if (table === 'tasks') store.createIndex('dependency', 'blockedBy');
        if (table === 'focus_sessions') store.createIndex('focusDay', ['programme', 'day']);
        if (table === 'task_events') store.createIndex('byTask', ['task', 'original']);
        if (table === 'routines') store.createIndex('programme', 'programme');
        if (table === 'transactions') store.createIndex('recent', ['day', 'reversePosition']);
        if (table === 'records') {
          store.createIndex('byParent', ['parent', 'kind', 'day']);
          store.createIndex('due', ['programme', 'due']);
        }
        if (table === 'records') store.createIndex('byKind', ['programme', 'kind', 'day', 'reversePosition']);
      }
    };
    connection = request(open)
      .then((db) => {
        db.onversionchange = () => {
          db.close();
          connection = undefined;
        };
        return db;
      })
      .catch((error) => {
        connection = undefined;
        throw error;
      });
  }
  return connection;
}

async function atomic<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>) {
  const tx = (await database()).transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Storage update cancelled.'));
  });
  try {
    const result = await work(tx);
    await done;
    return result;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* already aborted */
    }
    await done.catch(() => {});
    throw error;
  }
}

async function readRows(tx: IDBTransaction) {
  const result = {} as Record<Table, Row[]>;
  await Promise.all(
    tables.map(async (table) => {
      const store = tx.objectStore(table);
      const list: Row[] = [];
      let range: IDBKeyRange | undefined;
      for (;;) {
        const batch: Row[] = await request(store.getAll(range, 1024));
        list.push(...batch);
        if (batch.length < 1024) break;
        range = IDBKeyRange.lowerBound(batch[batch.length - 1].id, true);
      }
      result[table] = list.sort((a, b) => a.position - b.position);
    }),
  );
  return result;
}

function apply(tx: IDBTransaction, patches: ReturnType<typeof changes>) {
  for (const { table, put, remove } of patches) {
    const store = tx.objectStore(table);
    for (const key of remove) store.delete(key);
    for (const row of put) {
      if (['tasks', 'transactions', 'records', 'focus_sessions', 'task_events', 'routines'].includes(table)) {
        const { day, programme, kind, task, original, blockedBy, parent, fields } = JSON.parse(row.payload);
        store.put({
          ...row,
          day,
          programme,
          kind,
          task,
          original,
          blockedBy,
          parent,
          due: fields?.['Revision date'],
          reversePosition: -row.position,
        });
      } else store.put(row);
    }
  }
}

let current: State | null = null;
let generation = -1;
export async function load() {
  const { state, rev, source } = await atomic('readwrite', async (tx) => {
    const meta = tx.objectStore('meta');
    const rev = await request(meta.get('revision'));
    if (rev !== undefined) return { state: decode(await readRows(tx)), rev, source: null };
    const raw = localStorage.getItem(legacy);
    const original = raw === null ? null : readWorkspace(raw);
    const recovery = localStorage.getItem(previous);
    if (recovery !== null) meta.put(recovery, 'previous');
    if (original) apply(tx, changes(null, original));
    meta.put(0, 'revision');
    const state = decode(await readRows(tx));
    if (original) verifyMigration(original, state);
    return { state, rev: 0, source: { raw, recovery } };
  });
  // Clean up only after a verified, durable commit.
  if (source && localStorage.getItem(legacy) === source.raw && localStorage.getItem(previous) === source.recovery) {
    localStorage.removeItem(legacy);
    localStorage.removeItem(previous);
  }
  current = state;
  generation = rev;
  return state;
}

export async function persist(next: State, mode: WriteMode = 'save') {
  await atomic('readwrite', async (tx) => {
    const meta = tx.objectStore('meta');
    if ((await request(meta.get('revision'))) !== generation) throw new Error(stale);
    const patches = changes(current, next);
    await protect(safety(tx), current, patches, mode);
    if (mode === 'erase') meta.delete('previous');
    else if (mode !== 'save' && mode !== 'recover' && current) meta.put(JSON.stringify(current), 'previous');
    apply(tx, patches);
    meta.put(generation + 1, 'revision');
  });
  current = next;
  generation++;
}

export async function readData() {
  const raw = localStorage.getItem(legacy);
  if (raw !== null) return raw;
  return atomic('readonly', async (tx) => {
    const state = assemble(await readRows(tx));
    return state && JSON.stringify(state);
  });
}
function safety(tx: IDBTransaction): HistoryStore {
  const meta = tx.objectStore('meta');
  return {
    get: key => request(meta.get('safety:' + key)),
    set: async (key, value) => {
      if (value === undefined) meta.delete('safety:' + key);
      else meta.put(value, 'safety:' + key);
    },
  };
}
export const localHistory = () => atomic('readonly', tx => history(safety(tx)));
export const dailySnapshot = (day: string) => atomic('readonly', tx => safety(tx).get(day));
export async function listRecovery() {
  const count = await atomic('readonly', (tx) => request(tx.objectStore('meta').count('previous')));
  return count ? [{ id: 1, saved: 'Previous browser workspace' }] : [];
}
export async function readRecovery(_id: number): Promise<string> {
  const raw = await atomic('readonly', (tx) => request(tx.objectStore('meta').get('previous')));
  if (!raw) throw new Error('Recovery copy unavailable.');
  return raw;
}

export async function pageIds(query: HistoryQuery, page: number) {
  return atomic('readonly', async (tx) => {
    if ((await request(tx.objectStore('meta').get('revision'))) !== generation) throw new Error(stale);
    const store = tx.objectStore(query.table);
    const index = store.index(query.table === 'records' ? 'byKind' : 'recent');
    const range =
      query.table === 'records'
        ? IDBKeyRange.bound([query.programme, query.kind], [query.programme, query.kind, []])
        : undefined;
    return new Promise<string[]>((resolve, reject) => {
      const ids: string[] = [];
      const cursor = index.openKeyCursor(range, 'prev');
      let skip = page * pageSize;
      cursor.onerror = () => reject(cursor.error);
      cursor.onsuccess = () => {
        const item = cursor.result;
        if (!item) return resolve(ids);
        if (skip) {
          item.advance(skip);
          skip = 0;
          return;
        }
        ids.push(String(item.primaryKey));
        if (ids.length === pageSize) resolve(ids);
        else item.continue();
      };
    });
  });
}
