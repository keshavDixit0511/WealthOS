# Implementation status

| Phase | Status |
|---|---|
| Foundation | Expo Router tab shell, strict TypeScript, dark/light/system theme, reduced-motion-aware progress, validated SQLite persistence and editable annual programme. |
| Daily planner | Home, Plan, Track, Insights and More tabs in light, dark and system modes. Linked activity updates task progress and pillar history, quick move and Undo work by occurrence, and + Log opens on every tab. Home includes a spotlight for the next commitment, a daily score ring and a tappable seven-day overview. Wider calendar, goals, habits, score snapshots and reports remain available. |
| Finance | Signed ledger with accounts, expenses, transfers, credit cards, investments, debt and net worth. Budget comparisons, reserve check, goal calculators and statement import. |
| Career | Editable baseline and skill matrix, study/DSA/course/project/certification/experience/application registers, and course CSV import. |
| Fitness | Exercise library, workout, food, measurements, recovery and supplement registers, plus private native photo data path. |
| Business | Evidence-based opportunity scoring, lead CRM, experiment register, business finance and spending/time alerts. |
| Accountability | Briefing, checkpoint, debrief and periodic review entry, manual coach and native notification scheduling. |
| Advanced | Backup/restore and CSV/HTML export. Cloud sync, hosted AI, bank connections and automatic screen tracking are unimplemented. |
| QA | Domain, migration, lint, strict type and browser verification. See [Test plan](TEST_PLAN.md) for native device coverage. |

See the [known limitations](docs/KNOWN_LIMITATIONS.md) for scope details and the [roadmap](docs/ROADMAP.md) for follow-on work.

## v1.6.0 finance

- Finance adds salary-cycle cash protection, 30/60/90-day forecasts, a dated agenda, recurring payments, subscriptions, local merchant suggestions, optional private payment reminders and per-category alerts in both themes.
- Credit card statements, repayment comparison and manual investment valuations share the signed ledger. Scheduled entries post only on confirmation. Forecasts and debt scenarios do not change actual balances.
- Backup exports pass a validation round trip. File and recovery restores show a comparison before confirmation. v1.5 data opens without a database rewrite.
- Android preview version code 7 uses the v1.5 preview installation ID. The build script checks signer continuity, package identity, alignment and an increasing version code before publishing the local file. Physical-device upgrades and notification delivery still need device testing.

Verification passed for 46 automated tests, strict TypeScript, lint, web and iOS bundle exports, three Chromium workflows and a signed Android release build. A database created by the v1.5 codec and loaded in v1.6 preserved all 10,000 synthetic transactions, balances and the attachment link across a schedule edit and restart. APK inspection confirmed the preview package, matching v1.5 signer, version code 7, ARM64 and x86-64 libraries, and the offline bundle.

## v1.5.0 database and performance

- Indexed SQLite schema 2 and browser IndexedDB import existing workspaces automatically. The portable JSON format remains version 1. Restore snapshots and same-day posting order are preserved.
- Incremental validation and row changes use immutable state, revision checks and atomic commits. Focused Zustand selectors reduce unrelated screen updates.
- Activity and register screens use virtualized 40-row pages. Large plan and bill sections are paginated. Net worth history uses one ledger pass. Linked activities, statement duplicate detection and notification scheduling use bounded work or indexed lookup.
- Reproduce the synthetic SQLite measurements with `npm run benchmark`. See [test plan](TEST_PLAN.md) for browser and device checks. Native upgrade on a physical phone remains unverified.

## v1.4.0 interface

- Home displays the active programme’s daily score, reporting streak, upcoming commitment and linked priorities. Start opens the time logger. Tap the score to report results.
- Plan supports day, week and month views. Select a task for status, time, editing and move actions.
- Track opens Finance with a pillar picker, 30-day net worth trend, monthly budget and recent activity. The safe-to-spend estimate excludes emergency funds, protected cash and outstanding bills through month end. It requires verified personal cash balances.
- Insights shows seven daily, six five-day or twelve monthly bars, pillar performance and a daily study prompt. Programme reports and exports remain available below.
- Both themes were reviewed in Chromium with synthetic records. Physical-device verification remains outstanding.

## v1.3.0 safety changes

- Local reopening is independent of the portable file limit. Startup failure offers a raw recovery export. Existing stored programmes keep their dates.
- Restore validates records, preserves app lock and saves local recovery copies. Native attachment links remain recoverable on the same installation. Explicit erase removes all recovery copies.
- Locked screens suppress dialogs. Native file picker, lock and background transitions still require physical device tests.
- Finance uses the selected budget month and counts planned SIPs once when budget categories use SIP or SIPs. Imports report reserve shortfalls. Projection labels explain principal-only debt estimates and opening balance assumptions.
- 24 automated tests cover accounting, recovery, migration, validation and planning. Browser smoke testing includes a restore followed by recovery.

## v1.0.0 personal build history

- Gradle `:app:assembleRelease` completed with Android release lint enabled. The APK includes an embedded app bundle and ARM64 and x86-64 libraries.
- Android Build Tools verified the v2 APK signature and package metadata for `app.wealthos.tracker` version 1.0.0. The build uses the local development certificate for direct personal installation.
- Strict TypeScript, ESLint, and 14 automated tests passed. The browser smoke test verified all five tabs, offline entry, restart persistence, statement deduplication, JSON backup restore, and daily scoring.
- The Cloud machine lacked hardware emulator acceleration. The software emulator accepted a copy with the same APK checksum, but Android's storage and package services did not finish initializing and rejected installation. Native app launch, notifications, and device authentication remain unverified.
