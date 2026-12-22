# Database schema and migrations

Android and iOS use native SQLite in the app’s private data directory. The initial migration is in `src/migration.ts`. It creates the singleton `workspace` table with an integer primary key, a valid JSON document and a UTC modification time, then sets `PRAGMA user_version = 1`. Migration runs in an exclusive transaction. Saves update the entire validated document with one bound SQL statement.

The initial release uses equivalent entities within a versioned document. Zod enforces scalar constraints. Domain validation enforces unique IDs, active programme selection, references, eligible score dates and ledger integrity. A future migration can normalize high-volume entities without changing the public UI or data-entry rules.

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
