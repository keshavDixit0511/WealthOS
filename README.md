# WEALTH OS Android downloads

[Download v2.0.0 (APK)](https://raw.githubusercontent.com/keshavDixit0511/WealthOS/android-downloads/WealthOS-v2.0.0-android.apk) · [Previous v1.9.0 preview](https://github.com/keshavDixit0511/WealthOS/releases/tag/v1.9.0-preview.1)

## Updating from v1.9

Export a backup in **More → Settings → Backup and restore** and keep it somewhere safe. Open the APK and tap **Update**. Keep the existing preview installed to preserve its local data.

This Android preview supports ARM64 and x86-64. Its package and signing certificate match v1.9. The original v1.2 installation stays separate.

## What's new

- Search across programmes with an on-demand index and paged results. Startup uses fewer database reads.
- Export encrypted backups up to 64 MB. Plain JSON exports retain the 20 MB limit.
- Open **More → Backups & deleted items** to preview snapshots from the last seven editing days or restore individual items from the last 100 deletions. Local recovery stays on your device.
- Use Home shortcuts for tasks, study and expenses. Check off habits directly and tap score bars or pillars in Insights for details.

All 79 automated tests and seven browser workflows passed. Upgrades from v1.9 were checked with 10,000 synthetic transactions in SQLite and IndexedDB. Installation, widget display and notification delivery still need verification on a physical Android phone.

[Source commit](https://github.com/keshavDixit0511/WealthOS/commit/f5d663b1f947efeb2dbaa6a84d5e011f9942ab57)

APK SHA-256 `ca0c46e7bad9d276d197fdfaff7679306aa442f8600994d8aa6c3a99ebeacf0b`
