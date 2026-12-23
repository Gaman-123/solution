import { beforeAll, describe, expect, it } from "vitest";
import { sample } from "@/lib/sample";
import type { AppState } from "@/lib/types";
import { local, type Db } from "./db";
import { cleanState, Conflict, loadState, saveState } from "./state";

let d: Db;
const newUser = async (email: string) =>
  (await d.query<{ id: string }>("insert into users (email, password_hash) values ($1, 'x') returning id", [email]))[0].id;

beforeAll(async () => {
  d = await local(); // In memory: the same schema file Neon uses.
});

const full = (): AppState => {
  const s = sample("2026-12-23");
  return {
    ...s,
    transactions: s.transactions ?? [],
    isSample: true,
    dismissed: ["late:s-bike:2026-05"],
    disputes: [
      {
        id: "d-1",
        bureau: "TransUnion CIBIL",
        createdOn: "2026-12-01",
        filedOn: "2026-12-02",
        reference: "CMP/1",
        drafts: { bureau: "Subject: hello" },
        finding: { key: "late:s-edu:2026-09", kind: "late-but-paid", accountId: "s-edu", lender: "Sahyadri Bank", accountLabel: "Sahyadri", title: "t", reportSays: "r", evidenceSays: "e", confidence: "high", attachments: ["a"] },
        events: [{ id: "e1", on: "2026-12-02", kind: "filed", text: "Filed online" }, { id: "e2", on: "2026-12-10", kind: "reply", text: "We received it", replyKind: "acknowledged" }],
      },
    ],
  };
};

describe("saving to the database", () => {
  it("runs the schema twice without errors", async () => {
    const { readFile } = await import("node:fs/promises");
    const { PGlite } = await import("@electric-sql/pglite");
    const pg = await PGlite.create();
    const sql = await readFile("db/schema.sql", "utf8");
    await pg.exec(sql);
    await pg.exec(sql);
    const tables = await pg.query<{ n: number }>("select count(*)::int as n from information_schema.tables where table_schema = 'public'");
    expect(tables.rows[0].n).toBe(20);
  });

  it("gives back exactly what was saved", async () => {
    const id = await newUser("roundtrip@example.com");
    const state = cleanState(JSON.parse(JSON.stringify(full())));
    const v = await saveState(d, id, state, 0);
    expect(v).toBe(1);
    const back = await loadState(d, id);
    expect(back.version).toBe(1);
    expect(JSON.parse(JSON.stringify(back.state))).toEqual(JSON.parse(JSON.stringify(state)));
  });

  it("saves again over existing data and keeps reminders for kept disputes", async () => {
    const id = await newUser("again@example.com");
    const state = full();
    await saveState(d, id, state, 0);
    await d.query("insert into notifications (user_id, dispute_id, kind, title, body, due_on) values ($1, $2, 'x', 't', 'b', '2026-12-20')", [id, `${id}:d-1`]);
    const fewer = { ...state, transactions: state.transactions.slice(0, 3), loans: [] };
    expect(await saveState(d, id, fewer, 1)).toBe(2);
    const back = await loadState(d, id);
    expect(back.state.transactions).toHaveLength(3);
    expect(back.state.loans).toEqual([]);
    expect(await d.query("select 1 from notifications where user_id = $1", [id])).toHaveLength(1);
    await saveState(d, id, { ...fewer, disputes: [] }, 2);
    expect(await d.query("select 1 from notifications where user_id = $1", [id])).toHaveLength(0);
  });

  it("refuses a save from an out-of-date device", async () => {
    const id = await newUser("conflict@example.com");
    await saveState(d, id, full(), 0);
    await expect(saveState(d, id, full(), 0)).rejects.toBeInstanceOf(Conflict);
  });

  it("keeps users apart", async () => {
    const a = await newUser("a@example.com");
    const b = await newUser("b@example.com");
    await saveState(d, a, full(), 0);
    expect((await loadState(d, b)).state.report).toBeUndefined();
    // The same browser data can be moved into two accounts.
    await saveState(d, b, full(), 0);
    expect((await loadState(d, a)).state.disputes[0].id).toBe("d-1");
    expect((await loadState(d, b)).state.disputes[0].id).toBe("d-1");
  });

  it("rejects bad data before it reaches the database", () => {
    const bad = (change: (s: Record<string, any>) => void) => {
      const s = JSON.parse(JSON.stringify(full()));
      change(s);
      return () => cleanState(s);
    };
    expect(bad((s) => (s.report.reportDate = "2026-02-30"))).toThrow(/report date/);
    expect(bad((s) => (s.report.accounts[0].history[0].month = "2026-13"))).toThrow(/month/);
    expect(bad((s) => (s.transactions[0].amount = -5))).toThrow(/transaction amount/);
    expect(bad((s) => (s.loans[0].ratePct = 50))).toThrow(/interest rate/);
    expect(bad((s) => ((s.disputes[0].filedOn = undefined), (s.disputes[0].resolvedOn = "2026-12-20")))).toThrow(/dispute dates/);
    expect(bad((s) => (s.report.accounts[1].id = s.report.accounts[0].id))).toThrow(/account list/);
    expect(() => cleanState(null)).toThrow();
  });
});
