# Database schema and migrations

## v2.2 personal programmes

The optional `daily` property in the profile payload stores the Today layout, starter review choice and personal plans. Each action keeps its own schedule, earlier configurations, date moves and day totals. An absent log means no entry, −1 means skipped and positive numbers track checks, counts or minutes. Plans belong to the workspace and can span annual programme boundaries. No new table or schema migration is needed.

Quick entries reuse tasks, records and transactions. A linked activity carries an action ID and updates its total in the same local write. Legacy tasks and habits may have a pause date. A backup created in v2.2 needs v2.2 or later to preserve these fields.

## v2.0 local recovery

SQLite version 5 adds a key-value table named `safety`. IndexedDB keeps the same values under `safety:` keys in the existing metadata store. The first normal write of each programme-local day records the prior workspace in the same transaction. The seven most recent editing days and up to 100 deleted items are independent of the exported document. Restoring a single item validates the updated workspace and removes the recovered entry atomically. Full replacement clears the deleted list. Erase clears all recovery data.

## v1.8 links and reversible payments

SQLite version 4 adds expression indexes for record parent, practice review date, bill and refund references. The version 3 upgrade validates existing rows before advancing the schema version. IndexedDB version 3 adds parent and review indexes and fills review dates on existing records. Both keep prior identifiers and score snapshots. The workspace document remains version 1 with optional additional fields.

Learning records reference parents and related records in the same programme. Tasks support multiple prerequisites, checklist identities, learning and goal references, tags, templates and recurrence cutoffs. Linked focus sessions retain the activity identifier for correction. New payment matches store the applied bill amount or the schedule before and after payment. Refunds reference purchases and split amounts use integer minor units. Optional profile settings hold category rules, sinking funds, statement comparisons, focus preferences, Home order, widget choice and last export day.

An encrypted archive contains the validated workspace and optionally a map of file names to base64 content. The versioned header identifies AES-256-GCM and PBKDF2-HMAC-SHA256 with 600,000 iterations. Every export uses a fresh 16-byte salt and 12-byte nonce. Restore authenticates before parsing and writes files under fresh names before replacing state. Failed restores clean up newly written files. A plain portable JSON export omits file references.

## v1.7 planner and payment history

SQLite version 3 adds ordered `focus_sessions`, `task_events` and `routines` tables. Indexes cover sessions by programme and day, events by task and original occurrence, task dependencies and routine programmes. Upgrading version 2 creates these structures and validates the decoded workspace inside an exclusive transaction. Existing records, revisions, score history and recovery copies stay in place. IndexedDB version 2 adds the corresponding stores and secondary indexes during the version change transaction.

The profile keeps the current timer, accumulated duration and start timestamp. Local preferences include work hours, capacity, buffers, focus targets, alert settings and Home visibility. Tasks retain per-occurrence dates, time and duration overrides and checklist progress. The original occurrence remains the identifier for linked activity. Completed sessions are separate rows even when they share a daily tracker total. Calendar and review caches use immutable input references and are rebuilt on demand.

Cash planning retains earlier card statements and cancelled subscriptions. Amounts already paid on a schedule or bill use integer minor units. Approving a statement match updates the commitment and ledger in one store transaction. Portable JSON remains at version 1. Older files get empty collections during validation. Use a current reader to avoid losing newer fields.

## v1.6 financial settings

The optional `planning` field in the profile stores schedules, the latest statement for each card, APRs in integer basis points, payment minimums, opening investment costs and alert preferences. References must point to compatible accounts. Each schedule has a next date and an original day-of-month anchor. Confirming an occurrence advances the cursor and saves a normal ledger transaction in one commit. Skipping only advances the cursor. Old workspaces open with no schedules. Restoring a v1.5 backup clears newer settings absent from the file. SQLite remains at version 2 and JSON at version 1. Avoid reopening v1.6 data in older clients that discard these optional fields.

## v1.5 storage

