import * as SQLite from 'expo-sqlite';
import { migrationOne, saveWorkspace, schemaVersion, selectWorkspace } from './migration';

let connection: Promise<SQLite.SQLiteDatabase> | undefined;

async function database() {
  connection ??= (async () => {
    const db = await SQLite.openDatabaseAsync('wealth-os.db');
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if ((version?.user_version ?? 0) > schemaVersion) throw new Error('This app needs a newer database reader.');
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;');
    if (!version?.user_version) {
      await db.withExclusiveTransactionAsync(async tx => {
        await tx.execAsync(migrationOne);
      });
    }
    return db;
  })().catch(error => { connection = undefined; throw error; });
  return connection;
}
export async function readData() {
  const db = await database();
  return (await db.getFirstAsync<{ document: string }>(selectWorkspace))?.document ?? null;
}
export async function writeData(document: string) {
  const db = await database();
  await db.runAsync(saveWorkspace, document, new Date().toISOString());
}
