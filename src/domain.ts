import { dailySchema } from './daily/schema.ts';
import { addDays, diffDays } from './dates.ts';
import { cashWindow, personal } from './commitments.ts';
import { studyKinds, modules, validateFields, type ModuleKey } from './catalog.ts';
import { z } from 'zod';

export const pillarIds = ['career', 'finance', 'fitness', 'business', 'discipline'] as const;
export const pillars = {
  career: {
    name: 'Career Growth',
    short: 'Career',
    icon: 'briefcase-outline',
    color: '#82AFFF',
    points: [15, 10, 5],
    criteria: ['Planned learning', 'DSA or technical practice', 'Documentation or project progress'],
  },
  finance: {
    name: 'Financial Freedom',
    short: 'Finance',
    icon: 'wallet-outline',
    color: '#61D8A3',
    points: [5, 10, 5],
    criteria: ['Expense tracking', 'Spending discipline', 'Scheduled financial review'],
  },
  fitness: {
    name: 'Fitness & Health',
    short: 'Fitness',
    icon: 'barbell-outline',
    color: '#FFA969',
    points: [10, 5, 5],
    criteria: ['Planned workout or recovery', 'Nutrition adherence', 'Activity and recovery'],
  },
  business: {
    name: 'Entrepreneurship',
    short: 'Business',
    icon: 'rocket-outline',
    color: '#C3A2F4',
    points: [10, 5, 5],
    criteria: ['Scheduled business work', 'Business milestone or outreach', 'Documentation and review'],
  },
  discipline: {
    name: 'Discipline & Productivity',
    short: 'Discipline',
    icon: 'flame-outline',
    color: '#E9C867',
    points: [4, 3, 3],
    criteria: ['Wake-up and sleep routine', 'Screen-time discipline', 'Accountability check-ins'],
  },
} as const;
export type Pillar = (typeof pillarIds)[number];
export const criteria = pillarIds.flatMap((pillar) =>
  pillars[pillar].criteria.map((label, i) => ({
    id: pillar + i,
    pillar,
    label,
    points: pillars[pillar].points[i],
  })),
);
export const checkInKinds = [
  'Morning briefing',
  'Afternoon checkpoint',
  'Nightly debrief',
  'Weekly review',
  'Monthly review',
  'Quarterly review',
  'Annual review',
] as const;
export type CheckInKind = (typeof checkInKinds)[number];
export const currencies = ['INR', 'USD', 'EUR', 'GBP', 'JPY'] as const;
export const statuses = [
  'Planned',
  'In progress',
  'Completed',
  'Partially completed',
  'Deferred',
  'Missed',
  'Excused',
  'Cancelled',
] as const;
export const results = ['Unreported', 'Complete', 'Partial', 'Missed', 'Rest', 'Excused'] as const;
export const transactionTypes = [
  'Expense',
  'Income',
  'Transfer',
  'Card purchase',
  'Card repayment',
  'Debt repayment',
  'Loan interest',
  'Investment contribution',
  'Value gain',
  'Value loss',
] as const;
export const accountTypes = [
  'Bank',
  'Cash',
  'Credit card',
  'Loan',
  'Investment',
  'EPF',
  'Savings',
  'Emergency fund',
  'Business',
  'Other asset',
  'Other liability',
] as const;
export const liabilityTypes: readonly string[] = ['Credit card', 'Loan', 'Other liability'];
export const expenseCategories = [
  'Rent',
  'Food',
  'Lunch',
  'Groceries',
  'Fitness',
  'Supplements',
  'Travel',
  'Entertainment',
  'Shopping',
  'Family support',
  'Healthcare',
  'Education',
  'Business',
  'Miscellaneous',
];
const id = z.string().min(1).max(100);
const name = z.string().trim().min(1).max(120);
const note = z.string().max(10_000);
const uint = z.number().int().min(0).max(1e12);
export const daySchema = z.string().refine(validDay, 'Enter a valid date as YYYY-MM-DD.');
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as HH:mm.');
const currency = z.enum(currencies);
const zone = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Enter an IANA time zone, e.g. Asia/Kolkata.');
export const accents = ['Emerald','Blue','Purple','Orange','Monochrome'] as const;
export const themes = ['System','Light','Dark','OLED'] as const;
export const profileSchema = z.object({
  name,
  age: z.number().int().min(1).max(130),
  location: name,
  country: name,
  zone,
  theme: z.enum(themes),
  accent: z.enum(accents).optional(),
  compact: z.boolean().optional(),
  design: z.literal(2).optional(),
  lock: z.boolean(),
  onboarded: z.boolean(),
});
export const programmeSchema = z
  .object({ id, title: name, start: daySchema, end: daySchema, target: z.number().min(0).max(100) })
  .refine(
    (programme) => programme.end >= programme.start && diffDays(programme.start, programme.end) <= 1095,
    'Choose an end date within three years of the start.',
  );
export const taskSchema = z
  .object({
    id,
    programme: id,
    title: name,
    notes: note,
    pillar: z.enum(pillarIds),
    day: daySchema,
    time: z.union([z.literal(''), timeSchema]),
    end: z.union([z.literal(''), timeSchema]),
    priority: z.enum(['High', 'Medium', 'Low']),
    status: z.enum(statuses),
    alert: z.boolean().optional(),
    snooze: z.object({ original: daySchema, date: daySchema, at: z.number().int().positive().max(8640000000000000) }).optional(),
    paused: daySchema.optional(),
    routine: id.optional(),
    blockedBy: id.optional(),
    prerequisites: z.array(id).optional(),
    tags: z.array(name).optional(),
    until: daySchema.optional(),
    template: z.boolean().optional(),
    sourceRecord: id.optional(),
    goalId: id.optional(),
    stepIds: z.array(id).optional(),
    fixed: z.boolean().optional(),
    deadline: daySchema.optional(),
    inbox: z.boolean().optional(),
    steps: z.array(name).max(50).optional(),
    checked: z.record(daySchema, z.array(z.number().int().nonnegative())).optional(),
    days: z.array(z.number().int().min(0).max(6)).optional(),
    interval: z.number().int().min(1).max(365).optional(),
    habit: id.optional(),
    slots: z
      .record(
        daySchema,
        z
          .object({
            time: timeSchema.or(z.literal('')),
            end: timeSchema.or(z.literal('')),
            minutes: z.number().int().min(0).max(1440),
          })
          .refine((x) => !x.end || (!!x.time && x.end > x.time)),
      )
      .optional(),
    repeat: z.enum(['Once', 'Daily', 'Weekdays', 'Weekly', 'Monthly', 'Custom', 'Interval']),
    minutes: z.number().int().min(0).max(1440),
    actual: z.number().int().min(0).max(1440),
    moves: z.record(daySchema, daySchema).optional(),
    eligibility: z.boolean(),
    goal: z.string(),
    dependency: z.string(),
  })
  .refine((t) => !t.until || t.until >= t.day, 'Repeat end must be on or after the start.')
  .refine(
    (t) => !t.stepIds || (t.stepIds.length === t.steps?.length && new Set(t.stepIds).size === t.stepIds.length),
    'Check subtask identifiers.',
  )
  .refine((t) => t.repeat !== 'Custom' || !!t.days?.length, 'Choose at least one weekday.')
  .refine((row) => !row.end || (!!row.time && row.end > row.time), 'End time must be after start time.');
export const habitSchema = z.object({
  paused: daySchema.optional(),
  id,
  programme: id,
  title: name,
  pillar: z.enum(pillarIds),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1),
  start: daySchema,
});
export const habitLogSchema = z.object({
  id,
  habit: id,
  day: daySchema,
  status: z.enum(['Complete', 'Missed', 'Rest', 'Excused']),
  reason: note,
});
const scoreStatus = z.enum(results);
export const scoreSchema = z
  .object({
    id,
    programme: id,
    day: daySchema,
    components: z
      .array(
        z.object({
          id,
          pillar: z.enum(pillarIds),
          label: name,
          points: z.number().min(0).max(100),
          status: scoreStatus,
          fraction: z.number().min(0).max(1),
        }),
      )
      .length(criteria.length),
    note,
    savedAt: z.string(),
    rule: id,
  })
  .refine(
    (row) => new Set(row.components.map((item) => item.id)).size === criteria.length,
    'Each score criterion must appear once.',
  );
