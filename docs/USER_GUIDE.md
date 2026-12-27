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

## Finance in v1.6

1. Verify bank, cash and savings openings in **Track → Finance → Accounts**. Enter loans and cards as negative balances. Set the protected reserve in **Edit targets**.
2. Open **Cash plan → New schedule** and select **Salary**. Set the next payday, frequency, deposit amount and destination. Add regular expenses, subscriptions, loan principal and investment contributions separately. The salary target under **Edit targets** remains a budget assumption.
3. Tap a schedule to record the actual amount and posting date. Choose **Skip** if the payment was imported or already entered. Both actions advance the next date. A monthly payment on the 31st falls on the last day of shorter months and returns to the 31st when possible. Editing or deleting a posted transaction leaves the schedule unchanged. Edit the next date to undo a skip.
4. Add each obligation only once. Use **Add bill** for a one-off bill and mark it paid when posted. Enter ordinary currency units, for example 125.50 for ₹125.50. Enter loan interest separately from principal. The recurring label on a transaction alone creates no schedule.
5. **Safe to spend** deducts the reserve, overdue bills, unpaid statements, scheduled outflows and future recorded outflows through the next payday, inclusive. Without a salary schedule the window ends this month. Emergency savings and expected income are excluded. Tap the amount for the breakdown. Manual loan repayments protect essential commitments. A card shortfall requires explicit confirmation. Historical imports show warnings.
6. Use **Cash plan** to switch between 30, 60 and 90 days. Dots mark payments and income. Tap a date to inspect estimated closing cash. Previously missed income is excluded and overdue outflows count today. The estimate depends on the commitments you entered. Review overdue schedules before making spending decisions.
7. **Alerts and reminders** sets the category warning threshold and optional payment reminders. Enable device notifications under **More → Settings**. Reminders use the programme time zone and respect quiet hours. Open the app regularly to refresh the rolling queue.
8. **Cards** stores the latest statement per account. Include carried debt in the new balance. Card repayments after the closing day reduce the statement balance and minimum. Purchases after closing contribute to utilization and the next statement. Enter a card repayment only once.
9. **Payoff** compares highest APR first with smallest balance first. Enter each APR and minimum, then vary the household payment budget and extra monthly amount. The comparison assumes fixed rates, monthly interest and no additional borrowing.
10. **Investments** uses a dated opening cost, posted contributions and manually recorded values. **Update value** posts only the difference as a gain or loss. Annualized return uses a 365-day year and the latest recorded value as today's valuation. A dash means the available dates and cash flows do not support a rate.
11. **Budget** shows category usage and the top spending changes compared with the same elapsed period last month. For existing merchants, the transaction editor offers the most recent matching category. Apply it with a tap.

## Updating from the v1.5 Android preview

Export a private backup first. Open the signed v1.6 APK over **WEALTH OS 1.5** and choose **Update**. Keep the existing app installed. If Android refuses the update, stop and check the package and signer. The original v1.2 installation stays separate.

When importing a file or selecting a recovery copy, review **Current → Replacement** before entering **RESTORE**. Verify the currency, net worth and record counts. Validation checks structure, financial relationships and amounts. A valid file may still contain the wrong data.
