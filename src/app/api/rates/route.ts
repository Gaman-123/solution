import { db } from "@/server/db";
import { json, route } from "@/server/http";

/** Public reference data: repo rate history and where to send disputes. */
export const GET = route(async () => {
  const d = await db();
  const repo = await d.query(
    "select effective_on::text as \"effectiveOn\", rate_pct::float as \"ratePct\", source, verified from repo_rates order by effective_on",
  );
  const lenders = await d.query(
    `select name, kind, aliases, grievance_email as "grievanceEmail", grievance_url as "grievanceUrl",
       nodal_officer as "nodalOfficer", notes, verified_on::text as "verifiedOn"
     from lenders order by kind, name`,
  );
  return json({ repo, lenders });
});
