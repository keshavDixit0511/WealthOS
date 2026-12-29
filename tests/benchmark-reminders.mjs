import { alertsForDevice } from '../src/reminder-plan.ts';
import { freshWorkspace } from '../src/seed.ts';
import { newAction, newPlan } from '../src/daily/plans.ts';
const d = '2027-05-12',
  s = freshWorkspace(d, 'Asia/Kolkata');
s.daily.plans = [
  {
    ...newPlan(d),
    title: 'Day',
    actions: Array.from({ length: 12 }, (_, i) => ({
      ...newAction(d, 'Walk ' + i),
      reminder: (i + 8).toString().padStart(2, '0') + ':30',
      weekly: 4,
    })),
  },
];
const now = new Date(d + 'T02:00:00Z');
let count = 0;
for (let i = 0; i < 20; i++) count += alertsForDevice(s, now).length;
console.log(count);
