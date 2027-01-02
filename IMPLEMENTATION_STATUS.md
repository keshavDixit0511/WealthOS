# Implementation status

| Phase | Status |
|---|---|
| Foundation | Expo Router tab shell, strict TypeScript, dark/light/system theme, reduced-motion-aware progress, validated SQLite persistence and editable annual programme. |
| Daily planner | Today, Plans and History with optional personal routines. More retains the annual dashboard, calendar, trackers, goals, scoring and advanced tools. |
| Finance | Signed ledger with accounts, expenses, transfers, credit cards, investments, debt and net worth. Budget comparisons, reserve check, goal calculators and statement import. |
| Career | Editable baseline and skill matrix, study/DSA/course/project/certification/experience/application registers, and course CSV import. |
| Fitness | Exercise library, workout, food, measurements, recovery and supplement registers, plus private native photo data path. |
| Business | Evidence-based opportunity scoring, lead CRM, experiment register, business finance and spending/time alerts. |
| Accountability | Briefing, checkpoint, debrief and periodic review entry, manual coach and native notification scheduling. |
| Advanced | Backup/restore and CSV/HTML export. Cloud sync, hosted AI, bank connections and automatic screen tracking are unimplemented. |
| QA | Domain, migration, lint, strict type and browser verification. See [Test plan](TEST_PLAN.md) for native device coverage. |

See the [known limitations](docs/KNOWN_LIMITATIONS.md) for scope details and the [roadmap](docs/ROADMAP.md) for follow-on work.

## v2.9 Performance

- Date validation remembers up to 512 valid calendar dates in memory. Invalid dates still go through validation. Workspace loading reuses the record map for uniqueness and reference checks and avoids redundant allocations. The storage format and backup validation stay the same.
- Global search prepares 256 rows per batch while the search sheet is open. Typing early finishes the remaining work before returning results. Search stores up to 16 requested prefixes per immutable collection and replaces the index when privacy changes.
- Incremental validation tracks added, removed and replaced records. A standalone sale or expense no longer requires rechecking the transaction ledger or planner. Invoice balances, linked bills, study dependencies and activity targets are still checked when affected. Prepending one record preserves existing row positions.
- The layout, navigation, themes and app features remain unchanged. Physical phone timing and upgrade checks remain pending.

## v2.8 Business

- A business needs only a name. Its description is optional. Choose Just starting to track costs before a first sale, or Already earning to record an initial payment now or later.
- Each business has a stable icon and its own dashboard. My businesses shows monthly totals across the active programme. The six-month chart opens filtered transaction history. Income includes verified receipts only. Profit subtracts recorded expenses.
- Enter a payment or cost using the keypad, with today selected and an optional note. Change the date with the calendar or keyboard. Edit or delete transactions and undo the last change. Renaming a business keeps its records.
- Existing ledger rows stay in Earlier records until explicitly named. The grid menu opens Business tools for the original ledger, invoices, goals, leads and other tools. Linked payments and invoices must belong to the same business.
- Profiles share the existing local settings and backup format. Money stays in the business ledger. Android device checks remain pending.

## v2.7 Fitness

- Fitness keeps the seven-day rings, four shortcuts and existing themes. Details includes activity totals and recent trends. Repeat opens a copy for review. Fitness log groups entries by date and includes search, editing and Undo.
- A workout can save its exercise sets with it. The library reuses recorded sets, reps and load. Meals accept a name alone, and averages exclude missing values. The weight keypad offers a same-day update or a second reading. Body measurements, recovery, supplement counts and private device photos remain optional.
- Weekly and monthly goals count workout days or minutes from saved sessions. Custom targets accept manual progress for the current period. Existing goals and records remain accessible.
- Android preview 2.7.0 uses version code 21. A physical upgrade, keyboard behavior and private photo selection still need a phone.

## v2.6 Visual refresh

- Today uses a programme-local week strip, light and dark landscapes, time groups and a collapsible completed list. Manual sorting takes precedence over time groups. Plans use the existing weekly targets for each active action.
- Add includes independent date and time pickers with typed entry, task priority and repeat choices. More is a persistent destination with search, shortcuts and Appearance. System, Light, Dark and OLED use five accent options, two spacing options, larger text and reduced motion. The extra profile fields are optional for older backups.
- Finance highlights safe spending and keeps the net worth history available. The trackers show study targets, focus time, fitness activity, career goals, habits and business totals. Fitness rings count days with workouts, meal logs and any fitness records over the last seven days. Business shows verified revenue less recorded expenses. Invoice details link new payments to their invoice.
- Android preview 2.6.0 uses version code 20. A physical upgrade, screen reader, notification delivery and widget checks still require a connected test phone.

