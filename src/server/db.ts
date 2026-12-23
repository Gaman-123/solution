import "server-only";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

/** The few database calls the app needs, so Neon and the local database work the same way. */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  tx<R>(fn: (db: Db) => Promise<R>): Promise<R>;
}

export class SetupError extends Error {}

const schema = () => readFile(path.join(process.cwd(), "db", "schema.sql"), "utf8");

async function neon(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const { pgConfig } = await import("./pg-config.mjs");
  const pool = new Pool({ ...(await pgConfig(url)), max: 5, idleTimeoutMillis: 20_000, connectionTimeoutMillis: 15_000 });
  const wrap = (run: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>): Db["query"] =>
    async <T,>(text: string, params?: unknown[]) => (await run(text, params)).rows as T[];
  const db: Db = {
    query: wrap((t, p) => pool.query(t, p)),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn({ query: wrap((t, p) => client.query(t, p)), tx: () => Promise.reject(new Error("Nested transaction")) });
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
  const [{ ok }] = await db.query<{ ok: boolean }>("select to_regclass('public.users') is not null as ok");
  if (!ok) throw new SetupError("The database has no tables yet. Run npm run db:setup, or paste db/schema.sql into the Neon SQL Editor and run it.");
  return db;
}

/** A real PostgreSQL that runs inside the app, for trying it without Neon. Data is kept in .data/. */
export async function local(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const pg = await PGlite.create(dataDir);
  await pg.exec(await schema());
  const wrap = (q: { query: (t: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }): Db["query"] =>
    async <T,>(text: string, params?: unknown[]) => (await q.query(text, params)).rows as T[];
  return {
    query: wrap(pg),
    tx: (fn) => pg.transaction((t) => fn({ query: wrap(t), tx: () => Promise.reject(new Error("Nested transaction")) })),
  };
}

const g = globalThis as unknown as { creditshieldDb?: Promise<Db>; creditshieldDbUrl?: string };

/** The database for the current DATABASE_URL. Changing .env.local switches it without a restart. */
export function db(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (!g.creditshieldDb || g.creditshieldDbUrl !== url) {
    g.creditshieldDbUrl = url;
    const made = (url ? neon(url) : local(path.join(process.cwd(), ".data", "pglite"))).catch((e) => {
      if (g.creditshieldDb === made) g.creditshieldDb = undefined; // Try again on the next request.
      throw e;
    });
    g.creditshieldDb = made;
  }
  return g.creditshieldDb;
}

/** Which database is actually in use, for the status shown in the app. */
export const usingNeon = () => !!process.env.DATABASE_URL?.trim();

export async function audit(d: Db, userId: string | null, action: string, detail: Record<string, unknown> = {}) {
  await d.query("insert into audit_log (user_id, action, detail) values ($1, $2, $3)", [userId, action, JSON.stringify(detail)]);
}
