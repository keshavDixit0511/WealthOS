# Implementation plan

1. Build an Expo Router shell, local SQLite migrations, validated backup and programme seed.
2. Implement the executive dashboard, task and habit planning, reviews, score snapshots and analytics.
3. Implement signed account balances, journal entries, budget, reserve protection and financial goals.
4. Add editable career, fitness, entrepreneurship and discipline trackers with scheduled reminders.
5. Verify offline persistence, ledger arithmetic, score and calendar edge cases, import/export, responsive UI and available Android targets.

Use local records as the source of truth. Provisioning accounts, AI endpoints, APK distribution and Play registration are independent of the free local app. Android platform access and emulator acceleration depend on the build environment.
