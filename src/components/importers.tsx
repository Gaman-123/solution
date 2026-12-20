"use client";

import { useState, type FormEvent } from "react";
import { plural, showDate } from "@/lib/format";
import { parseReportText } from "@/lib/report-text";
import { parseStatement } from "@/lib/statement";
import { EMPTY, useStore } from "./store";

const MAX_BYTES = 15 * 1024 * 1024;

/** Reads the text of a PDF in the browser. Returns "locked" when a password is needed or wrong. */
async function pdfText(file: File, password: string): Promise<string | "locked"> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password: password || undefined });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      pages.push(content.items.map((i) => ("str" in i ? i.str : "")).join(" "));
    }
    return pages.join(" ");
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") return "locked";
    throw new Error("This file could not be opened as a PDF. It may be damaged.");
  } finally {
    await task.destroy();
  }
}

export function ReportImport() {
  const { state, today, update } = useStore();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState<File | null>(null);
  const [password, setPassword] = useState("");

  async function read(file: File, pass = "") {
    setError("");
    if (file.size > MAX_BYTES) return setError("This file is larger than 15 MB. Download the report again from the bureau.");
    setBusy(true);
    try {
      const text = await pdfText(file, pass);
      if (text === "locked") {
        setLocked(file);
        if (pass) setError("That password did not work. Try again.");
        return;
      }
      if (!text.trim()) throw new Error("This PDF is a scanned image, so there is no text to read. Add your accounts by hand instead.");
      const report = parseReportText(text, today);
      if (!state.isSample && state.report?.accounts.length && !window.confirm("Replace the report you have now? Your disputes will stay.")) return;
      update((s) => ({ ...(s.isSample ? EMPTY : s), report, dismissed: [] }));
      setLocked(null);
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong while reading this file.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="import">
      <h3>Credit report</h3>
      <p>The PDF you downloaded from the bureau. You check every detail before we use it.</p>
      <label className="btn">
        {busy ? "Reading…" : "Choose PDF"}
        <input
          type="file" accept="application/pdf,.pdf" className="file" disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            setLocked(null);
            if (f) void read(f);
          }}
        />
      </label>
      {locked && (
        <form
          className="row" onSubmit={(e: FormEvent) => { e.preventDefault(); void read(locked, password); }}
        >
          <div className="field">
            <label htmlFor="pdf-pass">PDF password</label>
            <input id="pdf-pass" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            <small>Used once to open the file. It is not saved.</small>
          </div>
          <button className="btn quiet" disabled={busy || !password}>Open</button>
        </form>
      )}
      {error && <p className="note bad" role="alert">{error}</p>}
    </div>
  );
}

export function StatementImport() {
  const { state, update } = useStore();
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const txns = state.transactions;

  async function read(file: File) {
    try {
      if (file.size > MAX_BYTES) throw new Error("This file is larger than 15 MB.");
      const { transactions, skipped } = parseStatement(await file.text());
      update((s) => ({ ...(s.isSample ? EMPTY : s), transactions }));
      setMessage({
        bad: false,
        text: `Read ${plural(transactions.length, "transaction")}.${skipped ? ` Skipped ${plural(skipped, "row")} without a date and amount.` : ""}`,
      });
    } catch (e) {
      setMessage({ bad: true, text: e instanceof Error ? e.message : "This file could not be read." });
    }
  }

  return (
    <div className="import">
      <h3>Bank statement</h3>
      <p>A CSV from the account your EMIs are paid from. It proves which payments were made.</p>
      <label className="btn">
        {txns.length ? "Replace CSV" : "Choose CSV"}
        <input
          type="file" accept=".csv,text/csv" className="file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void read(f);
          }}
        />
      </label>
      {message && <p className={`note ${message.bad ? "bad" : ""}`} role={message.bad ? "alert" : "status"}>{message.text}</p>}
      {txns.length > 0 && (
        <p className="muted">
          {plural(txns.length, "transaction")}, {showDate(txns[0].date)} to {showDate(txns[txns.length - 1].date)}
        </p>
      )}
    </div>
  );
}
