# WEALTH OS product specification

This document maps the main requirements for WEALTH OS to the application. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for verification and unfinished scope.

| Area | User outcome |
|---|---|
| Programme | Prepare before 1 Jan 2027, run an annual programme through 31 Dec 2027, and keep separate programmes in future years. Record coverage and performance against a 90% target. |
| Home | See the programme day and progress, score and streak, priority tasks, five pillars and accountability check-ins. |
| Plan | Schedule tasks by date and time, reuse routines, track habits and review time-based milestones. Record actual, partial, rest and excused outcomes. |
| Track | Enter and review career, finance, fitness, business and discipline records. Keep business finance separate and treat all unverified assumptions as provisional. |
| Finance | Keep signed account balances and integer minor-unit transactions. Moves between owned accounts and liability repayments leave net worth unchanged before interest and valuation adjustments. Protect cash and essential bills. |
| Insights | Compare reporting coverage, official scores, cash flow and logged activities. Export portable CSV or HTML reports. |
| Accountability | Use briefing, checkpoint, debrief and review prompts, with timezone-aware reminders and a free manual Executive Coach. |
| Privacy | Keep core data on device with explicit local exports. Offer local device authentication and consent for private attachments. |
| Free deployment | Build locally and directly install the Android APK. No paid infrastructure or commercial API is required. |

The five pillar baseline weights are Career Growth 30, Financial Freedom 20, Fitness & Health 20, Entrepreneurship 20, and Discipline & Productivity 10. The initial targets are editable plans. Opening balances, fitness inputs, certification choices, and employment obligations require verification.

## Design references

- Material 3 informed the five-destination navigation and concise motion cues. [Navigation bar](https://m3.material.io/components/navigation-bar/overview) · [Motion](https://m3.material.io/styles/motion/overview/how-it-works)
- YNAB and Monarch informed the use of focused finance summaries, goal cards and clear distinctions between account balances and spending reports. [YNAB features](https://www.ynab.com/features) · [Monarch](https://www.monarchmoney.com/)
