// Creates the CreditShield tables in the database named by DATABASE_URL (in .env.local).
// Run with: npm run db:setup   It is safe to run more than once.
import { readFile } from "node:fs/promises";
import pg from "pg";
import { pgConfig } from "../src/server/pg-config.mjs";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is empty. Paste your Neon connection string into .env.local first.");
  process.exit(1);
}
let client;
try {
  client = new pg.Client({ ...(await pgConfig(url)), connectionTimeoutMillis: 20000 });
  await client.connect();
  await client.query(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  const { rows } = await client.query(
    "select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
  );
  const host = new URL(url).hostname;
  console.log(`Done. ${rows[0].n} tables are ready in ${host}.`);
} catch (e) {
  console.error(`Could not set up the database: ${e.message}`);
  process.exitCode = 1;
} finally {
  await client?.end().catch(() => {});
}
