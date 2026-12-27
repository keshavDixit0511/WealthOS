import { DatabaseSync } from 'node:sqlite';
import { initialState } from '../src/seed.ts';
import { migrationOne, recoveryTable, saveWorkspace } from '../src/migration.ts';

export function sample(count) {
  const state = initialState();
  state.accounts[0].opening = 100000000;
  state.transactions = Array.from({ length: count }, (_, i) => ({
    id: 'tx' + i,
    day: '2027-02-' + String(1 + (i % 28)).padStart(2, '0'),
    type: 'Expense',
    title: 'Coffee ' + i,
    amount: 100 + (i % 50),
    from: 'bank',
    to: '',
    notes: '',
    source: '',
    essential: false,
    recurring: false,
    category: 'Food',
    subcategory: '',
    payment: '',
    ...(i === 0 ? { attachment: 'first.pdf' } : {}),
  }));
  return state;
}

export function fixture(state) {
  const db = new DatabaseSync(':memory:');
  if (state) {
    db.exec(migrationOne + recoveryTable);
    db.prepare(saveWorkspace).run(JSON.stringify(state), 'then');
  }
  const sql = {
    execAsync: async (query) => db.exec(query),
    runAsync: async (query, ...args) => db.prepare(query).run(...args),
    getFirstAsync: async (query, ...args) => db.prepare(query).get(...args),
    getAllAsync: async (query, ...args) => db.prepare(query).all(...args),
  };
  async function atomic(fn) {
    db.exec('BEGIN EXCLUSIVE');
    try {
      const result = await fn(sql);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return { db, sql, atomic };
}
