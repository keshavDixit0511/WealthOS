This Android build installs as **WEALTH OS 1.5** alongside the original WEALTH OS app. Keep the old app installed. The two apps have separate local storage and do not sync.

- Switch between light and dark themes, use the daily dashboard and log activity from any tab.
- Browse paginated histories and search your records.
- Save edits using indexed offline storage with recovery support.

### Install and copy your data

Download **WealthOS-v1.5.0-android.apk** and open it on a 64-bit ARM or x86 Android device running Android 7 or later. The build uses a separate application ID (`app.wealthos.tracker.preview`) and signing certificate. It cannot update the v1.2 app in place.

To copy your data, use **More → Settings → Backup and restore → Export local backup** in the original app. Keep the JSON file private. In WEALTH OS 1.5, open **Backup and restore → Choose backup file**, select that file, type **RESTORE** and confirm. Do this before entering new records in v1.5 because the import replaces its workspace. Check your records before relying on the new copy.

Photos and receipts stay in the original app. Set up your app lock and reminders separately. The APK has not been tested on a physical phone.

[Source commit](https://github.com/keshavDixit0511/WealthOS/commit/e45d474c89ea4f4c02d8aae6c6c801e846d92b2a)

APK SHA-256 `585ffc9dfd6907aaf91fb30cf4983a14cf8d7ab739683efb1333cfb3bb63bbff`
