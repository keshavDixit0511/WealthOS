import { z } from 'zod';

export const sections = ['My plans', 'Tasks', 'Activities'] as const;
export const shortcuts = ['None', 'Expense', 'Study', 'Focus', 'Journal', 'Finance'] as const;
export const favourites = ['Finance','Study','Fitness','Focus','Expense','Journal','Planner','Insights','Career','Business','Discipline','Annual dashboard','Study now','Calendar'] as const;
export type Favourite = typeof favourites[number];
const name = z.string().trim().min(1).max(120);
const day = z.iso.date().refine((d) => d >= '0001-01-01' && d < '9999-01-01', 'Check the year.');
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as HH:mm.');
const unique = (values: unknown[]) => new Set(values).size === values.length;
const config = z
  .object({
    title: name,
    mode: z.enum(['Tick it off', 'Count', 'Time']),
    target: z.number().int().positive().max(1e8).optional(),
    unit: z.string().trim().min(1).max(30),
    days: z.array(z.number().int().min(0).max(6)).min(1).refine(unique),
    weekly: z.number().int().min(1).max(7).optional(),
    time: clock.or(z.literal('')),
    reminder: clock.optional(),
    extraTimes: z.array(clock).max(6).refine(unique).optional(),
    intervalHours: z.number().int().min(1).max(12).optional(),
    untilTime: clock.optional(),
  })
  .refine((a) => a.mode !== 'Time' || !!a.target, 'Choose how many minutes.');
const action = config.safeExtend({
  id: name,
  start: day,
  until: day.optional(),
  past: z.array(z.object({ until: day, config })).optional(),
  logs: z.record(day, z.number().int().min(-1).max(1e9)),
  times: z.record(day, clock).optional(),
  moves: z.record(day, day).optional(),
  snoozed: z.number().int().positive().max(8640000000000000).optional(),
});
export const planSchema = z
  .object({
    id: name,
    title: name,
    start: day,
    end: day.optional(),
    actions: z.array(action).min(1),
    pauses: z.array(z.object({ start: day, resume: day.optional() })),
  })
  .refine((p) => !p.end || p.end >= p.start, 'Choose this date or later.')
  .refine((p) => unique(p.actions.map((a) => a.id)) && p.actions.some((a) => !a.until), 'Check your actions.');
export const dailySchema = z.object({
  plans: z.array(planSchema).refine((ps) => unique(ps.flatMap((p) => [p.id, ...p.actions.map((a) => a.id)]))),
  templates: z.array(planSchema).optional(),
  reviewed: z.boolean().optional(),
  layout: z
    .object({
      order: z.array(z.enum(sections)).length(3).refine(unique),
      hidden: z.array(z.enum(sections)).refine(unique),
      pin: z.enum(shortcuts),
      pins: z.array(z.enum(favourites)).max(4).refine(unique).optional(),
      large: z.boolean().optional(),
      reduce: z.boolean().optional(),
    })
    .optional(),
});
export type Plan = z.infer<typeof planSchema>;
export type Action = z.infer<typeof action>;
export type Layout = NonNullable<z.infer<typeof dailySchema>['layout']>;
