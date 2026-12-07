import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { members } from "@/db";
import { addDays, todayISO } from "./dates";
import type { StandingKey } from "./membership";

/**
 * Dates are inlined as literals (not bind parameters) so the expression is
 * textually identical wherever it appears, which Postgres requires for
 * GROUP BY. Only internally generated YYYY-MM-DD strings are accepted.
 */
function dateLiteral(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error("Invalid date literal");
  return sql.raw(`'${iso}'::date`);
}

/** SQL version of memberStanding(), for filtering and counting in the database. */
export function standingSql(renewalWindowDays: number): SQL<StandingKey> {
  const today = dateLiteral(todayISO());
  const windowEnd = dateLiteral(addDays(todayISO(), renewalWindowDays));
  return sql<StandingKey>`case
    when ${members.status} = 'inactive' then 'inactive'
    when ${members.status} = 'pending' then 'pending'
    when ${members.expiresOn} is null then 'active'
    when ${members.expiresOn} < ${today} then 'expired'
    when ${members.expiresOn} <= ${windowEnd} then 'expiring'
    else 'active' end`;
}
