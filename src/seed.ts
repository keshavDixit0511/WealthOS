import { businessDefaults, criteria, checkInKinds, type State, type RecordItem, type Pillar } from './domain.ts';

const programme = 'transformation-2027';
const start = '2027-01-01';
const end = '2027-12-31';
const put = (kind: string, title: string, fields: RecordItem['fields'], day = start): RecordItem => ({
  kind, id: kind + '-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, fields, day, programme, updated: '2026-12-01T00:00:00Z',
});
const learning = [
  'DSA fundamentals, SQL, Java revision', 'Collections, generics, streams, advanced DSA', 'Multithreading, concurrency, JVM internals',
  'Spring Boot, REST APIs, backend architecture', 'Spring Security, JPA, Hibernate, testing', 'Backend project development and intermediate DSA',
  'Microservices, Kafka, Redis, distributed systems', 'Docker, Kubernetes, AWS, deployment', 'Low-level design, SOLID, design patterns',
  'High-level system design, scalability', 'Mock interviews, referrals and applications', 'Interviews, negotiation and transition',
];
const weeks = [
  ['Arrays, Java fundamentals, SQL SELECT/WHERE/ORDER BY, Git and tracker setup', 'Set opening balances, enter upcoming bills and choose a reserve', 'Record measurements, conservative training and professional assessment', 'Research opportunities and set up an evidence matrix', 'Establish 8 AM wake-up, accountability and manual screen-time tracking'],
  ['Strings, hashing, Java collections and SQL joins', 'Review spending and repayment capacity', 'Technique-focused training and protein consistency', 'Shortlist opportunities and begin customer research', 'Reduce distractions and follow focus sessions'],
  ['Two pointers, sliding window, linked lists and SQL aggregation', 'Review card payment and preserve reserve', 'Review weight and waist, progress gradually if appropriate', 'Conduct customer interviews and willingness-to-pay tests', 'Review missed commitments and adjust'],
  ['Stacks, queues, binary search, SQL indexes and assessment', 'Close January budget and review affordable debt payment', 'Complete training and recovery assessment', 'Select evidence-backed opportunity or continue research', 'Finish January review and plan February'],
];
const milestones = [
  put('roadmap', 'Debt repayment', { Pillar: 'Finance', Period: 'January–May', Milestones: 'Set a debt repayment target after accounting for essential bills and a cash reserve.' }),
  put('roadmap', 'Emergency fund', { Pillar: 'Finance', Period: 'Through August', Milestones: 'Estimate essential living costs and set a reserve that fits your circumstances.' }),
  put('roadmap', 'Growth allocation', { Pillar: 'Finance', Period: 'After debt and emergency fund', Milestones: 'Review allocations across investing, business, savings and housing.' }),
  ...['Body recomposition and technique', 'Muscle development', 'Strength and hypertrophy', 'Physique refinement and athletic performance'].map((title, i) =>
    put('roadmap', title, { Pillar: 'Fitness', Period: 'Q' + (i + 1), Milestones: 'Adjust based on technique, recovery, pain and actual measurements.' }, '2027-' + String(i * 3 + 1).padStart(2, '0') + '-01')),
  ...['Research 10 opportunities, shortlist three and interview customers', 'Build a minimum viable offer, run outreach and seek paid pilots', 'Measure first sales and delivery costs, then continue, pivot or stop'].map((title, i) =>
    put('roadmap', 'Business validation month ' + (i + 1), { Pillar: 'Business', Period: ['January', 'February', 'March'][i], Milestones: title }, '2027-0' + (i + 1) + '-01')),
];
const starterRecords: RecordItem[] = [
  ...learning.map((value, i) => put('roadmap', new Date(Date.UTC(2027, i, 10)).toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' }) + ' career roadmap',
    { Pillar: 'Career', Period: 'Month ' + (i + 1), Milestones: value, Notes: 'Continue DSA practice throughout the year.' }, '2027-' + String(i + 1).padStart(2, '0') + '-01')),
  ...weeks.flatMap((rows, i) => rows.map((value, j) => {
    const label = ['Career', 'Finance', 'Fitness', 'Business', 'Discipline'][j];
    return put('roadmap', 'January week ' + (i + 1) + ' · ' + label, { Pillar: label, Period: 'Week ' + (i + 1), Milestones: value }, '2027-01-' + String(i * 7 + 1).padStart(2, '0'));
  })),
  ...milestones,
  ...['Core Java', 'Advanced Java', 'DSA', 'Spring Boot', 'REST APIs', 'SQL', 'Microservices', 'System Design', 'AWS', 'Git and GitHub', 'Docker and Kubernetes', 'Multithreading']
    .map(title => put('skills', title, { Baseline: '', Current: '', Target: '' })),
  ...[
    ['Personal finance management backend', 'Spring Boot, PostgreSQL, REST, Docker', 'Authentication, validation, ledger, reports and tests'],
    ['Event-driven order platform', 'Microservices, Kafka, Redis, Kubernetes', 'Gateway, resilience, observability and transaction patterns'],
    ['Cloud-native SaaS backend', 'AWS, CI/CD, monitoring', 'Multi-tenancy, authentication, database design and production documentation'],
  ].map(([title, stack, milestones]) => put('projects', title, { Stack: stack, Milestones: milestones, 'Progress (%)': '0' })),
  ...[['Oracle Java SE Developer', 'April–June'], ['AWS Certified Developer – Associate', 'October–November'], ['Internal certifications', 'January–March']]
    .map(([title, window]) => put('certifications', title, { 'Planned window': window, Status: 'Unverified', Notes: 'Verify exam requirements and fees before registering.' })),
  ...Object.entries({
    Push: ['Machine chest press', 'Incline dumbbell press', 'Seated shoulder press', 'Lateral raises', 'Triceps pushdowns'],
    Pull: ['Lat pulldown', 'Chest-supported row', 'Seated cable row', 'Face pulls', 'Dumbbell curls', 'Hammer curls'],
    Lower: ['Supported sit-to-stand', 'Leg press', 'Hamstring curls', 'Glute bridges', 'Hip abduction', 'Calf raises', 'Supported step-ups'],
    Core: ['Bird dog', 'Dead bug', 'Modified plank', 'Side plank', 'Pallof press'],
  }).flatMap(([Group, list]) => list.map(title => put('exercises', title, { Group, Suitability: 'Provisional', Modifications: Group === 'Lower' ? 'Confirm suitability with a qualified professional. Start conservatively.' : '' }))),
  ...[['08:00', 'Plan the day'], ['12:30', 'Review priorities'], ['19:00', 'Focus session'], ['21:00', 'Reflect on progress']]
    .map(([Time, Activity]) => put('schedule', Activity, { Time, Activity, Repeat: 'Weekdays' })),
  put('sales', 'Employment and business compliance', { Type: 'Compliance', Content: 'Verify permission for commercial activity, registrations, taxation, contracts and customer data handling before starting operations.' }),
  put('sales', 'Discovery call', { Type: 'Discovery call', Content: 'Ask how the customer handles the problem today, frequency, time or money lost, who owns the decision and what they have paid for alternatives.' }),

];
export function initialState(): State {
  return {
    version: 1, sessions:[],events:[],routines:[],
    profile: { name: 'My programme', age: 18, location: 'Unspecified', country: 'Unspecified', zone: 'Asia/Kolkata', theme: 'Light', design: 2, lock: false, onboarded: false },
    currency: 'INR', active: programme, programmes: [{ id: programme, title: '365-Day Transformation', start, end, target: 90 }],
    rule: 'initial', weights: Object.fromEntries(criteria.map(row => [row.id, row.points])), scores: [], scoreAudit: [], checkIns: [],
    tasks: [
      { day: start, title: 'Verify opening balances', pillar: 'finance', time: '08:25', notes: 'Review account statements, credit card bill dates and the protected reserve.' },
      { day: start, title: 'Record baseline measurements', pillar: 'fitness', time: '09:00', notes: 'Record weight and waist and note any medical considerations.' },
      { day: start, title: 'Set up Java, SQL and DSA routine', pillar: 'career', time: '20:30', notes: 'Start with arrays, Java revision and basic SQL queries.' },
      { day: '2027-01-02', title: 'Create an opportunity scoring shortlist', pillar: 'business', time: '10:30', notes: 'Start with customer needs and evidence, then compare feasible options.' },
    ].map((row, i) => ({ ...row, pillar: row.pillar as Pillar, id: 'planned-' + i, programme, end: '', priority: 'High',
      status: 'Planned', repeat: 'Once', minutes: 0, actual: 0, eligibility: false, goal: '', dependency: '' })),
    taskLogs: {}, habitLogs: [],
    habits: [
      ['Wake up on time', 'discipline'], ['Sleep on time', 'discipline'], ['Morning briefing', 'discipline'], ['Phone-free first hour', 'discipline'],
      ['Workout or scheduled recovery', 'fitness'], ['Meet protein target', 'fitness'], ['Career learning', 'career'], ['DSA practice', 'career'],
      ['Log expenses', 'finance'], ['Business activity', 'business'], ['Stay within entertainment allowance', 'discipline'], ['Nightly debrief', 'discipline'],
    ].map(([title, pillar], i) => ({ id: 'habit-' + i, title, pillar: pillar as Pillar, programme, start: '2026-12-01',
      weekdays: title === 'Business activity' ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6] })),
    accounts: [
      { id: 'bank', name: 'Bank account', type: 'Bank', opening: 0, provisional: true, notes: 'Enter your opening balance.' },
      { id: 'loan', name: 'Loan account', type: 'Loan', opening: 0, provisional: true, notes: 'Enter an outstanding balance if applicable.' },
      { id: 'card', name: 'Credit card', type: 'Credit card', opening: 0, provisional: true, notes: 'Enter an outstanding balance if applicable.' },
      { id: 'fund', name: 'Investments', type: 'Investment', opening: 0, provisional: true, notes: 'Enter your investment balance.' },
      { id: 'emergency', name: 'Emergency fund', type: 'Emergency fund', opening: 0, provisional: true, notes: 'Enter your opening balance.' },
    ],
    transactions: [], reserve: 0, budgets: [],
    businessPlan: { ...businessDefaults, weights: [...businessDefaults.weights] },
    financePlan: { salary: 0, living: 0, sip: 0, reserveMonths: 3, monthlyRepayment: 0, allocation: [40, 30, 20, 10] },
    goals: [
      { id: 'goal-career', title: 'Complete a learning project', pillar: 'career', target: 1, current: 0, monthly: 0, unit: 'project', date: end, notes: 'Choose a project you can complete alongside other responsibilities.', programme },
    ],
    records: starterRecords.map(row => ({ ...row, fields: { ...row.fields } })),
    reminders: [...checkInKinds.map((title, i): State['reminders'][number] => ({ id: 'check-' + i, title, time: ['08:15', '14:00', '23:30', '18:00', '19:00', '21:00', '19:00'][i],
      repeat: i < 3 ? 'Daily' : i === 3 ? 'Weekly' : i === 4 ? 'Month end' : i === 5 ? 'Quarter end' : 'Once', weekday: 0, day: end, enabled: true, route: '/' })),
      { id: 'study-weekly', title: 'Review study commitments', time: '20:30', day: start, repeat: 'Weekly', weekday: 1, enabled: false, route: '/plan' },
      { id: 'workout-weekly', title: 'Plan your workout or recovery', time: '09:00', day: start, repeat: 'Weekly', weekday: 1, enabled: false, route: '/track?pillar=fitness' },
      { id: 'body-monthly', title: 'Review body measurements', time: '09:00', day: start, repeat: 'Month end', weekday: 0, enabled: false, route: '/track?pillar=fitness' },
      { id: 'sip-monthly', title: 'Review SIP and investment activity', time: '19:00', day: start, repeat: 'Month end', weekday: 0, enabled: false, route: '/track?pillar=finance' },
    ],
    quietStart: '00:00', quietEnd: '07:30', reminderPermission: false,
  };
}

