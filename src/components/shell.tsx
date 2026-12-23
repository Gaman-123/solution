"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { StoreProvider, useStore } from "./store";

const NAV = [
  ["/", "Home"],
  ["/report", "Report"],
  ["/issues", "Issues"],
  ["/disputes", "Disputes"],
  ["/savings", "Loans"],
] as const;

/** CreditShield's own mark: a shield with a tick. */
const Mark = () => (
  <svg viewBox="0 0 32 32" aria-hidden>
    <rect width="32" height="32" rx="16" fill="#e1ff8f" />
    <path d="M16 6.5 8.5 9.4v6.2c0 4.7 3.2 8.4 7.5 9.9 4.3-1.5 7.5-5.2 7.5-9.9V9.4L16 6.5Z" fill="#10140a" />
    <path d="m12.3 16.2 2.6 2.6 5-5.3" fill="none" stroke="#e1ff8f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function Shell({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <SampleBar />
      <main id="main" className="wrap">{children}</main>
      <Footer />
    </StoreProvider>
  );
}

function Header() {
  const path = usePathname();
  const { account, alerts } = useStore();
  const urgent = alerts.filter((a) => a.level !== "info").length;
  return (
    <header className="top">
      <div className="wrap top-in">
        <Link href="/" className="brand"><Mark />CreditShield</Link>
        <nav aria-label="Main">
          {NAV.map(([href, label]) => {
            const here = href === "/" ? path === "/" : path.startsWith(href);
            return <Link key={href} href={href} aria-current={here ? "page" : undefined}>{label}</Link>;
          })}
        </nav>
        <div className="who">
          {urgent > 0 && (
            <Link className="pill" href="/#alerts" aria-label={`${urgent} reminders need attention`}>
              <span className="hide-sm">Alerts</span> <span className="dot">{urgent}</span>
            </Link>
          )}
          {account?.isAdmin && <Link className="pill" href="/admin">Ops</Link>}
          <Link className="pill" href="/account">{account ? account.name || account.email.split("@")[0] : "Sign in"}</Link>
        </div>
      </div>
    </header>
  );
}

function SampleBar() {
  const { state, clear } = useStore();
  const router = useRouter();
  if (!state.isSample) return null;
  return (
    <div className="sample">
      <p className="wrap">
        You are looking at sample data with made-up lenders.{" "}
        <button className="link" onClick={() => { clear(); router.push("/report"); }}>Clear it and use my own</button>
      </p>
    </div>
  );
}

function Footer() {
  const { state, account, sync, syncMessage, clear } = useStore();
  const hasData = !!state.report || state.disputes.length > 0 || state.transactions.length > 0;
  const label = {
    browser: "Saved in this browser only",
    saving: "Saving…",
    saved: "Saved to your account",
    error: "Not saved",
  }[sync];
  return (
    <footer className="wrap foot">
      <div className="actions">
        <span className={`sync ${sync}`} role="status">{label}</span>
        {syncMessage && <span className="danger" role="alert">{syncMessage}</span>}
      </div>
      <p>
        {account
          ? "Files are read in your browser. Only the details you confirm are saved to your account."
          : "Files are read in your browser and nothing is uploaded. Sign in to use your data on other devices."}{" "}
        This is a tool, not legal or financial advice.
      </p>
      {hasData && (
        <button
          className="link danger"
          onClick={() => {
            const where = account ? "your account" : "this browser";
            if (window.confirm(`Delete your report, statement, loans and all disputes from ${where}? This cannot be undone.`)) clear();
          }}
        >
          Delete all my data
        </button>
      )}
    </footer>
  );
}
