// One step to connect Neon: asks for the connection string, saves it in .env.local and creates the tables.
// Run with: npm run connect
import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { spawnSync } from "node:child_process";

const file = new URL("../.env.local", import.meta.url);
const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log("In Neon, click Connect and copy the connection string (it starts with postgresql://).");
const url = (await rl.question("Paste it here and press Enter: ")).trim().replace(/^['"]|['"]$/g, "");
rl.close();
if (!/^postgres(ql)?:\/\/.+@.+\/.+/.test(url)) {
  console.error("That does not look like a connection string. It should start with postgresql:// .");
  process.exit(1);
}
let env = "";
try {
  env = await readFile(file, "utf8");
} catch {
  env = await readFile(new URL("../.env.example", import.meta.url), "utf8");
}
const set = (key, value) => {
  const line = `${key}=${value}`;
  env = new RegExp(`^${key}=.*$`, "m").test(env) ? env.replace(new RegExp(`^${key}=.*$`, "m"), () => line) : `${env.trimEnd()}\n${line}\n`;
};
set("DATABASE_URL", url);
if (!/^CRON_SECRET=.+$/m.test(env)) set("CRON_SECRET", randomBytes(32).toString("hex"));
await writeFile(file, env);
console.log("Saved in .env.local. Creating the tables…");
const run = spawnSync(process.execPath, ["--env-file=.env.local", "scripts/db-setup.mjs"], { stdio: "inherit", cwd: new URL("..", import.meta.url) });
if (run.status === 0) console.log("All set. Restart npm run dev, then sign up: the first account is the admin.");
process.exit(run.status ?? 1);
