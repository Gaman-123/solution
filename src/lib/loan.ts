export function emi(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 1200;
  return r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
}

/** Runs a loan month by month and returns its length and the interest paid. */
function run(principal: number, annualRate: number, payment: number, stopAt = 1200) {
  let balance = principal, months = 0, interest = 0;
  while (balance > 0.005 && months < stopAt) {
    const i = (balance * annualRate) / 1200;
    interest += i;
    balance = Math.max(0, balance + i - payment);
    months++;
  }
  return { months, interest };
}

export interface SavingsInput {
  principal: number;
  months: number;
  currentRate: number;
  newRate: number;
  fees: number;
  keepYears: number;
}

export interface Savings {
  currentEmi: number;
  newEmi: number;
  monthlySaving: number;
  lowerEmiInterest: number;
  sameEmiInterest: number;
  monthsSooner: number;
  /** Months of lower EMIs needed to recover the fees. */
  breakEvenMonths: number;
  /** Interest saved while the loan is kept, after fees, with the lower EMI. */
  netWhileKept: number;
}

export function validateSavings(s: SavingsInput): string | null {
  if (Object.values(s).some((v) => !Number.isFinite(v))) return "Fill in every field with a number.";
  if (s.principal <= 0) return "Enter the amount you still owe.";
  if (s.months < 1 || s.months > 480) return "Enter between 1 month and 40 years left.";
  if (s.currentRate <= 0 || s.currentRate > 40 || s.newRate <= 0) return "Enter interest rates between 0% and 40%.";
  if (s.newRate >= s.currentRate) return "The new rate must be lower than your current rate to save money.";
  if (s.fees < 0) return "Fees cannot be negative.";
  if (s.keepYears <= 0) return "Enter how long you expect to keep the loan.";
  return null;
}

export function savings(s: SavingsInput): Savings {
  const currentEmi = emi(s.principal, s.currentRate, s.months);
  const newEmi = emi(s.principal, s.newRate, s.months);
  const monthlySaving = currentEmi - newEmi;
  const faster = run(s.principal, s.newRate, currentEmi);
  const kept = Math.min(s.months, Math.round(s.keepYears * 12));
  return {
    currentEmi,
    newEmi,
    monthlySaving,
    lowerEmiInterest: monthlySaving * s.months,
    sameEmiInterest: currentEmi * s.months - s.principal - faster.interest,
    monthsSooner: s.months - faster.months,
    breakEvenMonths: Math.ceil(s.fees / monthlySaving),
    netWhileKept:
      run(s.principal, s.currentRate, currentEmi, kept).interest - run(s.principal, s.newRate, newEmi, kept).interest - s.fees,
  };
}