## v2.5 Everyday use

- Today, Plans, Add, History and More stay available at the bottom. New users can start immediately or choose shortcuts. Today includes next actions, expandable progress, task gestures and undo. More groups favourites, recently used tools in the current session and other tools with local search.
- Add supports tasks, habits, activities, expenses and study sessions. The programme builder puts optional reminders in the final review. The bell groups upcoming, missed and snoozed alerts. Missed delivery history depends on the Android preview.
- Calendar and Day combine tasks, habits, study deadlines, payment commitments, reminders, activities and transactions. Linked completions appear once in the combined list. Timed entries use programme-local time. Optional layout and time fields keep older backups readable.
- Career, fitness, discipline and business have quick actions and tappable seven-day activity charts. Study and finance have drill-downs. Both palettes use labels with status colours. Larger text and reduced motion can be enabled independently.
- Automated coverage includes 114 tests and mobile browser flows in light and dark modes. Physical Android checks for installation, TalkBack, widgets and delivery remain pending.

## v2.4 Study

- More → Study opens Today, Subjects, Revision and Progress. Both themes support one-tap stopwatch, Pomodoro, countdown, paused sessions, distraction counts and quick manual entry. No sample subjects or required onboarding.
- Subjects support chapters, topics and subtopics. An optional deadline and hours per day drive the schedule. Each day the planner redistributes unfinished estimates, identifies missed days and flags time that does not fit. Estimates are per leaf and the deadline counts as a study day. Completion is manual.
- Notes support web links and private mobile PDF or image attachments. Portable JSON omits files. Flashcards and studied topics use confidence-adjusted intervals of 1, 3, 7, 14 and 30 days. Mock tests store correct answers, attempts and mistakes. Progress includes weighted topic accuracy, study days, hours by subject, busiest recorded start hour and distractions.
- Sessions use the existing Career study records. Timers link to the Focus history. A subject may credit a Time action in Plans. Corrections change the linked totals. Study alerts are opt-in, obey quiet hours and privacy settings, and open Study. Exam reminders cover seven days before, the previous day and the deadline.
- Automated tests cover scheduling, review intervals, time attribution, local storage, backup validation and light and dark mobile browser flows. Physical Android upgrade, notification delivery and native attachment handling remain unverified.

## v2.3.3 Automatic Android updates

- A local Git hook on the signing checkout publishes a verified preview after a successful push to `origin/main`. It keeps the signing key outside GitHub, skips already published commits, and advances the version from the download feed. Other clones do not run this hook.
- Android checks for updates on launch, foreground and every 15 minutes of active use. Today only shows the update button for a newer build. Checks are silent when offline and stop in the background. Android still asks the user to approve installation.
- Automated coverage includes real pushes to a disposable repository with a simulated build, version selection, offline retry, throttling and cancellation. Physical Android testing remains pending.

## v2.3.2 Android preview updates

- More → Check for updates checks the GitHub download branch on request. The native preview verifies the file size, SHA-256, package, higher build number, version and signing identity before opening the Android installer. Installation requires user confirmation.
- `npm run push:android` builds locally with the preview key, then atomically pushes the source, signed APK and feed. Plain source pushes do not publish an APK.
- 99 automated tests passed. Both browser themes passed simulated offline, retry, current and newer release checks. Physical Android installation and upgrade checks remain pending.

## v2.3.1 Finance

- Overview shows net worth, available cash, commitments and monthly spending. Tap the month to change it. Expense, income, transfer and bill actions open directly. Activity, Budget and Cash plan retain detailed tools.
- Currency-aware inputs, searchable choices, inline account creation, category suggestions, live expense splits and allocation totals simplify entry. Liability amounts are entered as positive debt and stored as negative balances. The existing data format is unchanged.
- The overview reuses monthly expense totals for budget alerts. Merchant suggestions reuse a lookup for each immutable ledger.
- All 96 automated tests, strict TypeScript, lint, web and iOS exports passed. The signed Android preview uses version code 15 and matches the package and signing certificate of v2.3.0. Mobile browser checks covered new and existing workspaces, offline schedules, loans, cards, investments, light and dark themes, date pickers, reminders, daily planning, migration and backup. Physical Android keyboard and upgrade testing remain pending.

## v2.3.0 reminders and daily routines