The native schema version is 2. Portable JSON retains version 1. The two versions evolve independently. SQLite runs on the device and IndexedDB backs the browser preview. Both use the same row mapping in `src/rows.ts`.

The application stores one row per entity with an ID, a stable ordering position and a validated JSON payload. The following tables and corresponding browser object stores cover the working data.

- `profiles` contains the local profile, active programme, currency, scoring weights, notification preferences and financial assumptions.
- `programmes`, `tasks`, `task_occurrences`, `habits`, `habit_logs`, `goals`, `check_ins` and `reminders` hold planning and accountability data. Task occurrence overrides use the original date. Moves remain part of the task.
- `scores` stores current results. `score_audit` uses the revision position as its key because several revisions can share the same score ID.
- `accounts`, `transactions`, `budgets` and `records` contain financial data and the individual tracker entries. SQLite views `investments` and `attachments` expose investment accounts and file ownership without keeping two writable copies. Binaries stay in the private directory.
- SQLite `revision` and `recovery` hold concurrency and restore state. IndexedDB uses `meta` for these values.

## Upgrade and recovery

1. Close older tabs before upgrading. Export an up-to-date JSON file if practical and retain original receipts and photos separately. The local upgrade needs temporary space for both representations.
2. SQLite reads and validates the old workspace inside an exclusive transaction. It creates the new tables and indexes, batches inserts and reads the rows back. It checks all collections, order, balances and complete reconstructed state. Only after verification does it drop the old row and commit the new version. A failed migration rolls back. Newer schema versions are rejected.
3. On the web, IndexedDB imports the old workspace and previous recovery file together. The original localStorage entries are removed only after successful verification and commit. Open the same origin and browser profile to access existing data.
4. Startup validates the full workspace. A normal edit validates new rows and affected relationships. Mutation of audit history is blocked. An earlier ledger edit triggers chronological replay. A strictly appended batch can reuse validated ending balances. Every write checks the revision before committing.
5. Use **More → Backup & recovery** to replace data or recover a previous workspace. Restore retains the current device lock, disables reminders and saves the previous state atomically. Native recovery keeps attachment references on that installation. Browser recovery holds one previous workspace. Explicit erase clears these recovery copies.

## Query paths

Storage reads use batches of 1,024 rows. Transaction and record lists page through the matching date indexes in groups of 40, preserving original order within a date. Global search indexes adjacent character pairs per immutable collection, then checks exact substrings in the smallest candidate list. Advanced reports use the validated in-memory snapshot. Cold start and restore still scale with total workspace size. SQLite expression indexes also support programme, account, habit, budget and linked-activity lookups.

| Logical entity | Identity and link |
|---|---|
| Profile and preferences | Singleton per installation |
| Programmes | Unique ID. Profile chooses the active programme. |
| Tasks and occurrence states | Task ID plus programme. Occurrence key combines task ID and the original local date. An optional date override reschedules just that occurrence. |
| Linked activity | A tracker record can link to the task ID and original occurrence date, with a snapshot of planned minutes. Its own date records when the work happened. One entry per linked task occurrence and log date. |
| Habits and logs | Habit ID plus programme. Logs link back to a habit. |
| Goals and records | Record ID plus programme, including domain-specific type and approved fields. |
| Scores and score audit | Daily score per programme/date, saved criterion weights and rule ID, and previous versions when corrected. |
| Check-ins and reviews | Programme, local date and review type, with UTC save time. |
| Accounts and ledger | Account IDs map to posting sources and destinations. Amounts are integer minor units. |
| Budgets and assumptions | Budget category entries by month. Planning assumptions include reserve, SIP, allocation, and estimates. |
| Reminders | Stable rule ID with local time, recurrence and destination. |
| Attachment references | Randomized filenames resolved only within private native app storage. Binaries are stored outside SQLite. |

Calendar keys use `YYYY-MM-DD` in the current programme timezone. Events requiring a timestamp use UTC ISO 8601. Opening balances are signed and liability openings are non-positive.
