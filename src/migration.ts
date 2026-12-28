// Version 1 statements remain available to open and exercise legacy files.
export const legacyVersion = 1;
export const schemaVersion = 4;
export const migrationOne = `
  CREATE TABLE IF NOT EXISTS workspace (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    document TEXT NOT NULL CHECK (json_valid(document)),
    modified_at TEXT NOT NULL
  );
  PRAGMA user_version = 1;
`;
export const selectWorkspace = 'SELECT document FROM workspace WHERE id = 1';
export const saveWorkspace = `INSERT INTO workspace(id, document, modified_at) VALUES (1, ?, ?)
  ON CONFLICT(id) DO UPDATE SET document = excluded.document, modified_at = excluded.modified_at`;

// Additive table, also created when opening an existing v1 database.
export const recoveryTable = `CREATE TABLE IF NOT EXISTS recovery (
  id INTEGER PRIMARY KEY AUTOINCREMENT, saved TEXT NOT NULL,
  document TEXT NOT NULL CHECK(json_valid(document))
)`;

type Transaction = {
  runAsync(sql: string, ...params: (number | string)[]): Promise<{ changes: number }>;
};

// Must run inside the same transaction as the workspace replacement.
export async function replaceWorkspace(tx: Transaction, mode: 'restore' | 'erase' | number, document: string, now: string) {
  if (mode === 'erase') await tx.runAsync('DELETE FROM recovery');
  else {
    await tx.runAsync('INSERT INTO recovery(saved, document) SELECT ?, document FROM workspace WHERE id = 1', now);
    // Move the recovered attachment references back to the live workspace.
    if (typeof mode === 'number') {
      const result = await tx.runAsync('DELETE FROM recovery WHERE id = ?', mode);
      if (!result.changes) throw new Error('Recovery copy unavailable.');
    }
  }
  await tx.runAsync(saveWorkspace, document, now);
}