- Timed tasks support a per-task override, configurable advance notice and bounded follow-ups. Plan actions support selected times or hourly intervals. A completed, skipped, moved or paused item drops its obsolete alerts. Optional summaries and payment reminders use the programme time zone and respect quiet hours.
- More → Reminders includes a schedule preview and delivery settings. The signed Android preview includes an alarm queue, recovery after reboot or update, optional precise timing, local history and notification actions. The Expo fallback uses local scheduled notifications. The web export previews the schedule.
- Today includes an upcoming countdown, swipe controls, ordering and catch-up for recent flexible tasks. Plans supports reusable templates and scheduled breaks. History includes comparisons and optional streaks. Android adds an opt-in widget action and on-device voice entry on supported phones.
- Verified 95 automated tests, lint, strict TypeScript, web and iOS exports. The Android preview has version code 14 and matches the v2.2 preview package and signing certificate. The APK passed alignment and bundle checks. Browser checks covered light and dark mode, scheduling and cancellation, templates and rest days, reordering after reload, date pickers, workspace migration and backup. A physical Android device was unavailable. Notification delivery, reboot recovery, upgrade, speech recognition and widget interaction still require the checks in TEST_PLAN.md.

## v2.2.0 daily tracking and personal programmes

- A new installation opens to an empty Today in the device theme. Add accepts a task, habit, activity or expense. More holds layout controls, search, advanced tools, reminders and recovery.
- Plans supports custom units, timed actions, flexible weekly targets, selected weekdays, optional dates and editable examples. Users can move one occurrence, pause, extend, copy or repeat a plan. History retains earlier schedules, partial totals and corrections.
- Existing users can pause unchanged starter tasks and habits. The review starts with nothing selected. Existing annual programmes and scores remain available.
- Verified 87 automated tests, strict TypeScript, lint, web and iOS exports, a signed Android preview with version code 13 and the v2.1 preview certificate, and browser flows at 390 and 320 pixels. Browser checks covered the example plan, local reload, reminder denial, repeat, old workspace migration, search, backup and date pickers. Physical Android, accessibility services and timed sessions with new users remain unverified.

## v2.1.0 date and time entry

- Calendar and clock buttons accompany editable fields throughout the planner, finance, trackers, programmes and notifications. Users can pick a month and year, a day, or any hour and minute. Finance periods use a month picker. Reminders, habits and custom task schedules support tapping weekdays.
- Pickers use the profile time zone for shortcuts and preserve existing storage formats. Closing a picker discards unconfirmed changes. No data migration is required.
- Strict TypeScript, lint, 79 automated tests, eight browser workflows and web and iOS exports passed. The browser checks covered 320 and 390 pixel widths. A physical Android upgrade and keyboard check remain pending because no USB phone was connected.

## v2.0.0 performance and recovery

- **Startup and search**. Storage initialization starts before the first render. SQLite opens and migrates in one transaction. IndexedDB and SQLite fetch up to 1,024 rows per batch. Backup tools load on demand. Global search caches a substring index per immutable collection and pages the results.
- **Data protection**. Encrypted files support 64 MB including encoding overhead. A 62,999,299-byte synthetic archive restored in Node with its attachment intact. JSON retains its 20 MB limit. The first edit of each local day captures a snapshot. Seven editing days and 100 deleted items are retained on the device.
- **Navigation**. Home offers direct entry for tasks, study and expenses, a habit toggle and a link to Finance. Score bars and pillar rows open details. More links directly to backup and recovery.
- **Upgrade checks**. SQLite and IndexedDB workspaces created with v1.9 code retained 10,000 synthetic transactions through upgrade, save and reload. SQLite batch reads dropped from 57 to 27. The local Node search benchmark measured 53 ms for index construction and first lookup and a median of 0.058 ms for subsequent specific queries. These figures exclude phone storage and rendering.
- **Verification**. 79 automated tests and seven browser workflows passed. The Android preview retains the v1.9 package and signing certificate. No USB phone was available to check the in-place installation, widget display or notification delivery. The [device checks](TEST_PLAN.md) cover these steps.

## v1.9.0 accuracy fixes

- Planner reports count each occurrence on its current date. Move events retain the original duration.
- Savings projections use the final instalment’s remaining principal and interest.
- Career reports credit the first DSA solve and match duplicate practice and study minutes by problem, date and duration.
- Verified revenue can settle invoices in part or in full. Business time includes experiments and sessions.
- Verification passed for 72 tests, six browser suites, focused career and business browser checks, lint, type checks, web and iOS exports, and the signed Android build. The v1.8 and v1.9 signing certificates match. Physical device testing is pending.

## v1.8.0 career, cash flow and weekly planning

