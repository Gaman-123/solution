# CreditShield: Plan for the full application

Written 23 December 2026. This builds on [CREDITSHIELD_BLUEPRINT.md](CREDITSHIELD_BLUEPRINT.md) and the current MVP.

## 1. Where we are and where we are going

| | Today (MVP) | Full application |
|---|---|---|
| Platforms | Website only | Website **and** Android/iPhone app |
| Users | No accounts; data lives in one browser | Sign-in with phone OTP; data synced across devices |
| Data in | PDF and CSV uploads | Uploads, plus bank data through Account Aggregator (sandbox first) |
| Credit view | List of accounts | Score dashboard, history chart, five factors, card utilisation |
| Errors | 4 checks | 8 checks, with evidence scoring |
| Disputes | Letter drafts and a deadline | Full case file: timeline, evidence vault, PDF pack, reminders, Ombudsman pack |
| Improvement | None | Action plan, what-if simulator, progress tracking |
| Savings | One calculator | Loan tracker, rate-request letter, balance transfer comparison |
| Alerts | Calendar file | Push, email and in-app notifications |
| Trust | Local only | Encryption, consent records, audit log, data export and deletion |

**Rule for the whole plan:** a bigger app only helps if every screen works. A smaller app that is polished and correct beats a large one that breaks during a demo. So each phase below ends in something complete and demoable.

## 1A. How Sure works today, and where CreditShield fits

From Sure's public website ([sure.financial](https://www.sure.financial/)), read on 23 December 2026. The Play Store page could not be read, and no independent coverage was found, so its figures are Sure's own claims.

| What Sure does | Detail |
|---|---|
| Focus | Home loans: "never pay more", by comparing your rate with the market and helping you renegotiate or move |
| Credit data | Pulls your report **monthly** from CRIF High Mark and TransUnion CIBIL, acting as your agent with your consent. Consent lasts up to 6 months |
| Email | Optional Google access: reads loan emails and statements, and drafts emails to your lender that **you review and send** |
| Free tools | EMI calculator, how much can I borrow, repo rate history, home loan overdraft calculator |
| Money | Commission from lending partners; says this does not change recommendations |
| Claims | 3.5 lakh+ loans tracked, ₹5 crore+ saved (unverified) |
| Company | Vittancial Technovations Pvt Ltd, Mumbai |

**What this changes in the plan**
1. **Bureau access is already solved inside Sure.** The biggest risk in the blueprint was getting credit reports. Sure already pulls them monthly with consent, so CreditShield should be a module that plugs into that pipeline, not a separate app that asks for PDFs. Keep PDF upload only for the standalone demo.
2. **Monthly pulls make monitoring real.** Each new report can be compared with the last one to find new late flags, new accounts and score changes.
3. **Gmail access gives evidence and replies.** The same consent can find EMI debit emails, closure letters and No Dues Certificates, and can spot the lender's reply to a dispute, which starts the "reply you disagree with" step automatically.
4. **Sure drafts, the user sends.** CreditShield already works this way, so it fits Sure's style.
5. **What Sure does not show publicly:** error detection, disputes, RBI deadlines and compensation. That is CreditShield's gap to fill, and it feeds Sure's main goal: **fix the report, raise the score, then reprice the loan.**

## 1B. Features to add

Beyond the screens in section 2, these features fit Sure's business best.

| Feature | What it does | Why it matters |
|---|---|---|
| **Implied rate finder** | Works out the loan's interest rate from the EMI, amount and tenure in the bureau report, so the user doesn't have to type it | No typing; finds people who are overpaying |
| **Repo cut watch** | When RBI changes the repo rate, checks whether the user's EMI or tenure actually changed at the next reset. Repo-linked loans must reset at least every three months | Catches banks that are slow to pass on cuts |
| **Rate benchmark** | Compares the user's rate with what borrowers at the same score band and lender are paying, from anonymised Sure data | Sure's "your rate vs what you deserve" |
| **Report change alerts** | Compares each monthly report with the last | Finds errors within a month instead of years |
| **Dispute case manager** | Workflow from draft to filed to resolved, with evidence, timeline and reminders | CreditShield's core |
| **Email reply tracking** | Detects lender and bureau replies in Gmail and adds them to the case | No manual date entry |
| **Lender directory** | Grievance email, Principal Nodal Officer and escalation details for each bank and NBFC | Letters go to the right person |
| **Prepayment planner** | Shows the effect of one-off or monthly extra payments | Second way to save after a rate cut |
| **Household view** | Co-borrower and guarantor loans, and how someone else's missed EMI affects you | Common with home loans |
| **Operations console** | Internal screen for Sure's team: cases near deadline, failed imports, AI outputs flagged for review, rule versions | Needed to run this at scale |

## 2. How the app should look

### Navigation

