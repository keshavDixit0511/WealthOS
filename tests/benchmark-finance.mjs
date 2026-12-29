// Local Finance calculations only. Rendering and device storage are excluded.
import assert from 'node:assert/strict';
import { sample } from './db-fixture.mjs';
import { cashFlow, balances, immutable } from '../src/domain.ts';
import { budgetPlan } from '../src/safety.ts';
import { alerts, merchantCategories } from '../src/money.ts';
import { worthHistory } from '../src/analytics.ts';
import { cashWindow } from '../src/commitments.ts';

const s = immutable(sample(10000));
const today = '2027-02-28';
const month = today.slice(0, 7);
const times = [];
for (let i = 0; i < 16; i++) {
  const start = performance.now();
  balances(s, today);
  worthHistory(s, today, 30);
  cashWindow(s, today);
  const flow = cashFlow(s, month + '-01', today);
  const report = alerts(s, month, today, flow.categories);
  budgetPlan(s, month);
  const category = merchantCategories(s.transactions)('Coffee 0');
  if (i) times.push(performance.now() - start);
  assert.equal(category, 'Food');
  assert.equal(report.trends[0].amount, 1245000);
}
console.log('Finance calculations for 10,000 transactions, median ms:', times.sort((a, b) => a - b)[7].toFixed(2));
