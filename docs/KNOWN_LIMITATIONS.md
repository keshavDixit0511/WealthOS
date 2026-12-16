# Known limitations

- Scope includes core local workflows across the five pillars and editable registers. The master specification also calls for specialized workflows, including spaced-repetition automation, more detailed workout programming, sophisticated offer and business reporting, and automated annual narrative reports.
- Executive Coach is manual. AI API proxy, provider billing, Supabase authentication/sync, merge-conflict resolution, bank feeds and Android usage statistics are unimplemented.
- Backups and reports are manual, readable files. Native attachment binaries are intentionally excluded. SQLite integrates with the OS sandbox without additional app-managed database encryption.
- The browser preview supports most entry and reporting workflows. Native notifications, biometrics, and attachment storage require a mobile build.
- The notification scheduler maintains a rolling queue. Mobile operating systems control delivery time and background limits. Exact alarms are outside the current permission set.
- JSON state is validated and committed atomically, using a single native SQLite document. Very large datasets would benefit from per-table indexing and bounded query results.
- Ledger begins at the configured opening baseline. Historical chart values use those openings for all displayed dates. The app applies no foreign-exchange conversion. Switching to a currency with different precision requires a fresh workspace.
- Android and iOS SDK behavior can differ. See the release verification recorded in the implementation status.
