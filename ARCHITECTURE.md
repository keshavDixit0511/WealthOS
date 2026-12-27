# Architecture

Expo Router provides the Home, Plan, Track, Insights and More tabs and deep links. React Native and TypeScript render native Android/iOS screens and a responsive browser preview. Shared interface components handle layouts, native haptics, charts, animated progress, forms and reduced-motion preferences.

- `src/domain.ts` defines the Zod models and pure programme, accounting, scoring and validation functions.
- `src/catalog.ts` defines individual register forms with field validation, numerical limits and evidence requirements.
- `src/seed.ts` holds the annual starter programme based on the original 2027 template and editable templates.
- `src/store.ts` serializes Zustand writes and publishes state after storage commits. The core works without a network.
- `src/persistence.ts` uses Expo SQLite on native builds. `src/persistence.web.ts` uses IndexedDB. The native schema is versioned in `src/migration.ts` and implemented in `src/sql.ts`. Both backends apply row changes from `src/rows.ts` atomically.
- `src/history.tsx` renders indexed pages in a virtualized list. `src/analytics.ts` calculates net worth across a date window in one pass and indexes transaction fingerprints for import.
- `src/reminder-plan.ts` turns rules in the selected IANA timezone into dated reminders. The native adapter reconciles pending notifications to avoid duplicate schedules.
- `src/files.ts` and `src/attachments.ts` manage user-initiated local export, restore and mobile attachments.

Scoring components snapshot the effective rules with every initial daily result. Each correction retains the prior daily snapshot. If all planned points are excused or rest, or all applicable criteria are unreported, the date has no numerical score. Partial completions use their saved fractions. Coverage records both calendar days and applicable criteria.

A financial entry creates one or two account postings. Balance-neutral postings model transfers, card repayments, loan principal and investment contributions. Statement import identifies duplicate references or matching canonical transaction fields. Chronological appends reuse validated balances. Historical or account edits replay the ledger before commit.
