# Test plan

## Automated

- Strict TypeScript and Expo ESLint checks.
- Node tests for card purchase and repayment, cash transfers, investment transfers, reserve protection, integer money, ledger replay, historic score weights, normalised rest/excused scoring, date validation, leap years, schedule overlap, timezone-based month-end notifications, safe exports, backup validation and evidence-based opportunity scoring.
- Real SQLite integration test for DDL migration, prepared writes, invalid JSON rejection and durable read after reopen.
- Run `python tests/browser_v22.py http://127.0.0.1:4322` against an exported build served by `python preview.py 4322`. The test covers Today, Plans and History, a 30-day programme, linked activities, persistence, quick entry, pause and resume in light and dark themes. Older browser scripts that use five tabs describe their original releases.
- Run `python tests/browser_migration.py http://127.0.0.1:4322` to check existing data and exported records after upgrade.

## v2.9 Performance

Run `node --experimental-strip-types tests/benchmark-v29.mjs --timing` on the same machine for both revisions, copying the harness into the previous revision's tests directory. It uses synthetic 1,000 and 10,000 row collections, one warm-up and seven timed passes. Omit `--timing` for a deterministic Fast Anything comparison. Compare whole workloads with `fast-anything guard --base HEAD --runs 9 -- node --experimental-strip-types tests/benchmark-v29.mjs` from a benchmark checkout containing the same harness on both sides.

Run the v2.9 Node tests and `python tests/browser_search.py http://127.0.0.1:4333` against a local web export. Check that searches entered immediately, after warm-up and after reopening return the same records in both themes. On an Android device use a backed-up v2.8 workspace, verify retained records, test offline launch, add and undo a Business expense, then check search after changing privacy mode.

## v2.8 Business

Run `python preview.py 4332` on the web export and `python tests/browser_business.py http://127.0.0.1:4332` in another terminal. Check both themes and narrow screens. Exercise both starting options, the amount keypad, calendar and manual date, separate and combined totals, reload, Undo, history filters, monthly drill-down and edits. Pass an optional output directory for sample screenshots. Run the v2.1 and v2.6 browser checks for the older Business tools.

For a phone upgrade, keep an invoice and a partial payment from v2.7. Confirm both appear under the same owner in the ledger. Check the verified payment in Earlier records, name that business, and verify that its outstanding balance survives a restart. Try the number pad, date picker, hardware Back and keyboard on the smallest supported phone.

## v2.7 Fitness

Serve the web export with `python preview.py 4331` and run `python tests/browser_fitness.py http://127.0.0.1:4331`. Check light and dark layouts, quick entries, repeat, partial nutrition, same-day weight choices, sets, undo, stock and goal persistence. On Android, verify the save button stays above the keyboard, Back dismisses only the current sheet, and a private photo remains linked after updating a weight. Check older fitness records and goals after an upgrade.

## v2.6 Appearance and navigation

Run `python tests/browser_v26.py http://127.0.0.1:4322` against the web export. This checks an existing workspace in light and dark modes, time groups, completed items, adding a recurring task through the pickers, opening its date, saving OLED with compact spacing and a blue accent, reloading and visiting the trackers. Provide a second argument for a screenshot directory. On Android, verify system theme changes, large text, keyboard entry and the back button in nested sheets.

## v2.5 Everyday use

Run `python tests/browser_v25.py http://127.0.0.1:4322` with the exported app running. Check first use, shortcuts after reload, Add, completion and undo, progress, notification filters, Calendar and Day, a workout, larger text, reduced motion, Study now and a custom routine with an optional reminder. The browser uses synthetic data in light mode at 390 px and dark mode at 320 px.

On Android, repeat with TalkBack and large device fonts. Check long press, swipe, the equivalent task menu controls, timer navigation, reminder actions, app resume across midnight and the privacy setting on Today and History. Confirm a snoozed alert appears once, leaves the queue when completed and does not fire again.

## v2.4 Study

Run `npm test` and run `python tests/browser_study.py http://localhost:4327` against a local web export served by `python preview.py 4327`. The mobile browser tests cover both themes, custom subjects, creating a daily plan, manual time, subject notes, revision, flashcards, exam scheduling, test results, timer recovery and automatic countdown logging.

## v2.3.3 Automatic updates

Run `bash tests/push-android.sh` to test real pushes to a temporary bare repository using a simulated APK builder. On a test phone check that Today offers a newer release after foregrounding, stays quiet offline and hides the offer after installation. Recheck records and the version after the Android installer completes.

## v2.3.2 Android updates

Run `python tests/browser_updates.py http://localhost:4325` against the local export. This simulates offline, current and newer versions in both themes. On Android, test an upgrade from an older preview, then check the live feed. For the next signed build verify permission denial and retry, installer cancellation, installation and retention of records. A truncated, wrong-package, differently signed or older APK must never reach the installer.