export const checkInSchema = z.object({
  id,
  programme: id,
  day: daySchema,
  kind: z.enum(checkInKinds),
  wins: note,
  obstacles: note,
  next: note,
  savedAt: z.string(),
});
export const accountSchema = z
  .object({
    id,
    name,
    type: z.enum(accountTypes),
    opening: z.number().int().min(-1e12).max(1e12),
    provisional: z.boolean(),
    notes: note,
  })
  .refine(
    (row) => !liabilityTypes.includes(row.type) || row.opening <= 0,
    'Enter liability openings as a negative balance.',
  );
export const budgetSchema = z.object({
  carried: uint.optional(),
  id,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  category: name,
  amount: uint,
});
export const goalSchema = z.object({
  id,
  programme: id,
  title: name,
  pillar: z.enum(pillarIds),
  target: z.number().positive().max(1e12),
  current: z.number().min(0).max(1e12),
  monthly: z.number().min(0).max(1e12),
  date: daySchema,
  unit: z.string().max(30),
  notes: note,
});
const studyLevels = ['Subject', 'Chapter', 'Topic', 'Subtopic'] as const;
const safeStudyLink = (url: string) => /^https?:\/\/[^/\s]+(?:[/?#]\S*)?$/i.test(url);

export const businessSchema = z.object({
  id, programme: id, title: name, about: z.string().trim().max(240), earning: z.boolean(),
  icon: z.enum(['cake', 'camera', 'store', 'brush', 'book', 'briefcase', 'food', 'code', 'flower']),
  tone: z.enum(['amber', 'info', 'purple', 'teal', 'gold']),
});
export type BusinessProfile = z.infer<typeof businessSchema>;
export const recordSchema = z.object({
  business: id.optional(),
  id,
  programme: id,
  kind: name,
  day: daySchema,
  title: name,
  fields: z.record(z.string().max(80), z.string().max(10000)),
  updated: z.string(),
  parent: id.optional(),
  links: z.array(id).optional(),
  attachment: z
    .string()
    .regex(/^[a-z0-9-]+\.(jpg|png|webp|pdf)$/)
    .optional(),
  plan: z.object({ task: id, occurrence: daySchema, target: z.number().int().min(0).max(1440) }).optional(),
});
export const reminderRoutes = [
  '/',
  '/plan',
  '/study',
  '/track',
  '/track?pillar=career',
  '/track?pillar=finance',
  '/track?pillar=fitness',
  '/track?pillar=business',
  '/track?pillar=discipline',
  '/insights',
  '/more',
] as const;
export const reminderSchema = z.object({
  id,
  title: name,
  time: timeSchema,
  repeat: z.enum(['Daily', 'Weekly', 'Month end', 'Quarter end', 'Once']),
  weekday: z.number().int().min(0).max(6),
  day: daySchema,
  enabled: z.boolean(),
  route: z.enum(reminderRoutes),
  later: z.number().int().positive().max(8640000000000000).optional(),
});
const weightsSchema = z
  .record(z.string(), z.number().min(0).max(100))
  .refine(
    (weights) =>
      criteria.every((item) => Object.hasOwn(weights, item.id)) &&
      Math.abs(criteria.reduce((sum, item) => sum + weights[item.id], 0) - 100) < 0.0001,
    'Score weights must total 100.',
  );
export const businessDefaults = {
  capital: 0,
  lossLimit: 0,
  weeklyMinutes: 600,
  weights: [20, 20, 15, 15, 10, 10, 5, 5],
};
const businessPlanSchema = z.object({
  capital: uint,
  lossLimit: uint,
  weeklyMinutes: z.number().int().min(1).max(10080),
  weights: z
    .array(z.number().min(0).max(100))
    .length(8)
    .refine(
      (weights) => Math.abs(weights.reduce((sum, value) => sum + value, 0) - 100) < 0.0001,
      'Opportunity weights must total 100.',
    ),
});
export const scheduleSchema = z
  .object({
    id,
    paid: uint.optional(),
    title: name,
    category: name,
    amount: uint.positive(),
    day: daySchema,
    account: id,
    type: z.enum(['Salary', 'Income', 'Expense', 'Subscription', 'Debt repayment', 'Investment contribution']),
    repeat: z.enum(['Monthly', 'Weekly', 'Fortnightly', 'Yearly']),
    anchor: z.number().int().min(1).max(31),
    destination: z.string().max(100),
    essential: z.boolean(),
    end: z.union([z.literal(''), daySchema]),
  })
  .refine((r) => (r.paid ?? 0) < r.amount, 'Paid amount must be below the next payment.')
  .refine((r) => !r.end || r.end >= r.day, 'End date must follow the next payment.');
export type Schedule = z.infer<typeof scheduleSchema>;
export const statementSchema = z
  .object({
    account: id,
    close: daySchema,
    due: daySchema,
    balance: uint,
    minimum: uint,
    limit: uint.positive(),
  })
  .refine((r) => r.minimum <= r.balance && r.due > r.close, 'Check the minimum amount and due date.');
export type Statement = z.infer<typeof statementSchema>;
export const txSchema = z.object({
  time: timeSchema.optional(),
  id,
  day: daySchema,
  type: z.enum(transactionTypes),
  amount: uint.positive(),
  from: z.string(),
  to: z.string(),
  title: name,
  category: name,
  subcategory: z.string().max(120),
  essential: z.boolean(),
  recurring: z.boolean(),
  notes: note,
  payment: z.string().max(120),
  source: z.string().max(600),
  refundOf: id.optional(),
  split: z
    .array(z.object({ category: name, amount: uint.positive() }))
    .min(2)
    .optional(),
  match: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('Bill'), bill: id, day: daySchema, amount: uint.positive() }),
      z.object({
        kind: z.literal('Schedule'),
        prior: scheduleSchema,
        after: scheduleSchema.optional(),
        amount: uint.positive(),
      }),
    ])
    .optional(),
  attachment: z.string().max(100).optional(),
});
const planningSchema = z.object({
  rules: z.array(z.object({ merchant: name, category: name })).optional(),
  funds: z.array(z.object({ id, title: name, target: uint.positive(), saved: uint, day: daySchema })).optional(),
  reconciled: z
    .array(z.object({ account: id, day: daySchema, balance: z.number().int().min(-1e12).max(1e12) }))
    .optional(),
  history: z.array(statementSchema).optional(),
  cancelled: z.array(scheduleSchema.safeExtend({ cancelledOn: daySchema })).optional(),
  schedules: z.array(scheduleSchema).max(500),
  statements: z.array(statementSchema),
  terms: z.array(z.object({ account: id, apr: z.number().int().min(0).max(10000), minimum: uint })),
  bases: z.array(z.object({ account: id, day: daySchema, cost: uint })),
  alert: z.number().int().min(1).max(100),
  notify: z.boolean(),
  time: timeSchema,
});
export type Planning = z.infer<typeof planningSchema>;
export const defaultPlanning: Planning = {
  schedules: [],
  statements: [],
  terms: [],
  bases: [],
  alert: 80,
  notify: false,
  time: '09:00',
};
const duration = z.number().int().min(1).max(1440);
const focusBase = z.object({
  id,
  programme: id,
  title: name,
  pillar: z.enum(pillarIds),
  task: id.optional(),
  original: daySchema.optional(),
  mode: name,
  studyId: id.optional(),
  startedAt: timeSchema.optional(),
  distractions: z.array(name),
  record: id.optional(),
  cycle: uint.max(12).optional(),
  rounds: uint.max(12).optional(),
  short: uint.max(180).optional(),
  long: uint.max(180).optional(),
  work: uint.max(1440),
  rest: uint.max(180),
});
export const prefsDefault = {
  start: '07:00',
  end: '22:00',
  capacity: 480,
  buffer: 10,
  target: 120,
  hidden: [] as string[],
  privacy: false,
  alerts: false,
  focusAlerts: false,
  snooze: 15,
  lead: 10,
};
const prefsSchema = z
  .object({
    offerWeights: z
      .array(uint.max(100))
      .length(5)
      .refine((xs) => xs.reduce((a, b) => a + b, 0) === 100, 'Weights must total 100.')
      .optional(),
    weekend: z
      .object({ start: timeSchema, end: timeSchema, capacity: duration })
      .refine((p) => p.end > p.start, 'Check weekend hours.')
      .optional(),
    order: z.array(name).optional(),
    targets: z.partialRecord(z.enum(pillarIds), duration).optional(),
    backupDay: daySchema.optional(),
    widget: z.boolean().optional(),
    start: timeSchema,
    end: timeSchema,
    capacity: duration,
    buffer: uint.max(180),
    target: duration,
    hidden: z.array(name),
    privacy: z.boolean(),
    alerts: z.boolean(),
    style: z.enum(['Minimal','Balanced','Strict']).optional(),
    morning: timeSchema.optional(),
    evening: timeSchema.optional(),
    streaks: z.boolean().optional(),
    billLead: z.boolean().optional(),
    taskOrder: z.object({ day: daySchema, keys: z.array(z.string()) }).optional(),
    focusAlerts: z.boolean(),
    snooze: duration,
    lead: uint.max(180),
  })
  .refine((p) => p.end > p.start, 'Work must end after it starts.');
