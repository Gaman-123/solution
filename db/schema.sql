-- CreditShield database schema for PostgreSQL (Neon).
-- Paste this whole file into the Neon SQL Editor and run it once.
-- It is safe to run again: every statement checks whether the object exists.

-- ─── People and sign-in ─────────────────────────────────────────────

create table if not exists users (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique check (email = lower(email)),
  name           text,
  password_hash  text not null,
  -- Raised on every save, so two devices cannot silently overwrite each other.
  state_version  integer not null default 0,
  -- True while the account holds the made-up sample data.
  sample_data    boolean not null default false,
  -- Can open the operations page. The first account created gets this.
  is_admin       boolean not null default false,
  created_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
-- For databases created before is_admin existed.
alter table users add column if not exists is_admin boolean not null default false;

create table if not exists sessions (
  -- SHA-256 of the cookie token. The token itself is never stored.
  token_hash  text primary key,
  user_id     uuid not null references users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  user_agent  text
);
create index if not exists sessions_user_idx on sessions(user_id);

create table if not exists login_attempts (
  id          bigserial primary key,
  email       text not null,
  succeeded   boolean not null,
  at          timestamptz not null default now()
);
create index if not exists login_attempts_email_idx on login_attempts(email, at);

-- What the user agreed to, for how long, and when they withdrew it.
create table if not exists consents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  source        text not null check (source in ('account', 'bureau', 'bank_statement', 'email', 'ai_assistant')),
  purpose       text not null,
  granted_at    timestamptz not null default now(),
  expires_at    timestamptz,
  withdrawn_at  timestamptz
);
create index if not exists consents_user_idx on consents(user_id);

-- ─── Credit report ──────────────────────────────────────────────────

create table if not exists credit_reports (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null unique references users(id) on delete cascade,
  bureau       text not null,
  report_date  date not null,
  score        smallint check (score between 300 and 900),
  reviewed     boolean not null default false,
  warnings     jsonb not null default '[]',
  updated_at   timestamptz not null default now()
);

create table if not exists accounts (
  id                 uuid primary key default gen_random_uuid(),
  report_id          uuid not null references credit_reports(id) on delete cascade,
  user_id            uuid not null references users(id) on delete cascade,
  client_id          text not null,
  lender             text not null,
  type               text not null,
  last4              text not null default '',
  status             text not null check (status in ('active', 'closed', 'settled', 'written-off')),
  ownership          text not null default 'individual'
                     check (ownership in ('individual', 'joint', 'guarantor', 'authorised-user')),
  opened_on          date,
  balance            numeric(14, 2) not null default 0,
  sanctioned         numeric(14, 2),
  emi                numeric(12, 2),
  due_day            smallint check (due_day between 1 and 31),
  statement_name     text,
  closed_by_user_on  date,
  not_mine           boolean not null default false,
  unique (report_id, client_id)
);
create index if not exists accounts_user_idx on accounts(user_id);

-- Days past due, month by month.
create table if not exists payment_history (
  account_id  uuid not null references accounts(id) on delete cascade,
  month       char(7) not null check (month ~ '^\d{4}-\d{2}$'),
  dpd         smallint not null check (dpd >= 0),
  primary key (account_id, month)
);

-- One row per report the user has imported, for the score chart.
create table if not exists score_history (
  user_id      uuid not null references users(id) on delete cascade,
  report_date  date not null,
  bureau       text not null,
  score        smallint not null check (score between 300 and 900),
  primary key (user_id, report_date, bureau)
);

-- What changed between one report and the next.
create table if not exists report_changes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references users(id) on delete cascade,
  client_id      text not null,
  found_on       date not null,
  kind           text not null check (kind in ('new-account', 'account-gone', 'new-late', 'status', 'score')),
  account_label  text,
  detail         text not null,
  severity       text not null check (severity in ('bad', 'good', 'info')),
  seen           boolean not null default false,
  unique (user_id, client_id)
);

-- ─── Bank evidence ──────────────────────────────────────────────────

create table if not exists bank_transactions (
  id           bigserial primary key,
  user_id      uuid not null references users(id) on delete cascade,
  txn_date     date not null,
  description  text not null,
  amount       numeric(14, 2) not null check (amount >= 0),
  kind         text not null check (kind in ('debit', 'credit'))
);
create index if not exists bank_transactions_user_idx on bank_transactions(user_id, txn_date);

-- Possible errors the user decided are not errors.
create table if not exists finding_decisions (
  user_id      uuid not null references users(id) on delete cascade,
  finding_key  text not null,
  decision     text not null default 'dismissed' check (decision in ('dismissed')),
  decided_at   timestamptz not null default now(),
  primary key (user_id, finding_key)
);

-- ─── Disputes ───────────────────────────────────────────────────────

create table if not exists disputes (
  id                     text primary key,
  user_id                uuid not null references users(id) on delete cascade,
  finding_key            text not null,
  kind                   text not null,
  lender                 text not null,
  bureau                 text not null,
  finding                jsonb not null,
  created_on             date not null,
  filed_on               date,
  reference              text,
  unsatisfied_reply_on   date,
  resolved_on            date,
  compensation_received  boolean not null default false,
  drafts                 jsonb not null default '{}',
  updated_at             timestamptz not null default now(),
  check (resolved_on is null or filed_on is not null)
);
create index if not exists disputes_user_idx on disputes(user_id);
create index if not exists disputes_open_idx on disputes(filed_on) where resolved_on is null;