Mobile uses a bottom tab bar with five tabs. The website uses the same five sections in a side bar.

| Tab | What it is for |
|---|---|
| **Home** | Score, what changed, what to do next |
| **Report** | Accounts, cards, enquiries and the five factors |
| **Disputes** | Every case, its deadline and its evidence |
| **Improve** | Action plan and simulator |
| **Save** | Loans, rate cuts and balance transfers |

Notifications and Profile sit in the top bar.

### Screens

**Onboarding (6 steps, about 2 minutes)**
1. Welcome: three cards explaining find, fix, save.
2. Sign in with mobile number and OTP.
3. Consent screen: what we read, why, and for how long. Each source switched on separately.
4. Add credit report: upload PDF, or "fetch from bureau" (shown as coming soon until a partner exists).
5. Add bank data: Account Aggregator, or upload a statement.
6. Results: "We checked 14 accounts and found 2 possible errors."

**Home**
- Score dial with the change since last report ("731, up 12 since October").
- One urgent card at the top, for example a dispute near its deadline or a new late flag.
- "Your next 3 actions", ranked by impact.
- Small tiles: open disputes, money you could save, report date.

**Report**
- Five factor cards rated Good, Fair or Needs work, each opening a detail page.
- Card utilisation bars per card and overall, with the 30% line marked.
- Accounts list with filters (active, closed, late, disputed).
- Account detail: 36-month payment grid (green, amber, red squares), balance history, lender contact.
- Enquiries list with "I don't recognise this".
- Report comparison: what changed between two reports.

**Disputes**
- Case list grouped by stage: draft, filed, with lender, overdue, resolved.
- Case page:
  - The day track you already have, with the 21 and 30-day markers.
  - Timeline of every event: filed, reply received, escalated, resolved.
  - Evidence vault: photos and PDFs attached to the case, with a checklist of what is still missing.
  - Letters: bureau, lender, Principal Nodal Officer, Ombudsman.
  - One-tap PDF dispute pack (cover letter plus evidence) to email or print.
  - Compensation tracker: owed, claimed, received.

**Improve**
- Action plan ranked High, Medium, Low, with a tick when done.
- What-if simulator with sliders: pay down a card, close an account, add a limit. Shows a range ("likely +15 to +40") and never an exact promise.
- Progress chart of the score over time.
- New-to-credit path for users with no score.
- Settled-account guide and fraud guide.

**Save**
- Loan list with rate, EMI and months left.
- Savings calculator (already built), with a slider for the new rate.
- Rate-request letter to the current bank.
- Balance transfer comparison with fees and break-even, using rates the user enters or a curated table, clearly dated.
- Total "verified savings" once the user confirms a rate cut happened.

**Profile and settings**
- Language: English and Hindi first.
- Notifications: what and how.
- Privacy: consents, download my data, delete my account.
- App lock with fingerprint or face on mobile.
- Help: how disputes work, RBI rules with sources.

### Visual style

Keep the current direction: deep green for trust, warm amber for attention, red only for overdue or fraud. Large numbers for money and days. One main button per screen. Plain words, no jargon without an explanation. Dark mode on mobile.

## 3. Should you build a mobile app?

**Yes, but share the logic instead of building twice.** Most people in India manage loans and cards on their phone, and the strongest features need a phone: push reminders before deadlines, the camera for evidence, and a fingerprint lock.

**Recommended approach: one codebase with three parts.**

```
creditshield/
  packages/core     Shared rules: detection, deadlines, letters, loan maths (already written and tested)
  apps/web          Next.js website (what exists now)
  apps/mobile       React Native app built with Expo
  apps/api          Server: sign-in, sync, reminders, file storage
```

- `packages/core` is the code in `src/lib` today. It has no browser code in it, so the website and the app can both use it unchanged.
- Expo lets one React Native codebase run on Android and iPhone, and you can show it on a real phone with the Expo Go app without publishing to the stores.
- Things the mobile app adds: push notifications, camera upload, fingerprint lock, PDF share sheet, offline use.
- Avoid reading SMS for bank alerts. Google Play restricts that permission, and it raises privacy concerns.

**Alternatives considered**

| Option | Verdict |
|---|---|
| Installable website (PWA) only | Cheapest, but weaker notifications on iPhone and less impressive |
| Flutter | Would mean rewriting all the tested logic in another language |
| Separate native Android and iOS apps | Far too slow for one person |

## 4. Architecture

### Overview