export const fitnessGoalSchema = z.object({
  id, programme: id, start: daySchema, end: daySchema.optional(),
  metric: z.enum(['Workout days', 'Minutes', 'Custom']),
  frequency: z.enum(['Every week', 'Every month']),
  target: z.number().int().positive().max(1000000),
  title: name,
  totals: z.record(daySchema, z.number().nonnegative().finite()).optional(),
}).refine(g => !g.end || g.end >= g.start, 'Choose an end date on or after the start date.')
  .refine(g => g.metric !== 'Workout days' || g.target <= (g.frequency === 'Every week' ? 7 : 31), 'Check the number of workout days.');
export type FitnessGoal = z.infer<typeof fitnessGoalSchema>;

export const stateSchema = z.object({
  businesses: z.array(businessSchema).optional(),
  fitnessGoals: z.array(fitnessGoalSchema).optional(),
  daily: dailySchema.optional(),
  version: z.literal(1),
  prefs: prefsSchema.optional(),
  timer: focusBase
    .safeExtend({ since: z.number().int().nonnegative(), elapsed: uint, phase: z.enum(['Work', 'Break']) })
    .optional(),
  sessions: z.array(focusBase.safeExtend({ day: daySchema, minutes: duration, finished: z.iso.datetime() })),
  events: z.array(
    z.object({
      id,
      programme: id,
      task: id,
      original: daySchema,
      day: daySchema,
      at: name,
      action: name,
      planned: uint.optional(),
      timed: z.boolean().optional(),
      reason: note,
      from: note,
      to: note,
    }),
  ),
  routines: z.array(
    z.object({
      id,
      programme: id,
      title: name,
      days: z.array(z.number().int().min(0).max(6)).min(1),
      blocks: z.array(
        z.object({
          title: name,
          time: timeSchema,
          minutes: duration,
          pillar: z.enum(pillarIds),
          priority: z.enum(['High', 'Medium', 'Low']),
          habit: z.string(),
          goal: z.string(),
          fixed: z.boolean(),
        }),
      ),
    }),
  ),
  planning: planningSchema.optional(),
  profile: profileSchema,
  currency,
  active: id,
  programmes: z.array(programmeSchema).min(1),
  tasks: z.array(taskSchema),
  taskLogs: z.record(z.string(), z.enum(statuses)),
  habits: z.array(habitSchema),
  habitLogs: z.array(habitLogSchema),
  scores: z.array(scoreSchema),
  scoreAudit: z.array(scoreSchema),
  rule: id,
  weights: weightsSchema,
  checkIns: z.array(checkInSchema),
  accounts: z.array(accountSchema),
  transactions: z.array(txSchema),
  budgets: z.array(budgetSchema),
  reserve: uint,
  goals: z.array(goalSchema),
  records: z.array(recordSchema),
  reminders: z.array(reminderSchema),
  quietStart: timeSchema,
  quietEnd: timeSchema,
  reminderPermission: z.boolean(),
  businessPlan: businessPlanSchema.default(businessDefaults),
  financePlan: z.object({
    salary: uint,
    living: uint,
    sip: uint,
    reserveMonths: z.number().int().min(1).max(36),
    monthlyRepayment: uint,
    allocation: z
      .array(z.number().min(0).max(100))
      .length(4)
      .refine((values) => values.reduce((sum, value) => sum + value, 0) === 100, 'Allocations must total 100%.'),
  }),
});
export type State = z.infer<typeof stateSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Habit = z.infer<typeof habitSchema>;
export type Score = z.infer<typeof scoreSchema>;
export type Tx = z.infer<typeof txSchema>;
export type Account = z.infer<typeof accountSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type RecordItem = z.infer<typeof recordSchema>;
export type Reminder = z.infer<typeof reminderSchema>;
export type Currency = z.infer<typeof currency>;

const validDates = new Set<string>();
export function validDay(day: string) {
  if (validDates.has(day)) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const value = new Date(day + 'T00:00:00Z');
  if (Number.isNaN(+value) || value.toISOString().slice(0, 10) !== day) return false;
  if (validDates.size >= 512) validDates.clear();
  validDates.add(day);
  return true;
}
const dayFormats = new Map<string, Intl.DateTimeFormat>();
const clocks = new Map<string, Intl.DateTimeFormat>();
export function localClock(zone: string, instant = new Date()) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  return clocks.get(zone)!.format(instant);
}
export function todayKey(zone: string, now = new Date()) {
  const format =
    dayFormats.get(zone) ??
    new Intl.DateTimeFormat('en', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  dayFormats.set(zone, format);
  const parts = Object.fromEntries(format.formatToParts(now).map((part) => [part.type, part.value]));
  return [parts.year, parts.month, parts.day].join('-');
}
export { addDays, diffDays } from './dates.ts';
export const weekday = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay();
export const labelDate = (day: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(day + 'T00:00:00Z').toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' });
export const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
export const unitScale = (code: Currency) => (code === 'JPY' ? 1 : 100);
export function amountMinor(input: string, code: Currency) {
  const value = input.trim();
  if (!(code === 'JPY' ? /^-?\d+$/ : /^-?\d+(\.\d{1,2})?$/).test(value))
    throw new Error('Enter a number with valid currency precision.');
  const [whole, decimals = ''] = value.replace('-', '').split('.');
  const amount =
    (Number(whole) * unitScale(code) + Number(decimals.padEnd(code === 'JPY' ? 0 : 2, '0'))) *
    (value.startsWith('-') ? -1 : 1);
  if (!Number.isSafeInteger(amount) || Math.abs(amount) > 1e12) throw new Error('Enter a smaller amount.');
  return amount;
}
const currencyFormats = new Map<string, Intl.NumberFormat>();
export function formatMoney(value: number, code: Currency) {
  const decimals = value % unitScale(code) ? 2 : 0;
  const key = code + decimals;
  let format = currencyFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals,
    });
    currencyFormats.set(key, format);
  }
  return format.format(value / unitScale(code));
}
export const scoreLabel = (value: number) =>
  value >= 90
    ? 'Exceptional'
    : value >= 80
      ? 'Excellent'
      : value >= 70
        ? 'Satisfactory'
        : value >= 60
          ? 'Needs improvement'
          : 'Corrective action required';