-- The case timeline: filing, replies, evidence, notes.
create table if not exists dispute_events (
  id          text primary key,
  dispute_id  text not null references disputes(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  on_date     date not null,
  kind        text not null check (kind in ('filed', 'reply', 'evidence', 'note', 'resolved', 'escalated')),
  text        text not null,
  reply_kind  text check (reply_kind in ('resolved', 'rejected', 'needs-documents', 'acknowledged', 'unclear'))
);
create index if not exists dispute_events_dispute_idx on dispute_events(dispute_id);

-- ─── Loans and rates ────────────────────────────────────────────────

create table if not exists loans (
  id              text primary key,
  user_id         uuid not null references users(id) on delete cascade,
  account_client_id text,
  lender          text not null,
  label           text not null,
  outstanding     numeric(14, 2) not null check (outstanding > 0),
  rate_pct        numeric(5, 2) not null check (rate_pct > 0 and rate_pct < 40),
  rate_since      date not null,
  months_left     integer not null check (months_left between 1 and 480),
  emi             numeric(12, 2) not null check (emi > 0),
  benchmark       text not null check (benchmark in ('repo', 'mclr', 'fixed', 'other')),
  reset_months    smallint not null default 3 check (reset_months between 1 and 12),
  updated_at      timestamptz not null default now()
);
create index if not exists loans_user_idx on loans(user_id);

-- RBI repo rate decisions. Edited from the operations console.
create table if not exists repo_rates (
  effective_on  date primary key,
  rate_pct      numeric(5, 2) not null,
  source        text not null,
  verified      boolean not null default false
);

-- Where to send disputes. Edited from the operations console.
create table if not exists lenders (
  id               uuid primary key default gen_random_uuid(),
  name             text not null unique,
  kind             text not null check (kind in ('bank', 'nbfc', 'hfc', 'bureau', 'regulator')),
  aliases          text[] not null default '{}',
  grievance_email  text,
  grievance_url    text,
  nodal_officer    text,
  notes            text,
  verified_on      date,
  updated_at       timestamptz not null default now()
);

-- ─── Reminders, audit and operations ────────────────────────────────

-- Filled by the daily reminder job. Email or push sending reads from here.
create table if not exists notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  dispute_id  text references disputes(id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text not null,
  due_on      date not null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  read_at     timestamptz,
  unique (dispute_id, kind)
);
create index if not exists notifications_user_idx on notifications(user_id, created_at desc);

create table if not exists import_log (
  id       bigserial primary key,
  user_id  uuid references users(id) on delete set null,
  kind     text not null check (kind in ('report_pdf', 'statement_csv', 'reply_email')),
  ok       boolean not null,
  message  text,
  at       timestamptz not null default now()
);

-- Every read or change of personal data, and every sign-in.
create table if not exists audit_log (
  id       bigserial primary key,
  user_id  uuid,
  action   text not null,
  detail   jsonb not null default '{}',
  at       timestamptz not null default now()
);
create index if not exists audit_log_user_idx on audit_log(user_id, at desc);

-- The RBI numbers the app uses, and from when.
create table if not exists rule_versions (
  key             text not null,
  value           jsonb not null,
  effective_from  date not null,
  source          text not null,
  primary key (key, effective_from)
);

-- ─── Starting data ──────────────────────────────────────────────────

insert into rule_versions (key, value, effective_from, source) values
  ('dispute.lender_days', '21', '2024-04-26', 'https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554&Mode=0'),
  ('dispute.resolution_days', '30', '2024-04-26', 'https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554&Mode=0'),
  ('dispute.compensation_per_day', '100', '2024-04-26', 'https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554&Mode=0'),
  ('ombudsman.filing_window_days', '90', '2026-07-01', 'https://www.rbi.org.in/scripts/FS_FAQs.aspx?Id=153')
on conflict do nothing;

-- Only decisions we could check are marked verified. Add the missing
-- decisions between June 2025 and December 2026 from rbi.org.in before launch.
insert into repo_rates (effective_on, rate_pct, source, verified) values
  ('2025-02-07', 6.25, 'https://www.rbi.org.in', true),
  ('2025-04-09', 6.00, 'https://www.rbi.org.in', true),
  ('2025-06-06', 5.50, 'https://www.rbi.org.in', true),
  ('2026-12-04', 6.00, 'https://taxguru.in/rbi/rbi-raises-repo-rate-6-percent-december-2026-mpc-meeting.html', false)
on conflict do nothing;

insert into lenders (name, kind, grievance_url, notes, verified_on) values
  ('TransUnion CIBIL', 'bureau', 'https://www.cibil.com', 'Raise a dispute from your CIBIL account.', null),
  ('Experian', 'bureau', 'https://www.experian.in', null, null),
  ('CRIF High Mark', 'bureau', 'https://www.crifhighmark.com', null, null),
  ('Equifax', 'bureau', 'https://www.equifax.co.in', null, null),
  ('RBI Complaint Management System', 'regulator', 'https://cms.rbi.org.in', 'Free. No lawyer needed. File after 30 days or after a reply you disagree with.', '2026-12-20')
on conflict (name) do nothing;
