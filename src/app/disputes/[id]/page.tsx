"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/components/store";
import { DayTrack, download, Empty, Field } from "@/components/ui";
import { calendarFile, deadline, type DeadlineView } from "@/lib/deadline";
import { plural, rupees, showDate } from "@/lib/format";
import { draft } from "@/lib/letters";
import { DISPUTE_RULES as R, OMBUDSMAN_RULES as O } from "@/lib/rules";
import type { Dispute, DraftKind } from "@/lib/types";

const LETTERS: Record<DraftKind, string> = {
  bureau: "To the bureau",
  lender: "To the lender",
  escalation: "Escalation",
  ombudsman: "Ombudsman summary",
};
type SetDispute = (change: Partial<Dispute>) => void;

export default function DisputePage() {
  const { id } = useParams<{ id: string }>();
  const { state, today, update, updateDispute } = useStore();
  const router = useRouter();
  const d = state.disputes.find((x) => x.id === id);
  if (!d)
    return (
      <Empty title="This dispute does not exist">
        <p>It may have been deleted from this browser.</p>
        <Link className="btn" href="/disputes">All disputes</Link>
      </Empty>
    );

  const set: SetDispute = (change) => updateDispute(d.id, change);
  const v = deadline(d, today);

  return (
    <>
      <p><Link href="/disputes">All disputes</Link></p>
      <h1>{d.finding.title}</h1>
      <p className="lead">{d.finding.accountLabel}</p>

      {v ? <Tracker d={d} v={v} today={today} set={set} /> : <FileForm today={today} set={set} />}
      {v && (!d.resolvedOn || (v.delayDays > 0 && !d.compensationReceived)) && <Ombudsman v={v} />}
      <Letters d={d} today={today} set={set} />

      <section>
        <h2>Attach these</h2>
        <ul>{d.finding.attachments.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <p className="muted">
        Based on the <a href={R.source} target="_blank" rel="noreferrer">RBI compensation framework</a> and{" "}
        <a href={O.source} target="_blank" rel="noreferrer">Ombudsman FAQ</a>, checked {showDate(R.checkedOn)}. Compensation does not
        apply to matters already before a court or consumer forum.
      </p>
      <button
        className="link danger"
        onClick={() => {
          if (!window.confirm("Delete this dispute and its dates? This cannot be undone.")) return;
          update((s) => ({ ...s, disputes: s.disputes.filter((x) => x.id !== d.id) }));
          router.push("/disputes");
        }}
      >
        Delete this dispute
      </button>
    </>
  );
}

function FileForm({ today, set }: { today: string; set: SetDispute }) {
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState("");
  return (
    <section className="callout hot">
      <h2>Send the complaint, then start the clock</h2>
      <p>
        Send the bureau and lender letters below yourself. The {R.resolutionDays} days count from the day you file, so come back with
        that date and your complaint number.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (date && date <= today) set({ filedOn: date, reference: reference.trim() });
        }}
      >
        <Field label="Filed on" type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label="Complaint number" value={reference} onChange={(e) => setReference(e.target.value)} />
        <button className="btn">Start the clock</button>
      </form>
    </section>
  );
}