export function freshWorkspace(day: string, zone: string): State {
  const base = initialState();
  const year = day.slice(0, 4);
  const id = 'programme-' + year;
  return {
    ...base,
    active: id,
    profile: { ...base.profile, name: 'My programme', age: 18, location: 'Unspecified', country: 'Unspecified', zone },
    programmes: [{ id, title: year + ' Transformation', start: year + '-01-01', end: year + '-12-31', target: 90 }],
    tasks: [], habits: [], accounts: [], budgets: [], goals: [], records: [],
    reminders: base.reminders.filter(row => row.id.startsWith('check-')).map(row => ({ ...row, day: year + '-12-31', enabled: false })),
    reserve: 0,
    businessPlan: { ...businessDefaults, capital: 0, lossLimit: 0, weights: [...businessDefaults.weights] },
    financePlan: { salary: 0, living: 0, sip: 0, reserveMonths: 3, monthlyRepayment: 0, allocation: [40, 30, 20, 10] },
  };
}

// Re-date only new templates. Stored programmes always retain their original dates.
export function starterForYear(year: number): State {
  const base = initialState();
  const active = 'transformation-' + year;
  const date = (day: string) => String(year) + day.slice(4);
  return {
    ...base, active,
    programmes: base.programmes.map(row => ({ ...row, id: active, start: date(row.start), end: date(row.end) })),
    tasks: base.tasks.map(row => ({ ...row, programme: active, day: date(row.day) })),
    habits: base.habits.map(row => ({ ...row, programme: active, start: (year - 1) + '-12-01' })),
    records: base.records.map(row => ({ ...row, programme: active, day: date(row.day) })),
    goals: base.goals.map(row => ({ ...row, programme: active, date: date(row.date) })),
    reminders: base.reminders.map(row => ({ ...row, day: date(row.day) })),
  };
}
