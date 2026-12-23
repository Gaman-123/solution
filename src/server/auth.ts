import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db, type Db } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const COOKIE = "cs_session";
const SESSION_DAYS = 30;

export interface User {
  id: string;
  email: string;
  name: string | null;
  isAdmin: boolean;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${(await scrypt(pw, salt, 64)).toString("hex")}`;
}

export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [algo, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const got = await scrypt(pw, Buffer.from(salt, "hex"), 64);
  const want = Buffer.from(hash, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const admins = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export async function startSession(d: Db, userId: string, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  await d.query(
    `insert into sessions (token_hash, user_id, expires_at, user_agent) values ($1, $2, now() + interval '${SESSION_DAYS} days', $3)`,
    [sha(token), userId, userAgent?.slice(0, 200) ?? null],
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await db()).query("delete from sessions where token_hash = $1", [sha(token)]);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [u] = await (await db()).query<{ id: string; email: string; name: string | null; is_admin: boolean }>(
    `select u.id, u.email, u.name, u.is_admin from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and u.deleted_at is null`,
    [sha(token)],
  );
  return u ? { id: u.id, email: u.email, name: u.name, isAdmin: u.is_admin || admins().includes(u.email) } : null;
}

export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 200;
