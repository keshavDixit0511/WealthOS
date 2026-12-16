export const schemaVersion = 1;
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
