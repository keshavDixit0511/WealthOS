# WealthOS

**Plan your day, log what you actually did and review your week offline.**

WealthOS is an Android-first planner for career, finance, fitness, business and discipline. It keeps your records on your device. You can track goals, schedule reminders and export reports without an account, subscription or API key.

**React Native · Expo Router · TypeScript · Zustand · Zod · SQLite**

## Android updates

[Download the signed Android preview](https://github.com/keshavDixit0511/WealthOS/tree/android-downloads). Keep the existing preview installed. From v2.3.2, use **More → Check for updates**. From v2.3.3, Today also offers an update automatically when it finds a newer version. Android may ask you to allow installs from WealthOS. Confirm the update in the system installer. Checks send no personal records to GitHub.

## Start with one thing in v2.6

- **More → Appearance** lets you follow the device theme or choose Light, Dark or OLED. Choose an accent colour, spacing, larger text and reduced motion, then tap **Save appearance**.
- **Add → Task** offers separate date and time pickers, keyboard entry, repeat and priority settings. Tap a day on the week strip to review its entries. Expand **Completed** to see finished tasks.

- Tap **Add** from any main screen to save a task, habit, activity, expense or study session. A new install starts empty and follows the device theme and time zone.
- **Today** shows your progress and next timed action. Pick up to four shortcuts or leave the defaults. Tap a task to finish, hold to edit or swipe left to reschedule.
- **Plans → Make a plan** lets you name an action, choose days and optionally set a reminder at review. Add more actions whenever you like.
- **History → Day** shows your timeline. Use **Calendar → Show** to find bills, study deadlines or reminders. Week and Month compare planned days with days you logged.
- **More → Personalise Today** changes shortcuts, section order, visibility, text size and motion. **Find a tool or entry** searches tools and local records.

## Set a reminder

Tap the bell to see upcoming, missed or snoozed reminders. Missed alert history requires the Android preview. Give a task a time and turn on **Remind me**. For a repeatable action, open **Plans → Manage**, tap the action and choose a time, several times or an interval. In **More → Reminders**, grant permission and check **Upcoming reminders**. Android preview users can also review missed alerts and check whether precise timing is available. See the [reminder guide](docs/USER_GUIDE.md#reminders).

## Plan a week

In **More → All tools → Planner**, set daily capacity and review seven-day recovery suggestions. Use **Routines** to prepare repeatable blocks and **Hourly** to move a single occurrence. Start a focus session from **More → All tools → Focus**, then open **Insights → Productivity** to compare planned and actual time. Everything works locally.

## Plan a salary cycle

Open **More → Finance → Cash plan**, add a salary and upcoming payments, and review the next 30, 60 or 90 days. Confirm entries after they post. The [user guide](./docs/USER_GUIDE.md) covers statements, payoff scenarios, returns and backup verification.

## Try a study session

Go to **More → Study → Start now**. Tap **Finish and log** to save a stopwatch session. **Timer options** offers a countdown or Pomodoro cycles. If you studied earlier, tap **Log study** and enter minutes. Choose **More details** for the date, start time or a note about where you stopped.

- **Today** shows your target, next topic, reviews and deadlines. Use the settings icon for your daily goal and optional alerts. Leave a time blank to turn off that alert.
- **Subjects** lets you add your own course or exam. Open it to add topics, chapters or subtopics. **Plan by deadline** divides unfinished work across the days left. A topic starts with a 30-minute estimate. Tap **Edit** to change it. Mark topics complete when you feel ready.
- **Revision** brings back studied topics and flashcards. Try answering before you reveal the answer. Choose **Again**, **Good** or **Easy** to set the next review.
- **Progress** shows study time, distractions and mock test results for today, seven days or 30 days.

To count new sessions toward a daily plan, open a subject and tap **Edit**. Link an existing Time action or create a daily plan. The link applies on scheduled days. You can pin Study under **More → Personalise Today**.

## How offline saves work

The [Zustand store](./src/store.ts) queues edits so each change starts from the last saved state. It validates the next state with [Zod](./src/domain.ts), writes it to storage and only then updates the UI. If a write fails, the previous state stays visible and the next edit can still run.

- [Native storage](./src/persistence.ts) uses SQLite on Android and iOS. The [web preview](./src/persistence.web.ts) uses IndexedDB. [Upgrade and recovery](./DATABASE_SCHEMA.md) describes the automatic upgrades through v1.8. Close older tabs before upgrading.
- [Core tests](./tests/core.test.mjs) and [storage tests](./tests/storage.test.mjs) cover application logic and persistence.

## Data and privacy

There is no automatic cloud sync or bank connection. Plain JSON and reports are readable, so keep them private. Encrypted archives can include private attachments on mobile. Keep your passphrase separately. The native database relies on the operating system’s sandbox without additional app-level encryption.

## Quick start

Use Node.js 24 LTS and npm to try the browser preview.

```sh
git clone https://github.com/keshavDixit0511/WealthOS.git
cd WealthOS
npm ci
npm run web
```

A first expense can use Cash. Confirm your currency before saving. Enter your opening balances in **Finance → Accounts** before relying on the totals. To restore a local backup, open **More → Backup & recovery**.

## Run from source

Install Node.js 24 LTS and npm. For native Android, also install JDK 21, Android Studio’s SDK Tools, Android SDK Platform 37.0, Build Tools 37.0.0 and 36.0.0, and NDK 27.1.12297006. Set `ANDROID_HOME` to the SDK directory and `JAVA_HOME` to a complete JDK containing `javac`.

```sh
npm ci
npm run typecheck
npm run lint
npm test
```

To develop with a connected Android phone or emulator, enable developer options and USB debugging on the phone. Then run:

```sh
npx expo prebuild --platform android
npm run android
```

The development build uses Metro. For an offline-installable release variant using Expo’s local test signature:

```sh
npx expo prebuild --platform android
cd android
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
```

On Windows use `gradlew.bat`. The default output path is `android/app/build/outputs/apk/release/app-release.apk`. Install a verified local file with `adb install -r path/to/app-release.apk`, or open the APK on your phone and approve Android’s install prompt for the app that opened it. The local test signature is for personal testing. If you later distribute a public update, create your own release keystore with the free JDK `keytool`, set up Gradle release signing, and keep the key and passwords outside version control. Google Play enrollment has a separate registration fee. Direct installation uses no Play developer account.

To run the browser version, use `npm run web`. To export static assets, use `npm run build:web`. The included `preview.py` can serve those assets locally.

## Project guide

- [Product specification](PRODUCT_SPEC.md)
- [Architecture](ARCHITECTURE.md)
- [Implementation plan](IMPLEMENTATION_PLAN.md)
- [Database schema](DATABASE_SCHEMA.md)
- [Security and privacy](SECURITY.md)
- [Test plan](TEST_PLAN.md)
- [Implementation status](IMPLEMENTATION_STATUS.md)
- [User guide](docs/USER_GUIDE.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Future roadmap](docs/ROADMAP.md)

## Signed Android preview update

For the separate Android preview installation, use the original preview signing identity and the previous signed APK. Keep both signing files outside Git. With dependencies installed and the Android SDK configured, set `WEALTH_KEY_DIR` to the private directory containing `preview.p12` and `preview.pass`. Set `WEALTH_PREVIOUS_APK` to the last trusted signed preview APK. Run `bash scripts/build-preview.sh` from the repository root.

On the configured signing machine, commit your changes on `main` and run a normal `git push`. When Git records a successful push to `origin/main`, the local hook builds the APK, signs and verifies it, and publishes the APK and `android-downloads/latest.json` together. Keep your working tree clean until the push returns. Each new commit gets a higher build number and at least a patch increase, without another commit on `main`. The app reads the installed version from Android.

The hook runs in the configured checkout only. GitHub web edits and other clones do not have access to its signing identity. To configure another trusted checkout, install `scripts/reference-transaction` as an executable Git hook after checking for existing hooks. Put the signing environment exports and `WEALTH_ORIGIN` (the exact origin URL) in the private file `.git/wealthos-release.env`. Use Node 24, Git with reflogs enabled, and the preview's Android SDK. Keep signing material outside Git.

A failed Android release leaves the pushed source on GitHub and the previous download available. Inspect `.git/wealthos-release.log`. To retry with the same environment, use `npm run push:android`. The publisher skips a previously published commit.

The script updates generated Android release files to use `app.wealthos.tracker.preview`, the preview scheme and a versioned launcher label. It verifies the new APK against the previous one and writes the result to the parent directory or `WEALTH_OUTPUT_DIR`. Keep a secure, separate backup of the signing material. The original production package uses a different certificate.

## Public build profile

To configure a reusable signing identity on your own machine, create a key with `keytool -genkeypair -keystore wealth-os-release.jks -alias wealth-os -keyalg RSA -keysize 4096 -validity 10000`. Configure the release signing block in your Android build to use that key and read its passwords from private local Gradle properties or your build environment, then rerun the release build. Verify the result with `apksigner verify --verbose path/to/app-release.apk`.
