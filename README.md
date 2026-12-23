# CreditShield

Find errors on a credit report, prepare the dispute, track the RBI deadline, and see what a lower loan rate is worth.

Built with Next.js, React, TypeScript and PostgreSQL (Neon). The plan is in [PRODUCT_PLAN.md](PRODUCT_PLAN.md) and [CREDITSHIELD_BLUEPRINT.md](CREDITSHIELD_BLUEPRINT.md).

## Run it

Needs Node.js 20.9 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000 and choose **Try with sample data**.

With `DATABASE_URL` empty, the app runs its own PostgreSQL inside the app (PGlite) and keeps the data in `.data/`. Nothing else is needed to try sign-in, saving and the operations page.

## Connect Neon

1. Create a project at neon.tech.
2. Run `npm run connect` and paste Neon's connection string when asked. It saves it in `.env.local` and creates the tables. (Or paste [db/schema.sql](db/schema.sql) into Neon's **SQL Editor**.) Both are safe to run again.
3. Copy `.env.example` to `.env.local` (one is already there) and fill it in:

| Setting | What to put |
|---|---|
| `DATABASE_URL` | Neon's **pooled** connection string, from Connect. It ends in `?sslmode=require` |
| `CRON_SECRET` | Any long random text. One is already generated in `.env.local` |
| `ADMIN_EMAILS` | Who can open `/admin` (now `sure@admin.com`). Separate several with commas. If empty, the first account created becomes the admin |
| `GEMINI_API_KEY` | Optional. A key from aistudio.google.com/apikey turns on the "ask about my report" assistant with Gemini |
| `ANTHROPIC_API_KEY` | Optional. Uses Claude for the assistant instead, if no Gemini key is set |

4. Restart `npm run dev`. The footer says **Saved to your account** once you are signed in.

On Vercel, add the same settings under Project Settings → Environment Variables. `vercel.json` runs the reminder job every day at 09:00 India time.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests (rules, features and database) |
| `npm run typecheck` | Checks the types |
| `npm run build` | Makes a production build |

## What it does

| Area | Features |
|---|---|
| Report | PDF and CSV import, score history, changes since the last report, joint and guarantor accounts, interest rate worked out from the report |
| Issues | Late flags on EMIs that were paid, closed accounts shown as active, duplicates, accounts the user does not recognise |
| Disputes | Letters to the bureau, lender, Principal Nodal Officer and Ombudsman; 21-day and 30-day tracking; ₹100-a-day compensation; case history; reading a pasted reply; lender contacts |
| Loans | Repo rate check (was a cut passed on?), comparison with users with a similar score, savings calculator, prepayment planner, letter asking for a lower rate |
| Account | Sign-in, sync across devices, consents, data download, account deletion |
| Operations (`/admin`) | Cases near the deadline, import failures, reminders, lender directory, repo rate history |
| Assistant | Optional. Answers questions using a summary without names or account numbers. Needs the user's permission |

## Where things are

| Path | Contents |
|---|---|
| `db/schema.sql` | All 20 tables, with seed data |
| `src/lib/rules.ts` | RBI limits, with sources |
| `src/lib/detect.ts`, `changes.ts`, `rate.ts`, `replies.ts`, `alerts.ts` | Rules for errors, report changes, rates, replies and reminders |
| `src/server` | Database, sign-in, saving and loading |
| `src/app/api` | API routes |
| `src/components`, `src/app` | Screens |

## Privacy

Files are read in the browser and never uploaded. Without an account, the extracted details stay in that browser. With an account, they are saved in your database. Full account numbers, PAN and names from the PDF are not kept. Passwords are hashed with scrypt, and only a hash of each session token is stored.

## Known limits

- The PDF reader was tested on generated files, **not on a real bureau report**. The user must confirm every import.
- Not tested yet against a real Neon database (only against the built-in PostgreSQL) or with a real Gemini or Anthropic key.
- Email inboxes are not connected. Users paste replies instead.
- Reminders are stored in the `notifications` table, but no email or SMS is sent yet. The app shows them, and the calendar export still works.
- Data is not encrypted column by column. Neon encrypts the disk.
- Sign-in uses email and password. There is no phone OTP.
- The repo rate list is missing the decisions between June 2025 and December 2026, and the December 2026 rate is not yet checked against RBI. Add them on `/admin`.
- Lender grievance contacts start empty. Add checked ones on `/admin`.
- Working-day estimates skip weekends but not bank holidays.

Not legal or financial advice.
