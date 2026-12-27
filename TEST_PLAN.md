# Test plan

## Automated

- Strict TypeScript and Expo ESLint checks.
- Node tests for card purchase and repayment, cash transfers, investment transfers, reserve protection, integer money, ledger replay, historic score weights, normalised rest/excused scoring, date validation, leap years, schedule overlap, timezone-based month-end notifications, safe exports, backup validation and evidence-based opportunity scoring.
- Real SQLite integration test for DDL migration, prepared writes, invalid JSON rejection and durable read after reopen.
- Browser journeys across all five tabs, including task creation and completion, date-specific saved edits, INR transaction entry, theme persistence, local backup import and export.

## Android device matrix

- On Android 7+ install the APK and launch without Metro. Record an expense and task while in airplane mode, force-stop, relaunch and verify both.
- Grant or deny local notifications, set a near-term test reminder, verify that it opens the right tab, then disable or snooze it. Test quiet hours crossing midnight.
- Enable and verify the app lock, then background and reopen the app. On a device without authentication configured, confirm the UI explains that dependency.
- Add and delete an attachment. Check that deleted images are no longer available in the app and that exported JSON excludes private files.
- Exercise font scaling, touch targets, reduced motion, keyboard and back-button behaviour. Check dark, light and system theme on both compact and large displays.

Run the browser journey with Python Playwright and Chromium installed.

```sh
npm run build:web
python preview.py 3000
# In a separate terminal
python tests/browser_smoke.py http://127.0.0.1:3000
```

## v1.5 migration and performance

- Run `npm test` for SQLite round trips, rollback, invalid links, optimistic revisions, browser quota failures, audit preservation, calendar boundaries, chart parity and repayment validation.
- Run `npm run benchmark` for the median of seven measured iterations after warmup with 10,000 synthetic transactions. This compares a simulated full validate/serialize/SQLite write with incremental saves and compares repeated daily replay with the single-pass chart. Node in-memory SQLite excludes native bridge, device disk and render costs.
- Run `npm run build:web`, start `python preview.py 3000`, then run `python tests/browser_smoke.py` and `python tests/browser_migration.py` with Chromium and Playwright installed. The migration test creates an isolated browser profile with 2,000 transactions and 81 study sessions. It checks indexed pages, cross-page search, reload and full exported data.
- Before distributing an APK, upgrade an existing signed v1.4 installation with synthetic attachments, score corrections, same-day repayments and a prior recovery copy. Verify balances, links, audit counts and recovery after restart in airplane mode. Repeat with low storage and check that the original data survives a failed upgrade.
