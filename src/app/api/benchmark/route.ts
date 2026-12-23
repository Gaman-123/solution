import { db } from "@/server/db";
import { HttpError, json, route } from "@/server/http";

const BANDS: Record<string, [number, number]> = {
  "Below 650": [300, 649], "650 to 699": [650, 699], "700 to 749": [700, 749], "750 to 799": [750, 799], "800 and above": [800, 900],
};
/** Fewer borrowers than this and we show nothing, so no one can be identified. */
const MIN_PEERS = 5;

/** Middle rate paid by other users with a similar score, on home loans. */
export const GET = route(async (req) => {
  const band = new URL(req.url).searchParams.get("band") ?? "";
  const range = BANDS[band];
  if (!range) throw new HttpError(400, "Unknown score band.");
  const [row] = await (await db()).query<{ peers: number; median: number | null; low: number | null }>(
    `select count(*)::int as peers,
       percentile_cont(0.5) within group (order by l.rate_pct)::float as median,
       percentile_cont(0.25) within group (order by l.rate_pct)::float as low
     from loans l
     join credit_reports r on r.user_id = l.user_id
     join users u on u.id = l.user_id
     where not u.sample_data and r.score between $1 and $2 and l.label ilike '%home%'`,
    range,
  );
  return json(row.peers >= MIN_PEERS ? { band, ...row } : { band, peers: row.peers, median: null, low: null, minimum: MIN_PEERS });
});
