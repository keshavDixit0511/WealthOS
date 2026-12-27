# Known limitations

- Scope includes core local workflows across the five pillars and editable registers. The master specification also calls for specialized workflows, including spaced-repetition automation, more detailed workout programming, sophisticated offer and business reporting, and automated annual narrative reports.
- Executive Coach is manual. AI API proxy, provider billing, Supabase authentication/sync, merge-conflict resolution, bank feeds and Android usage statistics are unimplemented.
- Backups and reports are manual, readable files. Native attachment binaries are intentionally excluded. SQLite integrates with the OS sandbox without additional app-managed database encryption.
- The browser preview supports most entry and reporting workflows. Native notifications, biometrics, and attachment storage require a mobile build.
- The notification scheduler maintains a rolling queue. Mobile operating systems control delivery time and background limits. Exact alarms are outside the current permission set.
- SQLite and IndexedDB store indexed rows. Startup, exports and restores still require a complete workspace in memory. Large history searches scan the relevant in-memory collection. On the web, use one active editing tab. A conflicting save is rejected and requires a reload.
- Ledger begins at the configured opening baseline. Historical chart values use those openings for all displayed dates. The app applies no foreign-exchange conversion. Change currency before entering money. Existing balances and plans cannot be converted in place.
- Android and iOS SDK behavior can differ. See the release verification recorded in the implementation status.
- v1.6 cash projections depend on manual entries. A schedule produces a pending occurrence for confirmation. Statement data covers the latest cycle per card. Avoid entering a single commitment as both a bill and a schedule. Imported payments require manual reconciliation with schedules.
- Debt projections assume monthly compounding with fixed minimum payments. Investment performance supports an opening cost, contributions and manual valuations. Withdrawals, dividends, quotes and tax calculations are outside this model.
- Budget warnings are in-app. Optional bill notifications group by due date and use the existing bounded mobile queue. Delivery depends on system permissions and quiet hours.
