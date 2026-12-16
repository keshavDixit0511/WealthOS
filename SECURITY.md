# Security and privacy

Tracking data is local by default. Android and iOS store the SQLite workspace in the app sandbox, with the operating system’s normal storage protections. The optional app lock gates the native UI through the device’s enrolled authentication. The application database is a standard SQLite file without an additional application-managed encryption key. Browser preview uses browser local storage and has no device lock.

Android OS backup is disabled. The app has no analytics service, paid API, cloud account or remote sync. Never enter bank credentials, OTPs, card PINs, CVV or employer confidential information.

JSON backups, CSV and HTML reports are readable by anyone with the file. Exporting uses a file download or the operating-system share sheet, which you control. Private attachments are stored separately and excluded from JSON backup. Restoring a workspace clears its previous attachment files and resets device-specific permission and lock settings.

The source uses a neutral starter programme. Keep personal backups and any customised seed data outside public repositories and release bundles. Store release signing credentials outside the repository. Only use files and apps you trust to open an exported statement, report, or receipt.