- **Career** brings together an editable Java roadmap, role targets, weighted readiness, project boards, skills and evidence, course chapters, applications, offer comparisons, interviews and DSA review intervals. Practice attempts and linked study contribute to the same career totals. Linked course time rolls up into roadmap topics.
- **Finance** stores reversible matches for new payments, category splits, purchase-linked refunds, merchant preferences, balances for reconciliation and sinking funds. Money tools includes a monthly report, recurring expense suggestions, subscription costs, EMI projections and an editable salary scenario. Rollover requires an empty destination budget.
- **Plan and Home** support multiple prerequisites, preserving checks when reordering steps, linked goal progress, repeat cutoffs, task templates, selected-day scheduling, weekend capacity, configurable focus cycles, history corrections and pillar targets. Original planned minutes remain visible in review after moving a task. Search, Home ordering, local coaching, date and time controls, and chart details work offline.
- **Storage and privacy** add SQLite version 4 and IndexedDB version 3, optional password-protected archives, mobile attachment recovery, backup reminders and a local workspace check. The preview build script registers a count-only Android widget. The app suppresses snapshots when privacy or app lock is enabled.
- **Upgrade verification** used v1.7 SQLite and IndexedDB workspaces with 10,000 synthetic transactions. Reopening after a v1.8 save preserved the ledger, balances and attachment links. The benchmark on 10,000 tasks and 10,000 sessions measured 38.8 ms for initial calendar and review, 0.16 ms for the cached six-week calendar and 0.04 ms for the cached twelve-week review. Timings describe local Node calculations and exclude rendering and device storage.

All 66 automated tests, strict TypeScript, ESLint, production web export, iOS bundle export and six Chromium workflows passed. The encrypted export was restored in Chromium and verified after reload.

The signed Android APK passed certificate, archive, alignment and bundle checks. The preview package and signing certificate match v1.7. Version code increased from 8 to 9. The release manifest registers the widget.

Physical Android testing remains outstanding for the update from v1.7, widget, locked-screen timing, notification delivery and binary attachment restore. Existing v1.7 matches without snapshots need manual correction. See the [guide](docs/USER_GUIDE.md) for the new workflows.

## v1.7.0 planning, focus and payment reconciliation

- **Home and Plan** show unfinished priorities, configurable cards, a quick habit list, an expandable timeline and daily availability. The hourly view supports drag and review. Fixed commitments, buffers, task priority and deadlines guide seven-day recovery suggestions. Single and grouped moves preserve the original occurrence and can be undone. Existing official scores stay intact.
- **Task details** add per-occurrence checklists, one linked prerequisite with cycle checks, monthly and custom recurrence, deadlines, splitting, duplication and history. The inbox and cross-programme search are available in Plan. Routines include editable presets, existing saved templates, weekday selection, habit and goal links, and conflict previews.
- **Focus** adds a persistent mini timer, Pomodoro, deep work, custom intervals, stopwatch, pause and resume, distraction tracking, automatic linked time and a daily target. Optional task and timer alerts share the mobile queue and quiet hours. Check notification status in Settings.
- **Insights → Productivity** provides weekly comparisons and observations, history by hour and pillar, a 30-day focus chart, a 12-week activity map and habit calendars. Results come from local tasks and recorded minutes. The manual Executive Coach remains separate.
- **Finance** adds user-reviewed CSV payment matching, remaining balances for partial payments, duplicate checks, earlier card statements, subscription renewals and cancellation records, and amount privacy. See the [guide](docs/USER_GUIDE.md) for how changes affect forecasts.
- **Storage** upgrades SQLite to version 3 and IndexedDB to version 2. Sessions, events and routine groups have separate indexed stores. In-memory indexes and cached summaries serve calendar and report views. The existing portable JSON format accepts older workspaces.

Verification used the v1.6 code to create SQLite and IndexedDB workspaces with 10,000 synthetic transactions. The upgraded data matched after saving and reopening. Checks covered balances, attachment references, and a portable backup round trip. The local benchmark with 10,000 tasks and 10,000 sessions measured 81 ms for the initial calendar and review, 0.16 ms for a cached six-week calendar and 0.04 ms for a cached twelve-week review. These Node measurements exclude rendering and mobile storage.

All 54 automated tests, strict TypeScript, lint, web export, iOS bundle export and five Chromium workflows passed. The signed release APK passed signature, alignment and archive checks. Its bundled code matched the final Android build. The package and signing certificate match v1.6, with the version code increased from 7 to 8.

Android version code 8 targets the existing v1.5 and v1.6 preview installation. Test installation over v1.6, background and locked-screen timing, native touch gestures and notification delivery on a physical phone before distribution.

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