```
  Mobile app (Expo)      Website (Next.js)      Operations console (Next.js)
          \                     |                      /
           +------------- API (TypeScript) ------------+
                                |
   +-----------+-----------+----+------+-----------+-------------+
   |           |           |           |           |             |
 Auth and   Ingestion   Rules       Disputes    Savings     Notifications
 consent    and parsing engine      workflow    and rates   (push, email)
                        (shared
                         core)
   |           |           |           |           |             |
   +-----------+-----+-----+-----------+-----+-----+-------------+
                     |                       |
               PostgreSQL               Job worker
         (data, jobs, audit log,   (monthly report pulls,
          search for help text)     deadline reminders,
                     |              repo-rate checks)
              Object storage
         (evidence files, encrypted)

  Outside services: bureau pull (Sure's existing pipeline), Account Aggregator,
  Gmail, Claude API, push service, email provider
```

**Build it as one well-organised service with clear modules, not many small services.** One team, one database and one deployment are far easier to run and to explain. A module can be split out later if it ever needs to be.

### Backend modules

| Module | Responsibilities |
|---|---|
| **Auth and consent** | Phone OTP sign-in, sessions, consent records (source, purpose, expiry, withdrawal), app lock |
| **Ingestion** | Monthly bureau pull, Account Aggregator fetch, Gmail search, file uploads. Keeps the raw file, then hands it to parsing |
| **Parsing** | Turns reports and statements into accounts, payment history and transactions. Fixed parsers for known formats; AI for unknown ones; every result validated |
| **Rules engine** | The shared core you already have: error checks, deadlines, compensation, letters, loan maths. Deterministic and tested, never AI |
| **Disputes** | Case states (draft, filed, with lender, overdue, escalated, resolved), timeline events, evidence, letter versions, compensation |
| **Savings and rates** | Implied rate, benchmarks, repo history, transmission watch, balance transfer comparison |
| **Notifications** | Push, email and in-app messages, with user preferences and quiet hours |
| **Documents** | Generates the dispute pack PDF and stores evidence |
| **Admin** | Operations console, rule versions, lender directory, review queue |
| **Audit and analytics** | Who accessed what and when; product events without personal data |

### Technology choices

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | Shares the tested core across web, mobile and server |
| API framework | Fastify, with request validation by Zod and an OpenAPI description | Fast, simple, and the mobile app gets a stable, versioned API |
| Database access | Drizzle ORM with SQL migrations | Typed queries without hiding SQL |
| Background jobs | pg-boss (a job queue stored in PostgreSQL) | No separate Redis server to run |
| Files | S3-compatible storage in the Mumbai region, encrypted | Keeps data in India |
| Hosting | One cloud region in India (for example AWS Mumbai) | Lower delay; simpler data-protection story |
| Monitoring | Error tracking and logs with personal data removed | Find failures without exposing users |

The local-only mode stays as an option ("use without an account") for privacy-minded users and for the demo.

## 4A. Do we need a database?

**Yes**, as soon as there are accounts, more than one device, or reminders that must fire when the app is closed. The browser storage used now cannot send a day-21 reminder, cannot sync to a phone, and is lost if the browser data is cleared.

### Which database: PostgreSQL

| Option | Verdict |
|---|---|
| **PostgreSQL** | **Use this.** The data is relational (user → accounts → payment history; user → disputes → events). Transactions keep deadlines and money correct. JSONB columns hold raw report data. It can also hold the job queue and, with the pgvector extension, the help search. One database does everything |
| MongoDB | Flexible, but the joins and transactions this data needs are harder, and nothing here needs a document database |
| Firebase or Firestore | Fast to start, but weak for reporting queries, and it puts financial data in a service that is harder to keep in an Indian region and to audit |
| MySQL | Would work, but PostgreSQL's JSONB, row-level security and extensions fit better |

**Hosting options:** Supabase or Neon for the demo (free tier, quick setup), then a managed PostgreSQL in the Mumbai region for production. Redis is not needed at the start.

### Main tables

| Table | Holds |
|---|---|
| `users`, `sessions`, `devices` | Sign-in and push tokens |
| `consents` | Source, purpose, granted, expires, withdrawn |
| `credit_reports` | One row per pull: bureau, date, score, raw data (encrypted) |
| `accounts`, `payment_history` | Parsed accounts and month-by-month days past due |
| `report_changes` | What changed since the previous report |
| `bank_transactions` | Parsed statement lines |
| `findings` | Each possible error, its evidence and confidence, and the user's decision |
| `disputes`, `dispute_events`, `evidence_files`, `letters` | The full case and its history |
| `loans`, `rate_snapshots`, `repo_rates` | Savings and transmission watch |
| `lenders` | Grievance and escalation contacts |
| `notifications` | What was sent, when, and whether it was read |
| `audit_log` | Every access to personal data |
| `rule_versions` | Which RBI rule values were in force on each date |

Encrypt sensitive columns (raw reports, transactions) with keys held in a key-management service, and use row-level security so a user's queries can only reach their own rows.

## 4B. Do we need AI?

**Yes, in a few specific places, and never for decisions that carry legal or money consequences.**