function Tracker({ d, v, today, set }: { d: Dispute; v: DeadlineView; today: string; set: SetDispute }) {
  const filedOn = d.filedOn!;
  const heading = {
    resolved: `Resolved on day ${v.day}`,
    overdue: `${plural(v.delayDays, "day")} past the limit`,
    bureau: `Day ${v.day} of ${R.resolutionDays}`,
    lender: `Day ${v.day} of ${R.resolutionDays}`,
  }[v.stage];
  const within = (x: string, from: string, to: string) => x >= from && x <= to;

  return (
    <section className={`status ${v.stage}`}>
      <h2>{heading}</h2>
      <DayTrack view={v} />
      <p>
        {v.stage === "lender" && `${d.finding.lender} should send the correction to the bureau by ${showDate(v.lenderDue)}.`}
        {v.stage === "bureau" &&
          `The lender's ${R.lenderDays} days are over. Ask for written confirmation that the correction was sent. The complaint should be resolved by ${showDate(v.resolutionDue)}.`}
        {v.stage === "overdue" && (
          <>
            You may be entitled to <strong>{rupees(v.compensation)}</strong> so far, at ₹{R.compensationPerDay} for each day after day{" "}
            {R.resolutionDays}. The escalation letter below asks for it.
          </>
        )}
        {v.stage === "resolved" && !v.compensationDue && "It was resolved within the limit, so no compensation applies."}
        {v.stage === "resolved" && v.compensationDue && (
          <>
            It took {plural(v.delayDays, "day")} too long, so you may be entitled to <strong>{rupees(v.compensation)}</strong>. It
            should reach your bank account by about {showDate(v.compensationDue)}. Bank holidays can add a day or two.
          </>
        )}
      </p>
      {v.compensationDue && (
        <label className="check">
          <input type="checkbox" checked={!!d.compensationReceived} onChange={(e) => set({ compensationReceived: e.target.checked })} />
          I received the compensation
        </label>
      )}
      <div className="grid">
        <Field
          label="Filed on" type="date" max={d.unsatisfiedReplyOn ?? d.resolvedOn ?? today} value={filedOn}
          onChange={(e) => {
            const x = e.target.value;
            if (x && x <= (d.resolvedOn ?? today) && x <= (d.unsatisfiedReplyOn ?? today)) set({ filedOn: x });
          }}
        />
        <Field label="Complaint number" value={d.reference ?? ""} onChange={(e) => set({ reference: e.target.value })} />
        <Field
          label="Reply you disagree with" hint="Leave empty if there is none" type="date" min={filedOn} max={today}
          value={d.unsatisfiedReplyOn ?? ""}
          onChange={(e) => {
            const x = e.target.value;
            if (!x || within(x, filedOn, today)) set({ unsatisfiedReplyOn: x || undefined });
          }}
        />
        <Field
          label="Resolved on" hint="The day you got the corrected report" type="date" min={filedOn} max={today}
          value={d.resolvedOn ?? ""}
          onChange={(e) => {
            const x = e.target.value;
            if (!x || within(x, filedOn, today)) set({ resolvedOn: x || undefined, compensationReceived: undefined });
          }}
        />
      </div>
      {!d.resolvedOn && (
        <button className="btn quiet" onClick={() => download("dispute-deadlines.ics", calendarFile(d, v), "text/calendar")}>
          Add deadlines to my calendar
        </button>
      )}
    </section>
  );
}

function Ombudsman({ v }: { v: DeadlineView }) {
  const o = v.ombudsman;
  return (
    <section>
      <h2>RBI Ombudsman</h2>
      {o.open ? (
        <p>
          You can file a free complaint until <strong>{showDate(o.lastDay)}</strong>. Copy the Ombudsman summary below, then file it
          yourself at <a href={O.portal} target="_blank" rel="noreferrer">cms.rbi.org.in</a>.
        </p>
      ) : o.expired ? (
        <p>
          The {O.filingWindowDays}-day window ended on {showDate(o.lastDay)}. If the lender or bureau has written to you since, enter
          that date above, because it can extend the window.
        </p>
      ) : (
        <p>You can go to the Ombudsman from {showDate(o.from)}, or sooner if you get a reply you disagree with.</p>
      )}
    </section>
  );
}

function Letters({ d, today, set }: { d: Dispute; today: string; set: SetDispute }) {
  const [kind, setKind] = useState<DraftKind>("bureau");
  const [copied, setCopied] = useState("");
  const edited = d.drafts[kind] !== undefined;
  const text = d.drafts[kind] ?? draft(kind, d, today);
  const gaps = text.match(/\[[^\]\n]+\]/g)?.length ?? 0;
  const save = (value: string | undefined) => {
    set({ drafts: { ...d.drafts, [kind]: value } });
    setCopied("");
  };

  return (
    <section>
      <h2>Letters</h2>
      <div className="tabs" role="group" aria-label="Choose a letter">
        {(Object.keys(LETTERS) as DraftKind[]).map((k) => (
          <button key={k} aria-pressed={k === kind} onClick={() => { setKind(k); setCopied(""); }}>{LETTERS[k]}</button>
        ))}
      </div>
      <textarea aria-label={`Letter: ${LETTERS[kind]}`} rows={18} value={text} onChange={(e) => save(e.target.value)} />
      {gaps > 0 && <p className="muted">Fill in the {plural(gaps, "part")} in [square brackets] before you send it.</p>}
      <div className="actions">
        <button
          className="btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied("Copied");
            } catch {
              setCopied("Copying was blocked. Download the letter instead.");
            }
          }}
        >
          Copy letter
        </button>
        <button className="btn quiet" onClick={() => download(`${kind}-letter.txt`, text)}>Download</button>
        {edited && <button className="link" onClick={() => save(undefined)}>Undo my edits</button>}
        <span role="status">{copied}</span>
      </div>
      {edited && <p className="muted">You edited this letter, so its dates and amounts no longer update on their own.</p>}
    </section>
  );
}
