// Turns a Neon connection string into pg settings.
// Some networks (college or office Wi-Fi) refuse to look up *.neon.tech names. When the normal lookup
// fails, the address is looked up through public DNS instead. TLS still checks the certificate against
// the real host name, and that name is also what tells Neon which database to use.
import { lookup } from "node:dns/promises";
import { Resolver } from "node:dns/promises";

/** @param {string} url */
export async function pgConfig(url) {
  const u = new URL(url);
  const host = u.hostname;
  const config = {
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)) || "postgres",
    port: Number(u.port) || 5432,
    host,
    ssl: u.searchParams.get("sslmode") === "disable" ? false : { servername: host, rejectUnauthorized: true },
    enableChannelBinding: u.searchParams.get("channel_binding") === "require",
  };
  try {
    await lookup(host);
  } catch {
    const resolver = new Resolver({ timeout: 4000, tries: 2 });
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    const [ip] = await resolver.resolve4(host);
    if (ip) config.host = ip;
  }
  return config;
}
