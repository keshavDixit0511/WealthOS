# User guide

1. Open **Home** for the next commitment and today’s three priorities. Check off a task or tap an unfinished priority’s title to record actual minutes in its pillar tracker.
2. Use **Plan** to add a task and switch between **Day**, **Week** and **Month**. Open a task to move it. **Move task → Tomorrow** keeps the original time. **Undo** restores the prior slot if it is still available. A move changes just the selected occurrence of a recurring task. **Goals & routines** opens the wider calendar, habits, plans and check-ins.
3. Use the floating **+** on any of the five tabs. You can log an unplanned activity or choose **Log a planned task**. Saving a linked entry updates both places. Editing minutes on the same day updates that day’s entry. Logging again on a later day preserves both dates.
4. **Insights** shows performance over seven days, 30 days or the current calendar year. Missing reports appear as dashes. Scroll down for study minutes and recent activity. Open **Programme** for performance scoring, reporting coverage, financial trends and exports.
5. Review opening assets and debts under **Track → Finance → Accounts**. Use the grid button to switch pillars. Negative balances represent liabilities. Use a card purchase for card spending and a card repayment for paying down the card.
6. Under **More → Settings**, open your profile to change **Theme** or time zone. **Programmes** lets you activate or create a programme. Notifications, app lock, and backup and restore are also in Settings.
7. Save a private local backup before replacing the workspace. Restoring replaces existing records and disables reminders.

Course CSVs need a `title` header. Other columns correspond to the course form labels. Statement CSVs use `date,title,type,amount,from,to,category,reference`. Use exact account names and in-app transaction types, positive amounts in major currency units, and dates in `YYYY-MM-DD`. Where the bank supplies a stable reference, retain it for duplicate detection.

## Backup and recovery

Open **More → Settings → Backup and restore**. Exported JSON is readable and limited to 20 MB. Keep photos and receipts separately if you plan to move devices. The local workspace can reopen beyond the portable limit. Invalid legacy values, including fractional bill amounts in minor units, must be corrected before exporting a validated backup.

To undo a restore, choose **Recover** and type **RESTORE**. Mobile copies retain attachment links on the original device. The browser keeps one previous saved workspace. Re-enable reminders after restoring. Erasing local data deletes recovery copies too.

## Financial assumptions

Set currency before entering money. For the planned monthly surplus use **SIP** or **SIPs** as the category for a budgeted investment contribution. The calculation subtracts the larger of this category total and the configured SIP, plus all other budget categories. Use **Copy budget** to reuse the most recent earlier budget. Imported historical debt payments may fall below protected cash. The import result lists each shortfall for review.
