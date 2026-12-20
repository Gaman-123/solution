# Sure CreditShield & Savings Engine: Product Blueprint

Version 2, reviewed 20 December 2026. Regulatory points were checked on that date. Section 11 lists the sources and what is still unconfirmed, and Section 12 lists what changed from version 1.

## 1. Summary

Most credit apps show a score and stop there. CreditShield does two things with it:

1. **Protects it.** It finds reporting errors, prepares the dispute, and tracks the RBI deadline until the error is fixed.
2. **Turns it into money.** When a borrower's credit profile improves, it calculates what a lower loan rate is worth and helps them ask for it.

**One-line pitch:** "We fix the errors on your credit report, then help you use the better profile to pay less interest."

**Main user:** a salaried borrower with a floating-rate home loan, at least one credit card, and either an error on their report or a score that has improved since the loan was sanctioned.

**Example:** A borrower pays every education loan EMI on time, but the bank reports one as 30 days past due (DPD). The score falls, and a new loan is priced higher. Today they must find the error, work out whom to contact, and track the deadline themselves.

## 2. Scope

| Release | Included | Why |
|---|---|---|
| **MVP** | Report import, error detection, dispute pack, deadline tracker, savings calculator | Delivers the full promise with little partner dependency |
| **V2** | Ongoing monitoring and alerts, action plan, rate-reduction request letter | Needs recurring bureau access |
| **V3** | Score simulator, balance transfer marketplace, new-to-credit path | Needs outcome data and lender partnerships |

The MVP can start with a report PDF the user uploads. That tests demand before a bureau agreement is signed.

## 3. Module 1: Monitoring and alerts

**Purpose:** tell the user quickly when something on their report changes, and why.

- Refresh the report on a schedule, with consent, and compare it with the previous version.
- Alert on new late-payment flags, unknown accounts, unknown enquiries, status changes and score drops.
- State the change, the likely cause and the next step.

> **Your score fell by 28 points.** Your education loan now shows a payment 30 days late. Your bank statement shows that EMI was paid on time. **[Review and dispute]**

**How fast can alerts be?** Not real-time. Since 1 July 2026, lenders report as on the 9th, 16th, 23rd and last day of each month. Interim files are due within four days, and the month-end file by the 5th. Weekly checks are therefore a sensible target, subject to the bureau contract.

**Dashboard:** show five factors, each rated Good, Fair or Needs work:

| Factor | What the user sees |
|---|---|
| Payment history | Late payments in the last 36 months |
| Credit utilisation | Balance as a share of limit, per card and overall |
| Credit age | Oldest and average account age |
| Credit mix | Secured and unsecured accounts |
| Recent enquiries | Lender enquiries in the last 6 and 12 months |

Do not show percentage weights as fact. Published splits disagree, and the 35/30/15/10/10 split is usually associated with FICO in the US. Scores from different bureaus also differ, so compare a score only with earlier scores from the same bureau.

## 4. Module 2: Error disputes and RBI deadline tracker

This is the strongest part of the product: the problem is painful, the rules are clear, and the result is measurable.

### 4.1 Error detection

| Check | Evidence | Confidence |
|---|---|---|
| EMI reported late but paid on time | Bank statement and loan statement | High if amount, date and lender match |
| Closed loan still shown as active | Closure letter or No Dues Certificate | High with the document |
| Account or enquiry the user does not recognise | User confirmation | Needs review; possible fraud |
| Same loan listed twice | Account details within the report | Medium |
| Wrong balance or limit | Latest statement | Medium; may only be a reporting lag |

The user confirms every finding before a dispute is prepared. A failed or reversed EMI debit can look like a payment, so the matching must check for reversals.

### 4.2 Dispute pack

- A pre-filled complaint for the bureau and one for the lender, with evidence attached.
- The user reviews and submits both, then saves the acknowledgement number and date. **The clock starts from the filing date, not from when the draft was created.**
- Direct submission comes later, and only through an agreed partner channel. Do not automate a bureau's website using the user's login.
- If the lender does not resolve it, the app drafts an escalation to the lender's grievance officer or Principal Nodal Officer.

### 4.3 Deadline tracker

