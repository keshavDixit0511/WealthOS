import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from './db-fixture.mjs';
import { businessLedger, immutable, movePlannedTask, parseBackup, planOccurrences, savePlannedActivity, validateUpdate } from '../src/domain.ts';
import { careerStats, learningProgress, planLearning, record, saveLearning, solvedCount } from '../src/learning.ts';
import { draft, statusChange } from '../src/productivity.ts';
import { dayReport, weekReport } from '../src/review.ts';
import { simulate } from '../src/scenarios.ts';

const day = '2027-01-06', next = '2027-01-07', end = '2027-01-08';

test('Two moves leave one completed occurrence and one timed slot', () => {
  let s = sample(0);
  const task = { ...draft(s, day, 'Call'), minutes: 30, time: '12:00' };
  s.tasks = [task];
  s = movePlannedTask(s, task.id, day, day, next);
  s = movePlannedTask(s, task.id, day, next, end);
  s = statusChange(s, planOccurrences(s, end)[0], 'Completed');
  const w = weekReport(s, end);
  assert.deepEqual([w.planned, w.done, w.total, w.scheduled, w.adherent], [30, 1, 1, 1, 0]);
  assert.equal(weekReport(s, next).total, 0);
});

test('Last payment uses remaining principal plus rounded interest for savings and dates', () => {
  const a = simulate(50000, 0, 45000, 10000, 2000, 1200, 2980, 0, 5000);
  assert.deepEqual([a.free, a.months, a.emergencyMonth, a.goalMonth], [2980, 1, 1, 2]);
  assert.equal(simulate(100, 0, 0, 80, 90, 0, 110, 0, 0).emergencyMonth, 2);
  assert.equal(simulate(100, 0, 0, 80, 0, 0, 0, 0, 0).free, 100);
});

test('DSA credits the first independent solve once, even after a failed review', () => {
  let s = sample(0);
  const problem = record(s, 'dsa', 'Search', day, {});
  s = saveLearning(s, problem);
  for (const [date, confidence] of [[day, '2'], [next, '3'], [end, '4'], [end, '1']])
    s = saveLearning(s, record(s, 'attempt', 'Search', date, { Result: 'Independent', Confidence: confidence, Minutes: '10' }, problem.id));
  assert.deepEqual([day, next, end].map(d => solvedCount(s.records, d, d)), [0, 1, 0]);
  assert.equal(careerStats(s, end).solved, 1);
});

test('Matching study and practice time counts once, separate work remains additive', () => {
  let s = sample(0);
  const problem = record(s, 'dsa', 'Search', day, { Minutes: '25' });
  s = planLearning(saveLearning(s, problem), problem, day, 25);
  s = savePlannedActivity(s, s.tasks.at(-1).id, day, 25, day);
  const attempt = { Result: 'Independent', Confidence: '4', Minutes: '25' };
  s = saveLearning(s, record(s, 'attempt', 'Search', day, attempt, problem.id));
  assert.equal(dayReport(s, day).minutes.career, 25);
  s = saveLearning(s, record(s, 'attempt', 'Search', day, { ...attempt, Time: 'Separate' }, problem.id));
  assert.equal(careerStats(s, day).recent, 50);
  assert.equal(learningProgress(s, problem).actual, 50);
});

test('Verified partial and final payments settle an invoice once and cannot overpay or lose their invoice', () => {
  const s = sample(0);
  const invoice = record(s, 'businessMoney', 'Job', day, { Type: 'Invoice', Amount: '25.50' });
  const payment = (Amount, Verification = 'Verified') => record(s, 'businessMoney', 'Receipt', next, { Type: 'Revenue', Amount, Verification }, invoice.id);
  const partial = [invoice, payment('10.25'), payment('15.25', 'Unverified')];
  const a = businessLedger(partial, 'INR');
  assert.deepEqual([a.revenue, a.outstanding], [1025, 1525]);
  const records = [invoice, partial[1], payment('15.25')];
  const b = businessLedger(records, 'INR');
  assert.deepEqual([b.revenue, b.outstanding], [2550, 0]);
  const saved = immutable(parseBackup(JSON.stringify({ ...s, records })));
  assert.throws(() => validateUpdate(saved, { ...saved, records: [...records, payment('0.01')] }), /exceed/);
  assert.throws(() => parseBackup(JSON.stringify({ ...s, records: records.slice(1) })), /invoice/);
});

test('Weekly business minutes include experiments and logged sessions', () => {
  const s = sample(0);
  s.records = ['businessSessions', 'experiments'].map(kind => record(s, kind, 'Work', day, { Minutes: '35' }));
  assert.equal(dayReport(s, day).minutes.business, 70);
  assert.equal(weekReport(s, end).actual, 70);
});