export function officialDay(programme: State['programmes'][number], day: string) {
  return day >= programme.start && day <= programme.end;
}
export function scoreValue(score: Score, pillar?: Pillar) {
  const applicable = score.components.filter(
    (item) =>
      item.points > 0 && item.status !== 'Rest' && item.status !== 'Excused' && (!pillar || item.pillar === pillar),
  );
  const max = applicable.reduce((sum, item) => sum + item.points, 0);
  const reported = applicable.filter((item) => item.status !== 'Unreported');
  const earned = reported.reduce(
    (sum, item) =>
      sum + (item.status === 'Complete' ? item.points : item.status === 'Partial' ? item.points * item.fraction : 0),
    0,
  );
  return {
    percentage: max && reported.length ? Math.round((earned / max) * 1000) / 10 : null,
    reported: reported.length,
    applicable: applicable.length,
  };
}
export function scorePeriod(
  state: Pick<State, 'programmes' | 'active' | 'scores'>,
  start: string,
  through: string,
  pillar?: Pillar,
) {
  const programme = state.programmes.find((item) => item.id === state.active)!;
  const from = start > programme.start ? start : programme.start;
  const end = through < programme.end ? through : programme.end;
  const days = Math.max(0, diffDays(from, end) + 1);
  const values = state.scores
    .filter((row) => row.programme === state.active && row.day >= from && row.day <= end)
    .map((row) => scoreValue(row, pillar).percentage)
    .filter((item): item is number => item !== null);
  return {
    average: values.length ? Math.round((values.reduce((sum, item) => sum + item, 0) / values.length) * 10) / 10 : null,
    count: values.length,
    days,
  };
}
export function scoreStreaks(state: Pick<State, 'active' | 'scores'>, day: string) {
  const rows = state.scores
    .filter((item) => item.programme === state.active && item.day <= day)
    .sort((a, b) => a.day.localeCompare(b.day));
  let last = '',
    count = 0,
    best = 0;
  for (const row of rows) {
    const counted = scoreValue(row).percentage !== null;
    const rest = row.components
      .filter((item) => item.points > 0)
      .every((item) => item.status === 'Rest' || item.status === 'Excused');
    if (!counted && !rest) continue;
    if (last && diffDays(last, row.day) !== 1) count = 0;
    if (counted) count++;
    best = Math.max(best, count);
    last = row.day;
  }
  return { current: last && diffDays(last, day) <= 1 ? count : 0, best };
}
export function taskOccurs(row: Task, day: string) {
  if (row.inbox || row.template || (row.until && day > row.until)) return false;
  if (day < row.day) return false;
  if (row.repeat === 'Monthly')
    return (
      +day.slice(-2) ===
      Math.min(+row.day.slice(-2), new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0)).getUTCDate())
    );
  if (row.repeat === 'Custom') return row.days?.includes(weekday(day)) ?? false;
  if (row.repeat === 'Interval') return diffDays(row.day, day) % (row.interval ?? 1) === 0;
  if (row.repeat === 'Once') return day === row.day;
  if (row.repeat === 'Weekly') return weekday(day) === weekday(row.day);
  if (row.repeat === 'Weekdays') return ![0, 6].includes(weekday(day));
  return true;
}
export type TaskOccurrence = { task: Task; original: string; date: string };
export const occurrenceKey = (task: string, original: string) => task + ':' + original;
export const scheduledDate = (task: Task, original: string) => task.moves?.[original] ?? original;

function occurrencesFor(task: Task, date: string, end: string): TaskOccurrence[] {
  if (task.paused && task.paused <= date) return [];
  const originals = Object.entries(task.moves ?? {})
    .filter(([, destination]) => destination === date)
    .map(([original]) => original);
  if (taskOccurs(task, date) && (task.repeat === 'Once' || date <= end) && scheduledDate(task, date) === date)
    originals.push(date);
  return originals.map((original) => ({ task: project(task, original), original, date }));
}
export const project = (task: Task, original: string) =>
  task.slots?.[original] ? { ...task, ...task.slots[original] } : task;
// Index once-only tasks by day. Recurrence exceptions remain in the series scan.
const dateIndex = new WeakMap<Task[], Map<string, Task[]>>();
function calendarCandidates(tasks: Task[], date: string) {
  let index = dateIndex.get(tasks);
  if (!index) {
    index = new Map();
    for (const t of tasks) {
      if (t.inbox) continue;
      const key = t.repeat === 'Once' && !t.moves ? t.day : 'series';
      const bucket = index.get(key) ?? [];
      bucket.push(t);
      index.set(key, bucket);
    }
    dateIndex.set(tasks, index);
  }
  return [...(index.get(date) ?? []), ...(index.get('series') ?? [])];
}
const calendars = new WeakMap<Task[], Map<string, TaskOccurrence[]>>();
export function planOccurrences(
  state: Pick<State, 'active' | 'programmes' | 'tasks'>,
  date: string,
  programmeId = state.active,
) {
  const end = state.programmes.find((row) => row.id === programmeId)?.end;
  if (!end) return [];
  const key = JSON.stringify([date, programmeId, end]);
  const cache = calendars.get(state.tasks) ?? new Map<string, TaskOccurrence[]>();
  const hit = cache.get(key);
  if (hit) return hit.slice();
  const candidates = Object.isFrozen(state.tasks) ? calendarCandidates(state.tasks, date) : state.tasks;
  const rows = candidates
    .filter((row) => row.programme === programmeId)
    .flatMap((task) => occurrencesFor(task, date, end))
    .sort(
      (a, b) =>
        (a.task.time || '24:00').localeCompare(b.task.time || '24:00') || a.task.title.localeCompare(b.task.title),
    );
  if (Object.isFrozen(state.tasks)) {
    if (cache.size >= 120) cache.clear();
    cache.set(key, rows);
    calendars.set(state.tasks, cache);
  }
  return rows.slice();
}
const activityIndex = new WeakMap<RecordItem[], Map<string, RecordItem[]>>();
export function linkedActivities(state: Pick<State, 'records'>, task: string, original: string) {
  const rows = state.records;
  if (!Object.isFrozen(rows)) return rows.filter((row) => row.plan?.task === task && row.plan.occurrence === original);
  let index = activityIndex.get(rows);
  if (!index) {
    index = new Map();
    for (const row of rows) {
      if (!row.plan) continue;
      const key = occurrenceKey(row.plan.task, row.plan.occurrence);
      const existing = index.get(key);
      if (existing) existing.push(row);
      else index.set(key, [row]);
    }
    activityIndex.set(rows, index);
  }
  return index.get(occurrenceKey(task, original)) ?? [];
}
export function loggedMinutes(records: RecordItem[]) {
  return records.reduce((total, row) => total + (Number(row.fields.Minutes) || 0), 0);
}
export const activityStatus = (minutes: number, target: number): Task['status'] =>
  minutes < target ? 'Partially completed' : 'Completed';
export function taskStatus(state: Pick<State, 'records' | 'taskLogs'>, task: Task, original: string): Task['status'] {
  const manual = state.taskLogs[occurrenceKey(task.id, original)];
  if (manual) return manual;
  const activities = linkedActivities(state, task.id, original);
  return activities[0]?.plan ? activityStatus(loggedMinutes(activities), activities[0].plan.target) : task.status;
}
export const actionableTask = (status: Task['status']) => !['Completed', 'Cancelled', 'Excused'].includes(status);
export const activityKinds = {
  career: 'study',
  finance: 'financeSessions',
  fitness: 'workoutSessions',
  business: 'businessSessions',
  discipline: 'focus',
} as const;

export function savePlannedActivity(
  state: State,
  taskId: string,
  original: string,
  minutes: number,
  loggedDay: string,
) {
  const task = state.tasks.find((row) => row.id === taskId && row.programme === state.active);
  if (!task || !validDay(original) || (!taskOccurs(task, original) && !task.moves?.[original]))
    throw new Error('This planned task is no longer available.');
  const key = occurrenceKey(taskId, original);
  const activities = linkedActivities(state, taskId, original);
  const previous = activities.find((row) => row.day === loggedDay);
  const status = taskStatus(state, task, original);
  if (status === 'Cancelled' || status === 'Excused') throw new Error('Reopen the task before logging time.');
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error('Enter 1 to 1,440 whole minutes.');
  const activity = recordSchema.parse({
    parent: task.sourceRecord,
    ...previous,
    id: previous?.id ?? uid(),
    programme: task.programme,
    kind: activities[0]?.kind ?? activityKinds[task.pillar],
    title: previous?.title ?? task.title,
    day: previous?.day ?? loggedDay,
    fields: { ...previous?.fields, Minutes: String(minutes) },
    updated: new Date().toISOString(),
    plan: {
      task: taskId,
      occurrence: original,
      target: activities[0]?.plan?.target ?? plannedMinutes(project(task, original)),
    },
  });
  const taskLogs = { ...state.taskLogs };
  delete taskLogs[key];
  return {
    ...state,
    taskLogs,
    records: previous
      ? state.records.map((row) => (row.id === previous.id ? activity : row))
      : [activity, ...state.records],
  };
}

export function minuteIndex(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}
export function overlaps(a: Task, b: Task) {
  if (!a.time || !b.time) return false;
  const startA = minuteIndex(a.time),
    startB = minuteIndex(b.time);
  const endA = a.end ? minuteIndex(a.end) : startA + (a.minutes || 25);
  const endB = b.end ? minuteIndex(b.end) : startB + (b.minutes || 25);
  return startA < endB && startB < endA;
}
const occupiesTime = (status: Task['status']) => !['Cancelled', 'Deferred', 'Excused'].includes(status);

