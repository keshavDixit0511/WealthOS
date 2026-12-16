# WEALTH OS · 365-Day Transformation

**Build Discipline. Build Value. Build Wealth.**

An Android-first React Native app for running a private, five-pillar transformation programme. The default programme runs from 1 January through 31 December 2027 in Asia/Kolkata. INR is the default currency.

The app uses local SQLite on Android and iOS. Core tracking, reminders, exports and the manual Executive Coach have no service or subscription cost. No account, remote database or API key is required. The browser preview uses browser storage for evaluation.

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

## Before using the figures

Visit **Track → Finance → Accounts** to enter your opening balances. The starter programme has generic plans and zero opening balances. You can import a private backup locally through **More → Backup and restore**.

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

## Public build profile

Set `EXPO_PUBLIC_WEALTH_STARTER_TEMPLATE=0` before building to start with an empty programme and onboarding. To configure a reusable signing identity on your own machine, create a key with `keytool -genkeypair -keystore wealth-os-release.jks -alias wealth-os -keyalg RSA -keysize 4096 -validity 10000`. Configure the release signing block in your Android build to use that key and read its passwords from private local Gradle properties or your build environment, then rerun the release build. Verify the result with `apksigner verify --verbose path/to/app-release.apk`.