| Day | What should happen | What the app does |
|---|---|---|
| 0 | Complaint filed | Records the date and reference number |
| 21 | Lender should have sent the correction to the bureau | Prompts the user to follow up |
| 30 | Complaint should be resolved | Warns that the limit has been reached |
| 31 onwards | Compensation of ₹100 per calendar day of delay | Shows the estimated amount |
| Resolution + 5 working days | Compensation should be credited | Asks whether it arrived |

> **Day 12 of 30.** 18 days left. If this is not resolved by day 30, you may be entitled to ₹100 for each further day.

**Rules the app must reflect**

- The ₹100 is **compensation paid to the customer**, shared between the lender and the bureau according to who caused the delay. It is not only a bank penalty.
- It does not cover complaints about how the score is calculated, or matters already before a court or consumer forum.
- Say "may be entitled", because the final amount depends on the facts.

### 4.4 RBI Ombudsman escalation

- Available when there is no reply within 30 days, **or sooner if the user is not satisfied with the reply**.
- The user has 90 days to file, counted from the end of that period or the last communication, whichever is later.
- Filing is free at [cms.rbi.org.in](https://cms.rbi.org.in).
- The app prepares the summary, timeline and documents. The user files it. A representative needs written authorisation, and advocates generally cannot represent a complainant.

## 5. Module 3: Action plan and score simulator

**Purpose:** show what to do next, in order of likely effect.

| Priority | Example action | Reason |
|---|---|---|
| High | Dispute the incorrect late-payment flag | Payment history usually matters most |
| High | Pay any overdue amount | Stops further damage |
| Medium | Bring Card A below 30% utilisation | Often shows once the new balance is reported |
| Low | Avoid new credit applications this month | Limits new enquiries |

**Simulator rules**

- Show a range and a confidence level, never an exact promise. Use "likely +15 to +40 points, medium confidence", not "+38 points in 30 days".
- Until there is enough real outcome data, show only direction: small, medium or large effect.
- Calculate utilisation exactly, because that is simple arithmetic:

> Balance ₹55,000 on a ₹1,00,000 limit = 55%.
> Pay ₹25,000: ₹30,000 / ₹1,00,000 = **30%**.
> Or raise the limit to ₹1,50,000: ₹55,000 / ₹1,50,000 = **36.7%**.

- Warn that a limit increase may trigger an enquiry and only helps if spending stays the same.
- Never suggest borrowing more just to improve a score.

**Progress measure:** show the 3-month score trend. A points-per-month "velocity" number is noisy and can discourage users who already have a high score.

## 6. Module 4: Interest savings engine

**Purpose:** put a rupee value on a better credit profile.

For a repo-linked loan:

```
Loan rate = RBI repo rate + bank spread
Bank spread = credit risk premium + operating cost + other components
```

The repo rate is 6.00% after the December 2026 increase. Store it as dated configuration, never as a fixed value in code.

### 6.1 A higher score does not cut the rate automatically

- For an existing repo-linked bank loan, the credit risk premium can change only when the borrower's credit assessment changes **substantially**, as agreed in the loan contract.
- Since 1 October 2025, banks **may** reduce the other spread components before three years to retain a customer. They are not required to.
- The app therefore helps the user **request** a reduction and compares it with moving the loan. Any saving is an estimate until a lender makes an offer.

### 6.2 Worked example

₹50 lakh outstanding, 20 years left, rate reduced from 8.85% to 8.25%:

| | Current | Option A: lower EMI | Option B: keep the same EMI |
|---|---|---|---|
| Monthly EMI | ₹44,505 | ₹42,603 | ₹44,505 |
| Interest saved | – | **₹4.56 lakh** | **₹10.67 lakh** |
| Loan ends early by | – | – | **23 months** |

Option B saves more than twice as much for the same rate cut. Most people would not expect that, so make it the main message on this screen.

These figures assume the rate stays constant and exclude switching costs.

### 6.3 Savings card

> **Your profile has improved. You could ask for a lower rate.**
> Estimated saving: ₹4.56 lakh with a lower EMI, or ₹10.67 lakh if you keep your EMI the same.
> Estimate only. Your lender decides the final rate.
> **[Prepare request to my bank]** **[Compare a balance transfer]**

### 6.4 Balance transfer check

```
Net saving = interest saved - (processing + legal + valuation + stamp duty + other fees)
Break-even months = total fees / monthly EMI saving
```

With assumed fees of ₹25,000 and an EMI saving of ₹1,902, break-even is about 14 months.

- Recommend a transfer only when the net saving is clearly positive and the user expects to keep the loan beyond break-even.
- Always try the existing bank first; it is usually simpler and cheaper.
- Check prepayment charges. RBI bars them on floating-rate, non-business loans to individuals sanctioned or renewed from 1 January 2026. For older or fixed-rate loans, check the agreement.

## 7. Module 5: Special cases

| Situation | What the app does |
|---|---|
| **New to credit** (score shown as -1, 0 or NH) | Explains options such as an FD-backed card. Makes no promise of 750 in six months |
| **"Settled" account** | Explains that a No Dues Certificate alone may not change it. The user usually has to agree and pay the remaining amount, get written confirmation, then ask the lender to update the status |
| **Possible identity fraud** | Skips the normal flow and prioritises reporting to the lender and bureau |
| **Genuine late payment** | Says clearly that accurate information cannot be disputed away, and offers a recovery plan |
| **Joint or guaranteed loan** | Explains that another person's missed payment can affect the user |
| **Severe debt stress** | Shows hardship options and hides new credit offers |

## 8. Architecture

```
            User app (Next.js / React Native)
                          |
              API, login and consent service
                          |
       +------------------+------------------+
       |                  |                  |
 Bureau partner    Account Aggregator   User uploads
 (credit report)   (bank statements)    (PDFs, letters)
       |                  |                  |
       +------------------+------------------+
                          |
             Normalised, encrypted data store
                          |
     +-------------+------+-------+--------------+
     |             |              |              |
 Error matching  Dispute and   Action plan   Savings engine
                 deadline      and simulator
                 workflow
     |             |              |              |
     +-------------+------+-------+--------------+
                          |
             Notifications and audit log
```

**Key decisions**

- **Credit reports and bank data come from different sources.** Account Aggregator supplies consented bank data. Credit reports need a bureau agreement or an authorised partner.
- **Rules before AI.** Error matching, deadlines and savings use tested, deterministic code. AI may help read documents and draft letters, with user review.
- **Versioned rules.** Every RBI limit and rate is stored with its source and effective date.
- **Deadlines are durable scheduled jobs**, calculated in IST, so a restart cannot lose one.

**Core data:** `User`, `Consent`, `CreditReport`, `Account`, `PaymentRecord`, `Discrepancy`, `Dispute`, `DisputeEvent`, `Loan`, `SavingsEstimate`.

## 9. Privacy, compliance and risk

- Separate, revocable consent for each data source and purpose.
- Mask identifiers on screen: Aadhaar as `XXXX-XXXX-1234`, PAN as `XXXXXX234F`. Avoid collecting Aadhaar unless it is required.
- Encrypt data in transit and at rest, limit staff access, and log every access. Do not claim full client-side encryption, because the server must read the data to find errors.
- Delete raw reports and statements after a stated period.
- Rank loan offers by a published measure such as total cost, and disclose commissions.

| Risk | Response |
|---|---|
| No direct bureau access | Start with uploads, then use an authorised partner |
| False error findings | Confidence levels, user confirmation, precision target |
| Users expect guaranteed results | Ranges, plain caveats, no guaranteed points or savings |
| Commission conflicts with advice | Show the existing-bank option first and disclose fees |
| Rules change | Dated rule configuration and a quarterly legal review |

**Bureau access:** RBI's "specified user" route requires, among other things, net worth of at least ₹2 crore and three years of relevant experience. Ownership conditions also apply. An early-stage company will probably need a partner.

## 10. Business model and success measures

**Revenue options**

1. Free report check, with a paid subscription for monitoring and dispute tracking.
2. Disclosed lender commission on completed balance transfers.
3. White-label service for lenders and employers.

Do not charge a share of RBI compensation. It is small and would damage trust.

**North-star metric:** verified rupees saved per active user. Count only confirmed rate cuts, not estimates.

| Measure | Initial target (assumption to test) |
|---|---|
| Users who complete report import | 60% |
| Flagged errors confirmed as real | 90% |
| Confirmed errors that become filed disputes | 50% |
| Disputes resolved within 30 days | 70% |
| Rate requests that lead to a reduction | 20% |

**First test:** review 50 uploaded reports by hand. Measure how many contain a real error, and how many users then file a dispute. If errors are rare, lead with the savings engine instead.

## 11. Sources and open questions

| Topic | Source |
|---|---|
| ₹100 per day, 21 and 30-day limits, exclusions | [RBI compensation framework, October 2023](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554&Mode=0) |
| Ombudsman process | [RBI Integrated Ombudsman Scheme 2026 FAQ](https://www.rbi.org.in/scripts/FS_FAQs.aspx?Id=153) |
| Reporting dates | [RBI amendment directions, December 2025](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13189) |
| Loan spread rules | [RBI amendment, September 2025](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12902&Mode=0) and [Master Direction](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=10295) |
| Repo rate | [TaxGuru report, December 2026](https://taxguru.in/rbi/rbi-raises-repo-rate-6-percent-december-2026-mpc-meeting.html) (secondary) |
| Prepayment charges | [Angel One summary](https://www.angelone.in/news/personal-finance/financial-regulations/rbi-new-rule-no-prepayment-penalty-on-floating-loans-from-jan-1-2026) (secondary) |
| Specified user criteria | [RBI eligibility document](https://website.rbi.org.in/documents/87730/39016390/Eligibility05012022.pdf) (read through search summaries only) |
| Multi-lender offer display | [RBI Digital Lending Directions, 2025](https://rbi.org.in/scripts/NotificationUser.aspx?Id=12848&Mode=0) (read through search summaries only) |

**Confirm before building**

1. Whether any credit bureau shares reports through Account Aggregator. This document assumes not.
2. Which ownership conditions apply to specified users.
3. Duties and dates under India's data protection law (DPDP Act and Rules).
4. Whether Sure's role in balance transfers makes it a lending service provider under RBI rules.
5. What rates lenders actually offer at each score band. No reliable public table was found.

This is a product document, not legal or financial advice.

## 12. What changed from version 1

| Version 1 | Problem | Version 2 |
|---|---|---|
| Saving of ₹4.85 lakh "over remaining tenure" | No tenure given, so it could not be checked | 20-year example: ₹4.56 lakh, or ₹10.67 lakh with the same EMI |
| Score of 805 means "you qualify" for 8.25% | Lenders decide, and a score alone does not change an existing loan | "You could ask for a lower rate" |
| "+38 points in 30 days" | Bureau formulas are not public | Ranges with confidence levels |
| Limit increase cuts utilisation from 55% to 22% | Needs the total limit to rise 2.5 times | Realistic worked example |
| Fixed 35/30/15/10/10 weights | Not confirmed for CIBIL | Good, Fair or Needs work |
| Real-time alerts | Lenders report about weekly | Weekly checks |
| ₹100 per day "bank penalty" | It is customer compensation, and the bureau may owe part | Corrected, with day 21 and exclusions added |
| One-click Ombudsman filing, only after 30 days | The user should file, and can go earlier if unhappy with a reply | Prepared pack with the correct timing |
| Wrong late-payment flag ranked Medium | Payment history usually matters most | Ranked High |
| No Dues Certificate converts "Settled" to "Closed" | The remaining amount usually has to be paid | Full steps given |
| 750+ score in six months for new users | Cannot be promised | Promise removed |
| Account Aggregator or bureau API as one source | They supply different data | Separate integrations |
| No MVP, revenue, metrics or risks | Hard to judge or defend in an interview | Added |

## Appendix: likely interview questions

- **Why would a bank agree to cut the rate?** To keep a good borrower who could move the loan. RBI now lets banks reduce parts of the spread earlier for customer retention.
- **What stops a competitor copying this?** The calculator is easy to copy. Data on which disputes and rate requests succeed, by lender, is not.
- **What is the biggest risk?** Bureau access, which is why the MVP starts with uploads.
- **What would you build first?** Error detection and the dispute tracker, because the benefit is clear and can be verified.
