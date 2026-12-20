/**
 * Every regulatory number the app uses, with its source.
 * Change values here, never in the code that uses them.
 */
export const DISPUTE_RULES = {
  lenderDays: 21,
  resolutionDays: 30,
  compensationPerDay: 100,
  compensationCreditWorkingDays: 5,
  checkedOn: "2026-12-20",
  source: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554&Mode=0",
} as const;

export const OMBUDSMAN_RULES = {
  filingWindowDays: 90,
  portal: "https://cms.rbi.org.in",
  checkedOn: "2026-12-20",
  source: "https://www.rbi.org.in/scripts/FS_FAQs.aspx?Id=153",
} as const;

export const REPO_RATE = {
  percent: 6.0,
  asOf: "2026-12-04",
  source: "https://taxguru.in/rbi/rbi-raises-repo-rate-6-percent-december-2026-mpc-meeting.html",
} as const;
