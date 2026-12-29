import type { Pillar } from './domain.ts';

export type Field = string | { name: string; options?: readonly string[]; numeric?: boolean; min?: number; max?: number; required?: boolean };
export type Module = { name: string; pillar: Pillar; icon: string; fields: Field[] };
export const options = (name: string, ...values: string[]): Field => ({ name, options: values });
export const number = (name: string, min = 0, max = 1e10): Field => ({ name, numeric: true, min, max });
const ability = (name: string) => number(name, 0, 5);
export const opportunityFactors = ['Demand evidence', 'Profit potential', 'Affordability', 'Speed to revenue', 'Skill compatibility', 'Time compatibility', 'Scalability', 'Operational risk'];
export const offerFactors = ['Compensation', 'Growth', 'Reputation', 'Stability', 'Work-life balance'];
export const offerWeights = [30, 25, 15, 15, 15];
export const stages=['Idea','Planning','Development','Testing','Deployed','Maintenance']
export const pipeline=['Saved','Researching','Applied','Screening','Interview','Technical rounds','HR','Offer','Accepted','Rejected','Closed']
const career=(name:string,fields:Field[]):Module=>({name,fields,pillar:'career',icon:'book-outline'})
export const studyKinds = ['syllabus', 'studyCard', 'studyNote', 'mockTest', 'studyPrefs'];
export const modules = {
  syllabus: career('Study syllabus', []),
  studyCard: career('Flashcards', []),
  studyNote: career('Study notes', []),
  mockTest: career('Mock tests', []),
  studyPrefs: career('Study settings', []),
 role:career('Career target',['Target package','Deadline',number('Weekly minutes',1,10080),number('DSA target',1),number('Skill weight',0,100),number('Practice weight',0,100),number('Project weight',0,100),number('Interview weight',0,100)]),
 topic:career('Roadmap topics',['Phase','Resource',number('Estimated minutes',1),options('Status','Planned','In progress','Completed'),'Deadline','Milestone','Notes']),
 chapter:career('Course chapters',['Module',number('Video minutes',1),number('Playback speed',0.25,4),options('Status','Planned','In progress','Completed'),options('Bookmark','No','Yes'),'Notes']),
 attempt:career('Practice attempts',[options('Result','Independent','Assisted','Retry'),number('Minutes',1,1440),number('Confidence',1,5),'Complexity','Solution','Notes']),
 assessment:career('Skill assessments',[ability('Rating'),'Evidence',number('Minutes',1,1440),'Notes']),
 ticket:career('Project tasks',[options('Stage','Backlog','Doing','Testing','Done'),options('Type','Feature','Bug','Improvement','Test','Deployment'),'Deadline','Notes']),
 question:career('Interview questions',[options('Topic','Java','Spring Boot','DSA','System design','SQL','Behavioural','Other'),'Answer','Revision date',number('Confidence',1,5),'Notes']),
 round:career('Interview rounds',['Round','Questions','Feedback',options('Result','Pending','Passed','Rejected'),number('Minutes',1,1440),'Next date']),
  study: { name: 'Study sessions', pillar: 'career', icon: 'book-outline', fields: ['Topic', number('Minutes', 1, 1440), 'Resource', 'Notes'] },
  skills: { name: 'Skill matrix', pillar: 'career', icon: 'layers-outline', fields: [ability('Baseline'), ability('Current'), ability('Target'), 'Evidence'] },
  dsa: { name: 'DSA practice', pillar: 'career', icon: 'code-slash-outline', fields: ['Problem number','Platform', 'URL', 'Topic','Pattern',options('Bookmark','No','Yes'), options('Difficulty', 'Easy', 'Medium', 'Hard'), options('Status', 'Planned', 'Attempted', 'Solved'), number('Minutes'), number('Attempts'), 'Solution', 'Complexity', 'Revision date', number('Confidence', 1, 5)] },
  courses: { name: 'Course library', pillar: 'career', icon: 'library-outline', fields: ['Instructor', 'Platform', 'URL', 'Category', number('Duration (hours)'), number('Progress (%)', 0, 100), options('Priority', 'High', 'Medium', 'Low'), options('Status', 'Planned', 'In progress', 'Completed','Paused','Abandoned'), 'Skills', 'Certificate', 'Roadmap', 'Notes'] },
  certifications: { name: 'Certifications', pillar: 'career', icon: 'ribbon-outline', fields: ['Provider', 'Planned window', 'Deadline', 'Verified requirements and fees', options('Status', 'Unverified', 'Preparing', 'Scheduled', 'Earned'), 'Notes'] },
  projects: { name: 'Portfolio projects', pillar: 'career', icon: 'folder-outline', fields: [options('Stage',...stages),'Resume achievement','Stack', 'Milestones', 'Repository URL', 'Architecture', 'Tests', 'Deployment', number('Progress (%)', 0, 100), 'Notes'] },
  experience: { name: 'Professional experience', pillar: 'career', icon: 'briefcase-outline', fields: ['Role', 'Feature or challenge', 'Technology', 'Measurable impact', 'Resume draft'] },
  applications: { name: 'Job applications', pillar: 'career', icon: 'send-outline', fields: ['Role', 'Location', 'URL', 'Compensation range', 'Referral', 'Recruiter', 'Interview rounds', options('Status', ...pipeline), 'Follow-up date', 'Feedback', 'Offer details','Rejection reason','Annual fixed','Variable pay','Joining bonus','Equity','Monthly take-home','Relocation cost',ability('Remote flexibility'),ability('Job stability'), ...offerFactors.map(label => number(label, 1, 10))] },
  financeSessions: { name: 'Financial review sessions', pillar: 'finance', icon: 'wallet-outline', fields: [number('Minutes', 1, 1440), 'Notes'] },
  bills: { name: 'Bills & statements', pillar: 'finance', icon: 'calendar-outline', fields: [number('Amount (minor units)'), options('State', 'Unpaid', 'Paid'), options('Essential', 'Yes', 'No'), options('Verification', 'Provisional', 'Verified'), 'Notes'] },
  investments: { name: 'Investment register', pillar: 'finance', icon: 'trending-up-outline', fields: ['Scheme', number('Monthly contribution'), 'Verification', 'Notes'] },
  workoutSessions: { name: 'Workout sessions', pillar: 'fitness', icon: 'barbell-outline', fields: [number('Minutes', 1, 1440), 'Notes'] },
  workouts: { name: 'Workout sets', pillar: 'fitness', icon: 'barbell-outline', fields: ['Muscle group', number('Sets', 1, 100), number('Reps', 1, 500), number('Weight (kg)', 0, 2000), number('Rest seconds', 0, 3600), number('RPE', 1, 10), number('Pain', 0, 10), 'Notes'] },
  meals: { name: 'Meals & nutrition', pillar: 'fitness', icon: 'nutrition-outline', fields: [options('Meal', 'Breakfast', 'Lunch', 'Dinner', 'Snack'), number('Calories', 0, 20000), number('Protein (g)', 0, 1000), options('Values', 'Estimated', 'Actual', 'Unknown'), number('Cost'), 'Notes'] },
  measurements: { name: 'Body measurements', pillar: 'fitness', icon: 'body-outline', fields: [number('Weight (kg)', 0, 700), number('Waist (cm)', 0, 500), number('Chest (cm)'), number('Arms (cm)'), number('Thigh (cm)'), number('Shoulders (cm)'), 'Notes'] },
  recovery: { name: 'Recovery & pain', pillar: 'fitness', icon: 'heart-outline', fields: ['Area', number('Pain', 0, 10), 'Activity', 'Modification', 'Recovery notes'] },
  exercises: { name: 'Exercise library', pillar: 'fitness', icon: 'fitness-outline', fields: ['Group', options('Suitability', 'Provisional', 'Reviewed'), 'Instructions', 'Modifications'] },
  supplements: { name: 'Supplement inventory', pillar: 'fitness', icon: 'cube-outline', fields: ['Brand', 'Serving size', number('Remaining quantity'), 'Expiry', 'Daily intake', number('Cost'), 'Replacement date', 'Notes'] },
  opportunities: { name: 'Opportunity scoring', pillar: 'business', icon: 'bulb-outline', fields: ['Business model', options('Stage', 'Discovery', 'Research', 'Interviews', 'Problem validation', 'Offer', 'Pricing', 'Paid pilot', 'First customer', 'Recurring revenue', 'Scaling'), ...opportunityFactors.flatMap(factor => [number(factor, 1, 10), factor + ' notes']), 'Paid evidence'] },
  leads: { name: 'Leads & CRM', pillar: 'business', icon: 'people-outline', fields: ['Company', 'Contact', 'Segment', 'Problem', 'Source', options('Stage', 'New lead', 'Contacted', 'Responded', 'Discovery call', 'Proposal sent', 'Negotiation', 'Won', 'Lost'), number('Deal value'), 'Last contact', 'Next follow-up', 'Conversation', 'Proposal', 'Outcome'] },
  businessSessions: { name: 'Business activity sessions', pillar: 'business', icon: 'rocket-outline', fields: [number('Minutes', 1, 1440), 'Notes'] },
  experiments: { name: 'Business experiments', pillar: 'business', icon: 'flask-outline', fields: ['Hypothesis', 'Customer evidence', number('Minutes'), number('Cost'), number('Realised revenue'), 'Outcome', 'Next step'] },
  businessMoney: { name: 'Business ledger', pillar: 'business', icon: 'cash-outline', fields: [options('Type', 'Revenue', 'Expense', 'Startup investment', 'Invoice'), options('Verification', 'Verified', 'Unverified'), number('Amount'), 'Customer', 'Invoice due', 'Notes'] },
  sales: { name: 'Scripts & research', pillar: 'business', icon: 'chatbubbles-outline', fields: [options('Type', 'Sales script', 'Cold outreach', 'Discovery call', 'Interview', 'Proposal', 'Competitor research', 'Operating procedure', 'Compliance'), 'Content', 'Evidence', 'Next step'] },
  sleep: { name: 'Sleep log', pillar: 'discipline', icon: 'moon-outline', fields: ['Bedtime', 'Wake time', number('Hours', 0, 24), 'Notes'] },
  screen: { name: 'Screen time', pillar: 'discipline', icon: 'phone-portrait-outline', fields: [number('Total minutes', 0, 1440), number('Recreational minutes', 0, 1440), 'Notes'] },
  focus: { name: 'Deep work sessions', pillar: 'discipline', icon: 'timer-outline', fields: ['Focus topic', number('Minutes', 1, 1440), 'Distractions', 'Notes'] },
  dailyActivity: { name: 'Activities', pillar: 'discipline', icon: 'walk-outline', fields: ['Time', number('Minutes', 1, 1440), 'Notes'] },
  journal: { name: 'Journal', pillar: 'discipline', icon: 'create-outline', fields: ['Entry', 'Lessons', 'Next action'] },
  schedule: { name: 'Routine templates', pillar: 'discipline', icon: 'list-outline', fields: ['Time', 'Activity', 'Repeat', 'Notes'] },
  roadmap: { name: 'Roadmap milestones', pillar: 'career', icon: 'map-outline', fields: ['Pillar', 'Period', 'Milestones', 'Notes'] },
  baseline: { name: 'Programme baseline', pillar: 'discipline', icon: 'person-outline', fields: ['Pillar', 'Details', options('Verification', 'Provisional', 'Verified'), 'Notes'] },
} satisfies Record<string, Module>;
export type ModuleKey = keyof typeof modules;
export const moduleKeys = Object.keys(modules) as ModuleKey[];