export function movePlannedTask(
  state: State,
  taskId: string,
  original: string,
  expected: string,
  destination: string,
  undo = false,
  time?: string,
  reason = '',
) {
  const task = state.tasks.find((row) => row.id === taskId && row.programme === state.active);
  if (!task || scheduledDate(task, original) !== expected || (!taskOccurs(task, original) && !task.moves?.[original]))
    throw new Error('The schedule changed. Open the task again.');
  if (!actionableTask(taskStatus(state, task, original)) && !undo)
    throw new Error('Only unfinished tasks can be moved.');
  const prev = project(task, original);
  if (task.fixed && !undo) throw new Error('Change this task to flexible before moving.');
  if (!validDay(destination) || (destination === expected && (time ?? prev.time) === prev.time))
    throw new Error('Choose a different date or time.');
  const slot =
    undo && time === task.time && prev.minutes === task.minutes
      ? { time: task.time, end: task.end, minutes: task.minutes }
      : atTime(prev, time ?? prev.time);
  const slots = { ...task.slots };
  if (slot.time === task.time && slot.minutes === task.minutes && slot.end === task.end) delete slots[original];
  else slots[original] = slot;
  const clash = planOccurrences(state, destination, task.programme).find(
    (row) =>
      !(row.task.id === taskId && row.original === original) &&
      occupiesTime(taskStatus(state, row.task, row.original)) &&
      overlaps({ ...task, ...slot }, row.task),
  );
  if (clash && !undo) throw new Error('This time overlaps with ' + clash.task.title + '. Choose another date.');
  const moves = { ...task.moves };
  if (destination === original) delete moves[original];
  else moves[original] = destination;
  return taskEvent(
    { ...state, tasks: state.tasks.map((row) => (row.id === taskId ? { ...row, moves, slots, snooze: row.snooze?.original === original ? undefined : row.snooze } : row)) },
    task,
    original,
    undo ? 'Undo' : 'Move',
    reason,
    expected + ' ' + prev.time,
    destination + ' ' + slot.time,
  );
}
export const clockTime = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const plannedMinutes = (t: Task) => (t.end ? span(t) : t.minutes);
export const span = (t: Task) => (t.end ? minuteIndex(t.end) - minuteIndex(t.time) : Math.max(1, t.minutes));
export function atTime(t: Task, time: string) {
  if (time && (!timeSchema.safeParse(time).success || minuteIndex(time) + span(t) > 1439))
    throw new Error('Choose a time that fits before midnight.');
  return {
    time,
    end: time && t.end ? clockTime(minuteIndex(time) + span(t)) : '',
    minutes: !time && t.end ? span(t) : t.minutes,
  };
}
export function taskEvent(s: State, t: Task, original: string, action: string, reason = '', from = '', to = ''): State {
  return {
    ...s,
    events: [
      ...s.events,
      {
        id: uid(),
        programme: t.programme,
        task: t.id,
        original,
        day: todayKey(s.profile.zone),
        at: new Date().toISOString(),
        action,
        planned: plannedMinutes(project(t, original)),
        timed: !!project(t, original).time,
        reason,
        from,
        to,
      },
    ],
  };
}
export function findOverlap(state: State, task: Task) {
  if (!task.time && !task.slots) return;
  const end = state.programmes.find((p) => p.id === task.programme)!.end;
  const dates = new Set([...Object.values(task.moves ?? {}), task.day]);
  const start = state.programmes.find((p) => p.id === task.programme)!.start;
  if (task.repeat !== 'Once')
    for (let d = task.day < start ? start : task.day; d <= end; d = addDays(d, 1)) dates.add(d);
  for (const d of dates) {
    const candidates = occurrencesFor(task, d, end).filter(
      (x) => x.task.time && occupiesTime(taskStatus(state, x.task, x.original)),
    );
    if (!candidates.length) continue;
    const others = planOccurrences(state, d, task.programme);
    for (const x of candidates) {
      const hit = others.find(
        (y) => y.task.id !== task.id && overlaps(x.task, y.task) && occupiesTime(taskStatus(state, y.task, y.original)),
      );
      if (hit) return hit.task;
    }
  }
}
export const expenseTypes = ['Expense', 'Card purchase', 'Loan interest'] as const;
export const isExpense = (type: Tx['type']) => (expenseTypes as readonly string[]).includes(type);
export function postings(tx: Tx): [string, number][] {
  if (tx.type === 'Income' || tx.type === 'Value gain') return [[tx.to, tx.amount]];
  if (isExpense(tx.type) || tx.type === 'Value loss') return [[tx.from, -tx.amount]];
  return [
    [tx.from, -tx.amount],
    [tx.to, tx.amount],
  ];
}
export function balances(state: Pick<State, 'accounts' | 'transactions'>, day?: string) {
  const result = Object.fromEntries(state.accounts.map((account) => [account.id, account.opening]));
  for (const tx of state.transactions)
    if (!day || tx.day <= day)
      for (const [account, amount] of postings(tx)) {
        if (Object.hasOwn(result, account)) result[account] += amount;
      }
  return result;
}
export function netWorth(state: Pick<State, 'accounts' | 'transactions'>, day?: string) {
  return Object.values(balances(state, day)).reduce((sum, value) => sum + value, 0);
}
export function expenseParts(tx: Tx) {
  return tx.refundOf
    ? [{ category: tx.category, amount: -tx.amount }]
    : isExpense(tx.type)
      ? (tx.split ?? [{ category: tx.category, amount: tx.amount }])
      : [];
}
export function cashFlow(state: Pick<State, 'transactions'>, start: string, end: string) {
  const categories: Record<string, number> = Object.create(null);
  let income = 0,
    expenses = 0,
    investments = 0,
    debtPaid = 0;
  for (const tx of state.transactions)
    if (tx.day >= start && tx.day <= end) {
      if (tx.type === 'Income' && !tx.refundOf) income += tx.amount;
      for (const part of expenseParts(tx)) {
        expenses += part.amount;
        categories[part.category] = (categories[part.category] ?? 0) + part.amount;
      }
      if (tx.type === 'Investment contribution') investments += tx.amount;
      if (tx.type === 'Debt repayment') debtPaid += tx.amount;
    }
  return {
    income,
    expenses,
    categories,
    investments,
    debtPaid,
    savingsRate: income ? ((income - expenses) / income) * 100 : null,
  };
}

const liquidTypes = ['Bank', 'Cash', 'Savings', 'Emergency fund', 'Business', 'Other asset'];
const investmentTypes = ['Investment', 'EPF'];
export function accountOptions(kind: Tx['type'], refund=false): { from: string[]; to: string[] } {
  switch (kind) {
    case 'Expense': return {from:liquidTypes,to:[]};
    case 'Income': return {from:[],to:refund?[...liquidTypes,'Credit card']:liquidTypes};
    case 'Transfer': return {from:liquidTypes,to:liquidTypes};
    case 'Card purchase': return {from:['Credit card'],to:[]};
    case 'Card repayment': return {from:liquidTypes,to:['Credit card']};
    case 'Debt repayment': return {from:liquidTypes,to:['Loan','Other liability']};
    case 'Loan interest': return {from:[...liquidTypes,'Loan'],to:[]};
    case 'Investment contribution': return {from:liquidTypes,to:investmentTypes};
    case 'Value gain': return {from:[],to:investmentTypes};
    case 'Value loss': return {from:investmentTypes,to:[]};
  }
}
function assertTransactionAccounts(accounts: State['accounts'] | Map<string, Account>, tx: Tx) {
  const options=accountOptions(tx.type,!!tx.refundOf);
  const fits=(id:string, types:string[])=>{
    if(!types.length)return !id;
    const a=accounts instanceof Map?accounts.get(id):accounts.find(row=>row.id===id);
    return a && types.includes(a.type);
  };
  if(tx.from===tx.to || !fits(tx.from,options.from) || !fits(tx.to,options.to))
    throw new Error('Choose valid accounts for this transaction type.');
}
function assertRepayment(tx: Tx, before: Record<string, number>) {
  if (tx.amount > -(before[tx.to] ?? 0)) throw new Error('Repayment exceeds the outstanding balance on that date.');
  if (tx.amount > (before[tx.from] ?? 0)) throw new Error('The paying account has insufficient funds on that date.');
}
export function validateTransaction(
  state: Pick<State, 'accounts' | 'transactions' | 'reserve' | 'records' | 'planning'>,
  tx: Tx,
  enforceReserve = true,
) {
  assertTransactionAccounts(state.accounts, tx);
  if (tx.type === 'Debt repayment' || tx.type === 'Card repayment') {
    const order = state.transactions.findIndex((row) => row.id === tx.id);
    const previous = state.transactions.filter(
      (row, i) => row.day < tx.day || (row.day === tx.day && (order < 0 || i < order)),
    );
    const before = balances({ ...state, transactions: previous });
    assertRepayment(tx, before);
    const personalCash = state.accounts.reduce(
      (sum, account) => (personal(account.type) ? sum + before[account.id] : sum),
      0,
    );
    const paidFromCash = personal(state.accounts.find((a) => a.id === tx.from)!.type);
    const window = cashWindow(
      {
        ...state,
        transactions: [...previous, tx, ...state.transactions.filter((row) => row.id !== tx.id && row.day > tx.day)],
      },
      tx.day,
    );
    if (window.invalid && enforceReserve)
      throw new Error('Check unpaid bill amounts and overdue schedules before repaying.');
    const shortfall =
      state.reserve +
      (state.planning?.funds?.reduce((n, x) => n + x.saved, 0) ?? 0) +
      window.essential -
      personalCash +
      (paidFromCash ? tx.amount : 0);
    if (shortfall > 0 && enforceReserve && tx.type === 'Debt repayment') {
      throw new Error('This repayment would leave less than your protected reserve and essential payments.');
    }
    return Math.max(0, shortfall);
  }
  return 0;
}