| Use AI for | Keep AI out of |
|---|---|
| Reading report and statement PDFs whose layout no fixed parser handles | Deciding whether something is an error |
| Matching messy bank narrations ("ACH D- HDFCLTD 1234") to the right lender | Deadlines, compensation and day counts |
| Turning a finding into a clear, personal letter (from a tested template) | Loan and savings calculations |
| Explaining the report in plain English or Hindi | Anything sent without the user reviewing it |
| A help assistant that answers from the user's own data and the RBI rules, with sources | Credit or investment advice |
| Reading lender replies in Gmail and suggesting the next step | Filing anything on the user's behalf |

**How to use it safely**
- AI output is always checked by code: extracted fields must match a schema, totals must add up, and dates must be valid. Anything that fails goes to the user or the review queue, never straight into a finding.
- Mask names, PAN, account numbers and addresses before sending text to an AI service where possible.
- Keep a set of real, anonymised sample reports and statements, and measure extraction accuracy on them before and after every prompt change.
- Log which model and prompt version produced each output.

**Model choice (Claude API):** use Claude Opus 5.5 (`claude-opus-5-5`) with structured outputs for PDF extraction, letters and the assistant. It reads PDFs directly, and structured outputs return JSON that matches a schema. Run non-urgent work, such as re-parsing a month of reports, through the Batch API, which costs half as much. For high-volume narration matching, test whether a smaller model such as Claude Haiku 5.5 is accurate enough on your sample set before choosing it. Confirm the data-retention terms with Anthropic before sending real financial data, and do not use a model whose terms need data kept longer than you allow.

**For the demo:** AI is optional. The fixed rules already find the errors. Add AI extraction only if you can show it working on a real report, and show the validation step next to it.

## 5. Security and compliance

- Encrypt data at rest, and encrypt documents separately per user.
- Store only what is needed. Mask account numbers; never store PAN or Aadhaar in full.
- Record every consent with time, purpose and expiry, and honour withdrawal.
- Log every access to user data.
- Download my data and delete my account work in one tap.
- Rate-limit sign-in and lock the app after inactivity.
- Follow India's data protection law (DPDP Act and Rules). Confirm the dates with a lawyer before launch.
- The app never files anything on the user's behalf. It prepares, and the user sends.

## 6. Build phases

Each phase ends in a working, demoable product.

| Phase | Length | What ships |
|---|---|---|
| **1. Polish the web app** | 1 week | Redesigned Home with score dial and next actions, report detail pages, payment grid, enquiries, PDF dispute pack, Hindi |
| **2. Shared core and backend** | 2 weeks | Monorepo, PostgreSQL, sign-in, consent records, dispute workflow, reminder jobs, email alerts, a mock of Sure's monthly bureau pull so report changes can be shown |
| **3. Mobile app** | 2 weeks | Expo app with all five tabs, push notifications, camera evidence, fingerprint lock |
| **4. Improve and save** | 1 week | Action plan, simulator, score history, rate-request letter, balance transfer comparison |
| **5. Launch quality** | 1 week | Account Aggregator sandbox, accessibility audit, error monitoring, analytics, store builds, privacy policy |

About 7 weeks for one person working full time. If time is short, do phases 1 and 3 first: they give the most visible result.

## 7. Getting maximum points

If this is for an interview, assignment or hackathon, judges usually score these. Ranked by points gained for effort:

| What judges look for | How to win it |
|---|---|
| **Live demo that works** | Deploy the website (for example on Vercel) and have the app on your phone through Expo Go. Rehearse a 3-minute demo with the sample data |
| **Solves a real problem** | Open with a real story, such as the education loan misreported as late, and show it fixed end to end |
| **Fits the company** | Show how CreditShield plugs into Sure's existing monthly bureau pull and Gmail access, and ends in a lower home loan rate: fix the report, raise the score, reprice the loan |
| **Depth and correctness** | Cite the RBI rules on screen. Show the tests (27 now; aim for 80+) |
| **Polish** | No broken screens, loading and empty states everywhere, works on a small phone |
| **Technical design** | Architecture diagram, shared core package, clear reasons for each choice |
| **Business sense** | Revenue model, success metrics and the risks section from the blueprint |
| **Security and privacy** | Consent screen, masking, delete my data. Finance judges always ask |
| **Presentation** | README with screenshots, a 2-minute video, and the blueprint as the written case |

The single highest-scoring moment is the live flow: **upload report, see the error with proof, generate the dispute, watch the deadline, see the money saved.** Make that flawless before adding anything else.

## 8. Decisions needed

1. Who will judge this (interviewers at Sure, a hackathon, or real users), and by when?
2. Mobile app now, or polish the website first?
3. Is a server acceptable, or must data stay on the device?
4. English only, or English and Hindi?