export function weighted(values: string[], weights: number[]) {
  if (values.some(value => !value || !Number.isFinite(Number(value)) || Number(value) < 1 || Number(value) > 10)) return null;
  return Math.round(values.reduce((sum, value, i) => sum + Number(value) * weights[i], 0)) / 10;
}

export function validateFields(kind: ModuleKey, fields: Record<string, string>) {
  for (const definition of modules[kind].fields as Field[]) {
    if (typeof definition === 'string') continue;
    const value = fields[definition.name]?.trim();
    if (!value) { if (definition.required) throw new Error(definition.name + ' is required.'); else continue; }
    if (definition.options && !definition.options.includes(value)) throw new Error('Select a valid ' + definition.name.toLowerCase() + '.');
    if (definition.numeric && (!Number.isFinite(Number(value)) || Number(value) < (definition.min ?? 0) || Number(value) > (definition.max ?? 1e10))) {
      throw new Error(definition.name + ' must be between ' + definition.min + ' and ' + definition.max + '.');
    }
  }
  if (kind === 'screen' && Number(fields['Recreational minutes']) > Number(fields['Total minutes'])) throw new Error('Recreational time cannot exceed total screen time.');
  if (kind === 'opportunities') {
    for (const factor of opportunityFactors) if (fields[factor] && !fields[factor + ' notes']?.trim()) throw new Error('Add evidence notes for ' + factor.toLowerCase() + '.');
    if (['Paid pilot', 'First customer', 'Recurring revenue', 'Scaling'].includes(fields.Stage) && !fields['Paid evidence']?.trim()) throw new Error('Record paid customer evidence for this stage.');
  }
}