export function validateState(input: unknown) {
  return checkRelations(
    stateSchema.parse(
      input && typeof input === 'object' ? { sessions: [], events: [], routines: [], ...input } : input,
    ),
  );
}

// Persisted state is immutable so a failed mutation cannot modify a cached row.
export function immutable<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    if (Array.isArray(value)) {
      for (const child of value) immutable(child);
    } else {
      for (const child of Object.values(value)) immutable(child);
    }
    Object.freeze(value);
  }
  return value;
}

// Called only with a previously validated, frozen snapshot. Parse new rows,
// then recheck the relationships affected by the changed collections.
export function validateUpdate(before: State, input: State) {
  if (!Object.isFrozen(before)) throw new Error('Expected an immutable workspace.');
  const next = { ...before };
  let recordDelta: RecordItem[] | undefined;
  for (const key of Object.keys(stateSchema.shape) as (keyof State)[]) {
    const incoming = input[key];
    if (before[key] === incoming) continue;
    const schema = stateSchema.shape[key];
    if (schema instanceof z.ZodArray && Array.isArray(incoming)) {
      const old = new Set<object>(before[key] as object[]);
      const changed: RecordItem[] = [];
      const rows = incoming.map((row) => {
        if (key === 'records' ? old.delete(row) : old.has(row)) return row;
        const parsed = schema.element.parse(row);
        if (key === 'records') changed.push(parsed as RecordItem);
        return parsed;
      });
      // Include old versions and deletions so changing a kind or removing a link also invalidates its checks.
      if (key === 'records') recordDelta = changed.concat(Array.from(old) as RecordItem[]);
      if (key === 'scoreAudit' && before.scoreAudit.some((item, i) => rows[i] !== item)) {
        throw new Error('Existing audit revisions are immutable.');
      }
      Object.assign(next, { [key]: rows });
    } else Object.assign(next, { [key]: schema.parse(incoming) });
  }
  return immutable(checkRelations(next, before, recordDelta));
}

