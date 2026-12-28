# Security and privacy

Tracking data is local by default. Android and iOS store the SQLite workspace in the app sandbox, with the operating system’s normal storage protections. The optional app lock gates the native UI through the device’s enrolled authentication. The application database is a standard SQLite file without an additional application-managed encryption key. Browser preview uses IndexedDB on the current origin and has no device lock.

Android OS backup is disabled. The app has no analytics service, paid API, cloud account or remote sync. Never enter bank credentials, OTPs, card PINs, CVV or employer confidential information.

JSON backups, CSV and HTML reports are readable by anyone with the file. Exporting uses a file download or the operating-system share sheet, which you control. Private attachments are stored separately and excluded from JSON backup. Restoring JSON ignores incoming file links, keeps the device's current lock setting and disables reminders. Native restore saves the previous workspace and attachment links in private SQLite storage. Local recovery swaps the chosen copy with the live workspace. Browser storage retains one previous workspace after a full restore. Daily snapshots and deleted items use the same local storage protections as the main workspace. They are excluded from portable exports. Unlinked files can remain while a recovery copy references them. Erasing local data also erases recovery copies and native attachments. Externally exported files remain under your control.

When the native lock activates, the app removes both the navigation tree and dialog views. Unsaved edits may reset. If storage validation fails on startup, raw recovery export requires device authentication on mobile. Keep that file private even if the app cannot parse it.

The source uses a neutral starter programme. Keep personal backups and any customised seed data outside public repositories and release bundles. Store release signing credentials outside the repository. Only use files and apps you trust to open an exported statement, report, or receipt.
