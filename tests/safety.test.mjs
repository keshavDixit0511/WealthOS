import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, starterForYear } from '../src/seed.ts';
import { readWorkspace, parseBackup, validateRecordMoney } from '../src/domain.ts';
import { restoreData, portableData, budgetPlan, hasMoney, spendable } from '../src/safety.ts';
import "fake-indexeddb/auto";
import { load, persist, readRecovery, readData, listRecovery } from '../src/persistence.web.ts';

test('a committed workspace can reopen above the external import limit', () => {
  const s = initialState();
  s.records = Array.from({length: 2000}, (_, i) => ({
    ...s.records[0], id: 'row-' + i, fields: {Notes: 'a'.repeat(10000)}
  }));
  const raw = JSON.stringify(s);
  assert.throws(() => parseBackup(raw), /20 MB/);
  assert.equal(readWorkspace(raw).records.length, 2000);
});

test('backup validation checks record fields and currency precision', () => {
  const s = initialState();
  s.records[0].kind = 'bills';
  for (const amount of ['abc', '-1', '0.1', '']) {
    s.records[0].fields = { 'Amount (minor units)': amount };
    assert.throws(() => parseBackup(JSON.stringify(s)), /amount/i);
  }
  assert.throws(() => validateRecordMoney('businessMoney', {Amount: '1.23'}, 'JPY'));
  assert.throws(() => validateRecordMoney('experiments', {Cost: '0.005'}, 'INR'));
});

test('external restore strips file links, recovery retains them and neither disables the lock', () => {
  const current = initialState();
  current.profile.lock = true;
  const incoming = initialState();
  incoming.records[0].fields['Local photo'] = 'private.jpg';
  incoming.reminderPermission = true;
  const raw = JSON.stringify(incoming);
  const restored = restoreData(current, raw);
  assert.equal(restored.profile.lock, true);
  assert.equal(restored.reminderPermission, false);
  assert.equal(restored.records[0].fields['Local photo'], undefined);
  assert.equal(portableData(incoming).records[0].fields['Local photo'], undefined);
  assert.equal(restoreData(current, raw, true).records[0].fields['Local photo'], 'private.jpg');
});

test('budget uses the selected month and accounts for SIP only once', () => {
  const s = initialState();
  assert.ok(!hasMoney(s));
  s.financePlan.salary = 10000;
  s.financePlan.sip = 2000;
  assert.ok(hasMoney(s));
  s.budgets = [{month:'2027-01', category:'Rent', amount:9999},
    {month:'2029-12', category:'Rent', amount:3500},
    {month:'2030-01', category:'Rent', amount:3000}];
  assert.equal(budgetPlan(s,'2030-01').previous,'2029-12');
  assert.equal(budgetPlan(s,'2030-01').surplus,5000);
  s.budgets.push({month:'2030-01', category:'SIP', amount:2000});
  assert.equal(budgetPlan(s,'2030-01').surplus,5000);
});

test('browser recovery survives quota failures and clears on erase', async () => {
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:{
    getItem:key => data.get(key) ?? null, removeItem:key => data.delete(key),
    setItem(key, value) { if (value === 'large') throw Error('quota'); data.set(key,value); }
  }});
  const first = initialState();
  const second = starterForYear(2031);
  const key = 'wealth-os.workspace.v1';
  data.set(key, JSON.stringify(first));
  data.set(key+'.previous', JSON.stringify(second));
  assert.deepEqual(await load(), first);
  assert.equal(data.size, 0);
  assert.deepEqual(JSON.parse(await readRecovery(1)), second);
  const staleTab = await import('../src/persistence.web.ts?tab=2');
  await staleTab.load();
  await persist(second,'restore');
  await assert.rejects(staleTab.persist(first),/Another session/);
  const put = IDBObjectStore.prototype.put;
  try {
    IDBObjectStore.prototype.put = function(...args) {
      if (this.name === 'programmes') throw Error('quota');
      return put.apply(this,args);
    };
    await assert.rejects(persist(first,'restore'), /quota/);
  } finally { IDBObjectStore.prototype.put = put; }
  assert.deepEqual(JSON.parse(await readData()),second);
  assert.deepEqual(JSON.parse(await readRecovery(1)),first);
  await persist(readWorkspace(await readRecovery(1)),1);
  assert.deepEqual(await load(),first);
  assert.deepEqual(JSON.parse(await readRecovery(1)),second);
  await persist(second,'erase');
  assert.deepEqual(await listRecovery(),[]);
});

test('new annual templates move the whole roadmap without changing existing programmes', () => {
  const s = parseBackup(JSON.stringify(starterForYear(2032)));
  assert.equal(s.programmes[0].start, '2032-01-01');
  assert.equal(s.programmes[0].end, '2032-12-31');
  assert.ok([...s.tasks, ...s.records, ...s.reminders].every(row => row.day.startsWith('2032-')));
  assert.equal(initialState().programmes[0].start, '2027-01-01');
});

test('safe to spend waits for verified balances and deducts outstanding bills and reserve', () => {
  const state = initialState();
  const today = '2027-02-12';
  assert.equal(spendable(state, today, 50000).available, null);
  state.accounts.forEach(account => { account.provisional = false; });
  state.reserve = 10000;
  state.records = ['2027-01-20','2027-02-28','2027-03-01','2027-02-16'].map((day,i) => ({
    day, kind: 'bills', fields: {State:i===3?'Paid':'Unpaid', 'Amount (minor units)':'15000'}
  }));
  assert.deepEqual(spendable(state,today,50000), {bills:30000,available:10000});
  assert.equal(spendable(state,today,20000).available,0);
  state.records[0].fields['Amount (minor units)']='invalid';
  assert.equal(spendable(state,today,50000).available,null);
});