function checkRelations(value: State, before?: State, recordDelta?: RecordItem[]) {
  const recordsChanged = value.records !== before?.records;
  const changed = recordDelta ?? value.records;
  // Existing references cannot point at a newly added, unique ID. Edits and removals need the graph.
  const standaloneAdds = recordDelta && before && value.records.length === before.records.length + changed.length &&
    changed.every(r => r.kind === 'businessMoney' && !r.parent && !r.links?.length && !r.plan);
  const checkGraph = (recordsChanged && !standaloneAdds) || value.tasks !== before?.tasks ||
    (value.timer?.studyId && value.timer !== before?.timer);
  const byId = new Map<string, RecordItem>();
  if (checkGraph) {
    for (const row of value.records) byId.set(row.id, row);
    if (byId.size !== value.records.length) throw new Error('Duplicate record identifier.');
  }
  for (const key of [
    'sessions',
    'events',
    'routines',
    'programmes',
    'tasks',
    'habits',
    'habitLogs',
    'scores',
    'accounts',
    'transactions',
    'budgets',
    'goals',
    'records',
    'reminders',
    'checkIns',
  ] as const) {
    const list = value[key];
    if (list === before?.[key] || (key === 'records' && checkGraph)) continue;
    const ids = new Set<string>();
    for (const row of list) {
      if (ids.has(row.id)) throw new Error('Duplicate record identifier.');
      ids.add(row.id);
    }
  }
  const programmeIds = new Set(value.programmes.map((row) => row.id));
  if (value.businesses !== before?.businesses || recordsChanged || value.programmes !== before?.programmes) {
    const owners = new Map<string, string>();
    const names = new Set<string>();
    for (const profile of value.businesses ?? []) {
      const key = JSON.stringify([profile.programme, profile.title.toLowerCase()]);
      if (!programmeIds.has(profile.programme) || owners.has(profile.id)) throw Error('Invalid business profile.');
      if (names.has(key)) throw Error('Choose a different business name.');
      owners.set(profile.id, profile.programme);
      names.add(key);
    }
    const ownersUnchanged = before && value.businesses === before.businesses && value.programmes === before.programmes;
    for (const r of ownersUnchanged ? changed : value.records) {
      if (r.business && (r.kind !== 'businessMoney' || owners.get(r.business) !== r.programme))
        throw Error('Choose a business in this programme.');
    }
  }
  if (value.fitnessGoals && (value.fitnessGoals !== before?.fitnessGoals || value.programmes !== before?.programmes)) {
    if (new Set(value.fitnessGoals.map(g=>g.id)).size !== value.fitnessGoals.length ||
        value.fitnessGoals.some(g => !programmeIds.has(g.programme))) throw Error('Invalid fitness goal.');
  }
  if (!programmeIds.has(value.active)) throw new Error('The active programme is missing.');
  for (const key of [
    'sessions',
    'events',
    'routines',
    'tasks',
    'habits',
    'scores',
    'scoreAudit',
    'goals',
    'records',
    'checkIns',
  ] as const) {
    if (value.programmes === before?.programmes && value[key] === before[key]) continue;
    for (const row of key === 'records' && value.programmes === before?.programmes ? changed : value[key]) {
      if (!programmeIds.has(row.programme)) throw new Error('A record references a missing programme.');
    }
  }
  if (value.tasks !== before?.tasks || value.timer !== before?.timer || value.programmes !== before?.programmes) {
    const tasks = new Map(value.tasks.map((t) => [t.id, t]));
    const done = new Set<string>(),
      path = new Set<string>();
    function visit(t: Task) {
      if (done.has(t.id)) return;
      if (path.has(t.id)) throw new Error('Circular task dependency.');
      path.add(t.id);
      for (const key of [...(t.prerequisites ?? []), ...(t.blockedBy ? [t.blockedBy] : [])]) {
        const next = tasks.get(key);
        if (!next || next.programme !== t.programme) throw new Error('Remove the linked dependency first.');
        visit(next);
      }
      path.delete(t.id);
      done.add(t.id);
    }
    value.tasks.forEach(visit);
    const timer = value.timer;
    if (
      timer &&
      (!programmeIds.has(timer.programme) ||
        (timer.task && (!timer.original || tasks.get(timer.task)?.programme !== timer.programme)))
    )
      throw new Error('Finish or discard the linked timer first.');
  }
  if (value.planning && (value.planning !== before?.planning || value.accounts !== before.accounts)) {
    const { schedules, statements, terms, bases } = value.planning;
    const archived = value.planning.history ?? [];
    if (
      new Set([...statements, ...archived].map((r) => JSON.stringify([r.account, r.close]))).size !==
      statements.length + archived.length
    )
      throw new Error('Duplicate card statement date.');
    const accounts = new Map(value.accounts.map((a) => [a.id, a.type]));
    const matches = (key: string, types: string[]) => types.includes(accounts.get(key) ?? '');
    if (
      new Set(schedules.map((s) => s.id)).size !== schedules.length ||
      [statements, terms, bases].some((list) => new Set(list.map((r) => r.account)).size !== list.length)
    )
      throw new Error('Duplicate finance settings.');
    if (
      value.planning.reconciled?.some((x) => !accounts.has(x.account)) ||
      schedules.some(
        (s) =>
          !personal(accounts.get(s.account) ?? '') ||
          (s.type === 'Debt repayment'
            ? !matches(s.destination, ['Loan', 'Other liability'])
            : s.type === 'Investment contribution'
              ? !matches(s.destination, ['Investment', 'EPF'])
              : !!s.destination),
      ) ||
      [...statements, ...(value.planning.history ?? [])].some((r) => !matches(r.account, ['Credit card'])) ||
      terms.some((r) => !matches(r.account, ['Credit card', 'Loan', 'Other liability'])) ||
      bases.some((r) => !matches(r.account, ['Investment', 'EPF']))
    )
      throw new Error('Check the accounts linked to schedules, cards, debts and investments.');
  }
  if (recordsChanged || value.currency !== before?.currency) {
    const moneyRows = value.currency === before?.currency ? changed : value.records;
    // Payments and invoices share a balance. A standalone receipt or expense has no such dependency.
    const linked = recordDelta && moneyRows.some(r => r.kind === 'businessMoney' && (r.parent || r.fields.Type === 'Invoice'));
    businessLedger(linked ? value.records : moneyRows, value.currency);
    for (const r of moneyRows) {
      if ((r.kind === 'bills' && r.fields['Paid (minor units)']) || r.kind === 'experiments')
        validateRecordMoney(r.kind, r.fields, value.currency);
      if (r.kind === 'dsa' && r.fields['Solved on'] && !validDay(r.fields['Solved on'])) throw Error('Invalid solve date.');
    }
  }
  if (value.tasks !== before?.tasks || value.goals !== before?.goals) {
    const goals = new Map(value.goals.map((x) => [x.id, x.programme]));
    for (const task of value.tasks)
      if (task.goalId && goals.get(task.goalId) !== task.programme) throw Error('Choose a goal in this programme.');
  }
  if (checkGraph) {
    const timer = value.timer;
    if (timer?.studyId) {
      const node = byId.get(timer.studyId);
      if (node?.kind !== 'syllabus' || node.programme !== timer.programme || timer.pillar !== 'career' || timer.task)
        throw Error('Finish the study timer first.');
    }
    const settings = new Set<string>();
    const requiredParents: Record<string, string[]> = {
      chapter: ['courses'],
      attempt: ['question', 'dsa'],
      assessment: ['skills'],
      ticket: ['projects'],
      round: ['applications'],
    };
    const seenTopics = new Set<string>(),
      path = new Set<string>();
    function visitTopic(id: string) {
      if (seenTopics.has(id)) return;
      if (path.has(id)) throw Error('Circular roadmap prerequisite.');
      const r = byId.get(id);
      if (r?.kind !== 'topic') return;
      path.add(id);
      r.links?.forEach(visitTopic);
      path.delete(id);
      seenTopics.add(id);
    }
    for (const r of value.records) {
      if (r.kind === 'topic') visitTopic(r.id);
      if (r.kind === 'study' && byId.get(r.parent ?? '')?.kind === 'syllabus') {
        if (!Number.isInteger(+r.fields.Minutes) || +r.fields.Minutes < 1 || +r.fields.Minutes > 1440)
          throw Error('Enter 1 to 1,440 whole minutes.');
        if (r.fields.Time) timeSchema.parse(r.fields.Time);
      }
      if (studyKinds.includes(r.kind)) {
        const f = r.fields, parent = byId.get(r.parent ?? '');
        const whole = (n: string, max: number, min = 1) => Number.isInteger(+n) && +n >= min && +n <= max;
        if (r.kind === 'studyPrefs') {
          if (settings.has(r.programme) || !whole(f.Target, 1440)) throw Error('Choose a daily target of 1–1440 minutes.');
          settings.add(r.programme);
          for (const key of ['Session','Revision','Exam']) if (f[key]) timeSchema.parse(f[key]);
        } else if (r.kind === 'syllabus') {
          const level = studyLevels.findIndex(x => x === f.Level);
          if (level < 0 || (level === 0 ? !!r.parent : parent?.kind !== 'syllabus' ||
            !(studyLevels[level-1] === parent.fields.Level || (level === 2 && parent.fields.Level === 'Subject'))))
            throw Error('Choose a valid subject, chapter or topic.');
          if (!whole(f.Estimate, 1000000)) throw Error('Enter a positive estimate in whole minutes.');
          if (f.Deadline && (level || !validDay(f.Deadline) || !whole(f.Capacity,1440)))
            throw Error('Check the deadline and daily availability.');
        } else {
          if (parent?.kind !== 'syllabus') throw Error('Choose a subject or topic.');
          if (r.kind === 'studyCard' && (!f.Answer?.trim() || !f.Due)) throw Error('Add an answer and review date.');
          if (r.kind === 'mockTest' && (!whole(f.Total, 100000) || !f.Correct?.trim() || !whole(f.Correct,+f.Total,0)))
            throw Error('Enter correct answers from zero up to the number of questions.');
          if (r.kind === 'studyNote' && f.Link && !safeStudyLink(f.Link)) throw Error('Use an http or https link.');
        }
        if ((f.Done && !validDay(f.Done)) || (f.Due && !validDay(f.Due)) || (f.Stage && !whole(f.Stage,4,0))) throw Error('Check the review schedule.');
      }
      if (
        Object.hasOwn(requiredParents, r.kind) &&
        !requiredParents[r.kind].includes(byId.get(r.parent ?? '')?.kind ?? '')
      )
        throw Error('Choose a compatible learning record.');
      if (r.parent === r.id || r.links?.includes(r.id)) throw Error('A record cannot link to itself.');
      if (
        (r.parent && byId.get(r.parent)?.programme !== r.programme) ||
        r.links?.some((id) => byId.get(id)?.programme !== r.programme)
      )
        throw new Error('This record is linked. Remove its linked items first.');
      if (['attempt', 'assessment', 'round', 'chapter', 'topic', 'ticket', 'question', 'role'].includes(r.kind))
        validateFields(r.kind as ModuleKey, r.fields);
    }
    for (const t of value.tasks)
      if (t.sourceRecord && byId.get(t.sourceRecord)?.programme !== t.programme)
        throw new Error('Remove linked planner tasks first.');
  }
  if (value.transactions !== before?.transactions || (recordsChanged && changed.some(r => r.kind === 'bills'))) {
    const txs = new Map<string, Tx>();
    if (value.transactions.some(t => t.refundOf)) for (const t of value.transactions) txs.set(t.id, t);
    const refunded = new Map<string, number>();
    const refundedParts = new Map<string, number>();
    const bills = new Map(
      value.records.filter((r) => r.kind === 'bills').map((r) => [r.id, Number(r.fields['Paid (minor units)'] || 0)]),
    );
    for (const t of value.transactions) {
      if (t.match && t.match.amount !== t.amount) throw new Error('Undo the payment match first.');
      if (t.match?.kind === 'Schedule') {
        const { prior, after } = t.match;
        const expected = prior.type === 'Salary' ? 'Income' : prior.type === 'Subscription' ? 'Expense' : prior.type;
        if (
          t.type !== expected ||
          (after && after.id !== prior.id) ||
          (expected === 'Income' ? t.to !== prior.account : t.from !== prior.account || t.to !== prior.destination)
        )
          throw Error('Check the linked schedule.');
      }
      if (t.match?.kind === 'Bill') {
        if (!['Expense', 'Card purchase'].includes(t.type)) throw Error('A bill match needs a purchase.');
        const balance = (bills.get(t.match.bill) ?? -1) - t.amount;
        if (balance < 0) throw new Error('Undo linked payments before changing this bill.');
        bills.set(t.match.bill, balance);
      }
      if (t.split && (!isExpense(t.type) || t.split.reduce((a, r) => a + r.amount, 0) !== t.amount))
        throw new Error('Split amounts must equal the original expense.');
      if (t.refundOf) {
        const original = txs.get(t.refundOf);
        const total = (refunded.get(t.refundOf) ?? 0) + t.amount;
        if (
          !original ||
          !['Expense', 'Card purchase'].includes(original.type) ||
          t.type !== 'Income' ||
          t.match ||
          t.to !== original.from ||
          t.day < original.day ||
          total > original.amount
        )
          throw new Error('Check the original purchase, date and remaining refundable amount.');
        const key = JSON.stringify([t.refundOf, t.category]);
        const part = (refundedParts.get(key) ?? 0) + t.amount;
        const limit = expenseParts(original)
          .filter((r) => r.category === t.category)
          .reduce((n, x) => n + x.amount, 0);
        if (part > limit)
          throw Error('Apply the refund to the original category, up to the remaining amount for that category.');
        refundedParts.set(key, part);
        refunded.set(t.refundOf, total);
      }
    }
  }
  if (value.timer && value.timer.since > 8640000000000000) throw new Error('Invalid focus timer timestamp.');
  if (value.scores !== before?.scores || value.programmes !== before.programmes) checkScores(value);
  if (value.tasks !== before?.tasks || value.taskLogs !== before.taskLogs || (recordsChanged && changed.some(r => r.plan))) {
    checkOccurrences(value, before);
  }
  if (value.habitLogs !== before?.habitLogs || value.habits !== before.habits) {
    const ids = new Set(value.habits.map((h) => h.id));
    for (const link of value.habitLogs)
      if (!ids.has(link.habit)) throw new Error('A habit log references a missing habit.');
  }
  if (value.transactions !== before?.transactions || value.accounts !== before.accounts) checkLedger(value, before);
  return value;
}

