"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { StoreProvider, useStore } from "./store";

const NAV = [
  ["/", "Overview"],
  ["/report", "Report"],
  ["/issues", "Issues"],
  ["/disputes", "Disputes"],
  ["/savings", "Savings"],
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <div className="wrap top-in">
          <Link href="/" className="brand">CreditShield</Link>
          <nav aria-label="Main">
            {NAV.map(([href, label]) => {
              const here = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <Link key={href} href={href} aria-current={here ? "page" : undefined}>{label}</Link>
              );
            })}
          </nav>
        </div>
      </header>
      <StoreProvider>
        <SampleBar />
        <main id="main" className="wrap">{children}</main>
        <Footer />
      </StoreProvider>
    </>
  );
}

function SampleBar() {
  const { state, clear } = useStore();
  const router = useRouter();
  if (!state.isSample) return null;
  return (
    <div className="sample">
      <p className="wrap">
        This is sample data with made-up lenders.{" "}
        <button className="link" onClick={() => { clear(); router.push("/report"); }}>Clear it and use my own</button>
      </p>
    </div>
  );
}

function Footer() {
  const { state, saving, clear } = useStore();
  const hasData = !!state.report || state.disputes.length > 0 || state.transactions.length > 0;
  return (
    <footer className="wrap foot">
      {!saving && <p className="note bad" role="alert">This browser is not saving your data. It will be lost when you close the page.</p>}
      <p>Your files are read in this browser and are never uploaded. This is a tool, not legal or financial advice.</p>
      {hasData && (
        <button
          className="link"
          onClick={() => {
            if (window.confirm("Delete your report, statement and all disputes from this browser? This cannot be undone.")) clear();
          }}
        >
          Delete all my data
        </button>
      )}
    </footer>
  );
}