## v2.3.1 Finance

Run `python tests/browser_finance_entry.py http://localhost:4324` and `python tests/browser_finance.py http://localhost:4324` against an export served by `python preview.py 4324`. The first checks a new workspace in both themes, including decimal precision, cash creation, a transfer to a new account, a bill, budget, split, goal, percentage totals and reload. The second checks offline schedules, statements, investments and debt payoff with existing records. Run `node --experimental-strip-types tests/benchmark-finance.mjs` to exercise the overview calculations on 10,000 synthetic transactions.

## v2.3 reminders

Run `npm test` and `python tests/browser_v23.py http://localhost:4323` against a local web export served by `python preview.py 4323`. Check task order after reload, upcoming alerts after completion, interval schedules, templates and scheduled breaks. Repeat the v2.2, picker and workspace migration browser checks.

On Android, test notification buttons while the app is closed and locked. Verify that offline speech requires microphone permission and that typing works when speech is unavailable. Test a reboot, a dismissed notification, exact alarm denial and cancellation of a snoozed alert after completion.

## Pickers and device checks

Run `python tests/browser_v21.py http://127.0.0.1:4321` against the web export. It checks leap day, manual edits, cancellation, exact times, weekday selection, finance months, reminders and a career revision date in light and dark themes.

Run `python tests/browser_v20.py http://127.0.0.1:4320` against the web export to exercise Home shortcuts, habit completion and undo, indexed search, deletion, reload, recovery and dashboard navigation.

Use an authorized USB test phone with Android platform-tools on PATH. Back up v2.8.0 first. Run `python tests/android_device.py --upgrade /path/to/WealthOS-v2.9.0-android.apk` to check an in-place update. For an existing v2.9.0 installation omit the upgrade flag. The script checks the version, launch, date and time entry, widget registration and active test alert. Verify the retained records, widget counts, privacy behavior and notification tap on the device when prompted. An absent device leaves this check pending.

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

## v1.6 finance and Android updates

- Run `npm test` and review `tests/finance16.test.mjs`. It covers payday boundaries, late and partial payments, leap years, duplicate submissions, payoff limits, XIRR, private reminder grouping, budget thresholds, subscriptions and SQLite compatibility with v1.5.
- With the web export served by `preview.py`, run `python tests/browser_finance.py`, `python tests/browser_smoke.py` and `python tests/browser_migration.py`. Each accepts a base URL as its first argument. The finance journey can save synthetic mobile screenshots in a directory supplied as the second argument.
- Use the signed preview build script in the README. Compare Android IDs, certificate fingerprints, version codes and native ABIs with the v1.5 preview. Check the archive and embedded JavaScript assets.
- On a physical phone, open v1.5 with synthetic transactions, photos, scores and a lock. Install the signed v1.6 preview as an update. Check all records and attachments, make a scheduled posting in airplane mode and verify it after a force-stop. Test quiet hours and payment reminders with the app backgrounded. Confirm the v1.2 app remains separate.

## v1.7 planning and finance

- Run `npm test` and `npm run benchmark`. The planner workload includes 10,000 tasks and 10,000 focus sessions. The benchmark measures Node calculations without rendering, disk or native bridge costs.
- Run `python tests/browser_v17.py http://127.0.0.1:3000` and `python tests/browser_planner.py http://127.0.0.1:3000` against the web export alongside the smoke, migration and finance journeys.
- On a phone, install over the signed v1.6 preview and compare balances, recovery copies, photos, attachments and scores. Test the drag handle with touch and reschedule via notification. Pause a timer, force-stop and relaunch. Let a second interval finish while the phone is locked. Check one saved session, break timing, quiet hours, snooze, denied permissions, offline restart and time-zone changes.

## v1.8 career, payment corrections and private recovery

- Run `npm test` for new learning links, spaced reviews, time corrections, displacement history, dependency cycles, goal progress, payment reversals, split refund limits, salary scenarios, backup authentication and reminder privacy. Check linked records after a save and reopen with the previous SQLite and IndexedDB formats.
- Serve the production web export with `python preview.py 3000` and run `python tests/browser_v18.py http://127.0.0.1:3000`. This exercises role setup, Java roadmap creation, attempts, scheduling, templates, search, salary scenarios, splits, refunds and an encrypted backup restored after download. Rerun the earlier browser journeys on the same export.
- On Android, update a signed v1.7 installation with synthetic records. Verify package, signer, attachments, reminders and scores. Add a widget and check counts after leaving the app. Verify privacy mode, app lock, next-day rollover and launcher resizing. Check that resuming a timer late does not grant unattended cycles.
- On mobile, create an encrypted archive with a certificate, receipt and private photo, then restore it on a clean installation. Verify fresh file names and working previews. Check wrong passphrases, a modified archive, a missing attachment, low space and the 20 MB limit. Confirm no replacement occurs on failure.