function checkScores(value: State) {
  const scoreKeys = new Set<string>();
  for (const score of value.scores) {
    const key = JSON.stringify([score.programme, score.day]);
    const programme = value.programmes.find((row) => row.id === score.programme)!;
    if (scoreKeys.has(key)) throw new Error('A date has more than one official score.');
    if (!officialDay(programme, score.day)) throw new Error('An official score falls outside its programme dates.');
    scoreKeys.add(key);
  }
}

function checkOccurrences(value: State, before?: State) {
  const tasks = new Map(value.tasks.map((row) => [row.id, row.programme]));
  for (const key of Object.keys(value.taskLogs)) {
    const separator = key.lastIndexOf(':');
    if (separator < 1 || !tasks.has(key.slice(0, separator)) || !validDay(key.slice(separator + 1)))
      throw new Error('A task occurrence is invalid.');
  }
  if (value.records === before?.records && value.tasks === before.tasks) return;
  const activityKeys = new Set<string>();
  const targets = new Map<string, number>();
  for (const record of value.records) {
    if (!record.plan) continue;
    const occurrence = occurrenceKey(record.plan.task, record.plan.occurrence);
    const key = occurrence + ':' + record.day;
    const minutes = Number(record.fields.Minutes);
    if (
      activityKeys.has(key) ||
      (targets.has(occurrence) && targets.get(occurrence) !== record.plan.target) ||
      tasks.get(record.plan.task) !== record.programme ||
      !Object.values(activityKinds).some((kind) => kind === record.kind) ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 1440
    ) {
      throw new Error('A linked activity is invalid or duplicated.');
    }
    activityKeys.add(key);
    targets.set(occurrence, record.plan.target);
  }
}

type LedgerEnd = { accounts: Account[]; day: string; balances: Record<string, number> };
const ledgerEnds = new WeakMap<Tx[], LedgerEnd>();

function checkLedger(value: State, before?: State) {
  const accounts = new Map(value.accounts.map((row) => [row.id, row]));
  const previous = before?.transactions;
  const end = previous && ledgerEnds.get(previous);
  // Only a chronological append can reuse prior validated balances. Replay
  // historical edits, removals and changes to account openings in full.
  const append =
    end &&
    end.accounts === value.accounts &&
    previous &&
    previous.length < value.transactions.length &&
    previous.every((row, i) => row === value.transactions[i]) &&
    value.transactions.slice(previous.length).every((row) => row.day >= end.day);
  const running = append
    ? { ...end.balances }
    : Object.fromEntries(value.accounts.map((account) => [account.id, account.opening]));
  const ordered = value.transactions.slice(append ? previous.length : 0).sort((a, b) => a.day.localeCompare(b.day));
  for (const tx of ordered) {
    const from = tx.from && !accounts.has(tx.from);
    const to = tx.to && !accounts.has(tx.to);
    if (from || to || (!tx.from && !tx.to)) throw new Error('A transaction references a missing account.');
    assertTransactionAccounts(accounts, tx);
    if (tx.type === 'Debt repayment' || tx.type === 'Card repayment') assertRepayment(tx, running);
    for (const [account, amount] of postings(tx)) {
      running[account] += amount;
      if (!Number.isSafeInteger(running[account])) throw new Error('An account balance exceeds the supported range.');
    }
  }
  ledgerEnds.set(value.transactions, {
    accounts: value.accounts,
    day: ordered[ordered.length - 1]?.day ?? '',
    balances: running,
  });
}

// The external file limit must never prevent opening a committed workspace.
export function readWorkspace(raw: string) {
  return validateState(JSON.parse(raw));
}

export function businessLedger(records: RecordItem[], currency: Currency) {
  const rows = records.filter((r) => r.kind === 'businessMoney');
  const due = new Map<string, number>();
  const amount = (r: RecordItem) => amountMinor(r.fields.Amount?.trim() || '0', currency);
  let revenue = 0, expenses = 0, unverified = false;
  const owners = new Map<string, string | undefined>();
  for (const r of rows) if (r.fields.Type === 'Invoice') {
    due.set(r.id, amount(r));
    owners.set(r.id, r.business);
  }
  for (const r of rows) {
    const n = amount(r), type = r.fields.Type;
    if (n < 0) throw Error('Business amounts cannot be negative.');
    if (r.parent && (type !== 'Revenue' || !due.has(r.parent) || !n)) throw Error('Choose an invoice and a positive payment.');
    if (r.parent && owners.get(r.parent) !== r.business) throw Error('Choose an invoice from the same business.');
    if (type === 'Expense') expenses += n;
    if (type !== 'Revenue') continue;
    if (r.fields.Verification !== 'Verified') { unverified = true; continue; }
    revenue += n;
    if (r.parent) {
      const left = due.get(r.parent)! - n;
      if (left < 0) throw Error('Payments exceed the invoice amount.');
      due.set(r.parent, left);
    }
  }
  return { revenue, expenses, unverified, due, outstanding: [...due.values()].reduce((a, b) => a + b, 0) };
}
export function validateRecordMoney(kind: string, fields: Record<string, string>, currency: Currency) {
  if (kind === 'bills') {
    const value = fields['Amount (minor units)'];
    const paid = Number(fields['Paid (minor units)'] || 0);
    if (!Number.isSafeInteger(paid) || paid < 0 || paid > Number(value)) throw new Error('Check the paid amount.');
    if (!value || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
      throw new Error('Enter a whole bill amount in minor units.');
    }
  }
  const keys = kind === 'businessMoney' ? ['Amount'] : kind === 'experiments' ? ['Cost', 'Realised revenue'] : [];
  for (const key of keys) if (fields[key]?.trim()) amountMinor(fields[key], currency);
}

export function parseBackup(raw: string, limit = 20_000_000) {
  if (raw.length > limit) throw new Error('The backup file exceeds ' + limit / 1e6 + ' MB.');
  const data = readWorkspace(raw);
  for (const { kind, fields } of data.records) {
    if (!Object.hasOwn(modules, kind)) throw new Error('Unknown record type ' + kind);
    validateFields(kind as ModuleKey, fields);
    validateRecordMoney(kind, fields, data.currency);
  }
  return data;
}

export function habitHistory(state: Pick<State, 'habitLogs'>, habit: Habit, end: string, days = 28) {
  const logs = new Map(state.habitLogs.filter((row) => row.habit === habit.id).map((row) => [row.day, row.status]));
  const history = Array.from({ length: days }, (_, i) => addDays(end, i - days + 1)).map((day) => ({
    day,
    status: logs.get(day) ?? (day >= habit.start && habit.weekdays.includes(weekday(day)) ? 'Unreported' : 'Rest'),
  }));
  let current = 0;
  for (const row of [...history].reverse()) {
    if (row.day === end && row.status === 'Unreported') continue;
    if (row.status === 'Rest' || row.status === 'Excused') continue;
    if (row.status !== 'Complete') break;
    current++;
  }
  return { current, history };
}
