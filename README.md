# CreditShield

Find errors on a credit report, prepare the dispute, track the RBI deadline, and see what a lower loan rate is worth.

This is the MVP described in [CREDITSHIELD_BLUEPRINT.md](CREDITSHIELD_BLUEPRINT.md). It is built with Next.js, React and TypeScript.

## Run it

Needs Node.js 20.9 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000 and choose **Try with sample data**.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests for the core rules |
| `npm run typecheck` | Checks the types |
| `npm run build` | Makes a production build |

## What it does

1. **Import.** Reads a credit report PDF and a bank statement CSV, or takes accounts typed by hand.
2. **Find errors.** Late flags on EMIs that were paid, closed accounts still shown as active, duplicate entries, and accounts the user does not recognise.
3. **Dispute.** Drafts letters to the bureau, the lender and the Principal Nodal Officer, plus a summary for the RBI Ombudsman.
4. **Track.** Counts the 21-day and 30-day limits, estimates compensation, and exports reminders to a calendar.
5. **Save.** Compares keeping the same EMI with taking a lower one, after switching costs.

## Where things are

| Path | Contents |
|---|---|
| `src/lib/rules.ts` | RBI limits and the repo rate, with sources. Update these here only |
| `src/lib/detect.ts` | Error detection |
| `src/lib/deadline.ts` | Dates, compensation and Ombudsman window |
| `src/lib/loan.ts` | Savings calculations |
| `src/lib/report-text.ts`, `statement.ts` | PDF text and CSV reading |
| `src/components`, `src/app` | Screens |

## Privacy

There is no server-side storage. Files are read in the browser, and only the extracted details are saved, unencrypted, in that browser's local storage. Full account numbers, PAN and names from the PDF are not kept. Bank statement descriptions are kept, because they are the evidence. Do not use it on a shared computer.

## Known limits

- The PDF reader was tested on generated files that use common CIBIL-style labels, **not on a real bureau report**. The user must confirm every import.
- Wrong balances and unknown enquiries are not checked yet.
- Reminders work through the calendar file. The app cannot send alerts itself.
- Working-day estimates skip weekends but not bank holidays.
- The repo rate is updated by hand in `rules.ts`.
- Data does not move between devices, and clearing browser data deletes it.

Not legal or financial advice.
