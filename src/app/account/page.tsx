"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, useStore } from "@/components/store";
import { Field } from "@/components/ui";
import { showDate } from "@/lib/format";

interface Consent {
  id: string;
  source: string;
  purpose: string;
  granted_at: string;
  expires_at: string | null;
  withdrawn_at: string | null;
}

export default function AccountPage() {
  const { account } = useStore();
  return account ? <Signed /> : <SignIn />;
}

function SignIn() {
  const { refreshAccount, state } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const hasLocal = !!state.report || state.disputes.length > 0;

  return (
    <div className="auth">
      <section className="card">
        <p className="eyebrow">{mode === "in" ? "Welcome back" : "Create your account"}</p>
        <h1 style={{ fontSize: "2.2rem" }}>{mode === "in" ? "Sign in" : "Save your progress"}</h1>
        <p className="muted">
          {mode === "in"
            ? "Use your data on any device and get reminders before each deadline."
            : "Your report, disputes and deadlines are saved to your account, so reminders work even when this tab is closed."}
        </p>
        <form
          style={{ display: "grid", gap: "1rem", width: "100%" }}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await api(mode === "in" ? "/api/auth/login" : "/api/auth/signup", { method: "POST", body: JSON.stringify(f) });
              await refreshAccount();
              router.push("/");
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {mode === "up" && <Field label="Your first name" autoComplete="given-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
          <Field label="Email" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Field
            label="Password" type="password" required minLength={mode === "up" ? 8 : undefined}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            hint={mode === "up" ? "At least 8 characters" : undefined}
            value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}
          />
          {mode === "up" && hasLocal && !state.isSample && <p className="note">What you added in this browser will move into your new account.</p>}
          {error && <p className="note bad" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}</button>
        </form>
        <button className="link" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(""); }}>
          {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </section>
      <p className="muted" style={{ marginTop: "1rem" }}>
        You can also use CreditShield without an account. Your data then stays in this browser only.
      </p>
    </div>
  );
}

function Signed() {
  const { account, assistant, assistantBy, refreshAccount } = useStore();
  const router = useRouter();
  const [consents, setConsents] = useState<Consent[] | null>(null);
  const [error, setError] = useState("");
  const load = () => api<{ consents: Consent[] }>("/api/consents").then((r) => setConsents(r.consents)).catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  const aiOn = consents?.some((c) => c.source === "ai_assistant" && !c.withdrawn_at && (!c.expires_at || c.expires_at > new Date().toISOString()));

  return (
    <>
      <div className="loan-head">
        <h1>Your account</h1>
        <p className="muted">{account!.email}</p>
      </div>
      {error && <p className="note bad" role="alert">{error}</p>}

      {assistant && (
        <section className="card">
          <h2>Ask-about-my-report assistant</h2>
          <p className="muted">
            When it is on, your questions and a summary of your report are sent to {assistantBy} to write an answer. The summary
            leaves out your name, email, account numbers and bank statement lines. Permission lasts 6 months.
          </p>
          <button
            className={aiOn ? "btn quiet" : "btn"}
            onClick={async () => {
              await api("/api/consents", { method: "POST", body: JSON.stringify({ source: "ai_assistant", grant: !aiOn }) }).catch((e) => setError(e.message));
              void load();
            }}
          >
            {aiOn ? "Turn off" : "Turn on"}
          </button>
        </section>
      )}

      <section>
        <h2>What you agreed to</h2>
        {consents && (
          <div className="scroll">
            <table className="table">
              <thead><tr><th>Purpose</th><th>Given</th><th>Status</th></tr></thead>
              <tbody>
                {consents.map((c) => (
                  <tr key={c.id}>
                    <td>{c.purpose}</td>
                    <td className="num">{showDate(c.granted_at.slice(0, 10))}</td>
                    <td>{c.withdrawn_at ? `Withdrawn ${showDate(c.withdrawn_at.slice(0, 10))}` : c.expires_at ? `Until ${showDate(c.expires_at.slice(0, 10))}` : "Active"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Your data</h2>
        <p className="muted">Download everything we hold about you, including your consents and a log of activity on your account.</p>
        <div className="actions">
          <a className="btn quiet" href="/api/export" download>Download my data</a>
          <button
            className="btn quiet"
            onClick={async () => {
              await api("/api/auth/logout", { method: "POST" }).catch(() => {});
              await refreshAccount();
              router.push("/");
            }}
          >
            Sign out
          </button>
        </div>
        <button
          className="link danger"
          onClick={async () => {
            if (!window.confirm("Delete your account and everything in it? This cannot be undone.")) return;
            try {
              await api("/api/account", { method: "DELETE" });
              await refreshAccount();
              router.push("/");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Delete my account
        </button>
      </section>
    </>
  );
}
