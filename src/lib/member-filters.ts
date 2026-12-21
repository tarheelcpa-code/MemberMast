import "server-only";
import { and, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { members } from "@/db";
import { standingSql } from "./queries";
import { isUuid } from "./form";

export const standingFilters = {
  all: "All members",
  current: "In good standing",
  renewal: "Needs renewal",
  expiring: "Expiring soon",
  expired: "Expired",
  pending: "Pending",
  inactive: "Inactive",
} as const;
export type StandingFilter = keyof typeof standingFilters;

export type MemberFilterParams = { q?: string; standing?: string; type?: string };

/** Builds the WHERE clause shared by the members list and the CSV export. */
export function memberWhere(orgId: string, renewalWindowDays: number, p: MemberFilterParams): SQL | undefined {
  const standing = standingSql(renewalWindowDays);
  const conds: (SQL | undefined)[] = [eq(members.orgId, orgId)];

  const q = p.q?.trim();
  if (q) {
    // Phone numbers match on digits, so "919-555" finds "(919) 555-0142".
    const digits = /[^\d\s().+-]/.test(q) ? "" : q.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    conds.push(
      or(
        ilike(members.firstName, like),
        ilike(members.lastName, like),
        ilike(members.email, like),
        ilike(members.phone, like),
        digits.length >= 3 ? sql`regexp_replace(${members.phone}, '[^0-9]', '', 'g') like ${`%${digits}%`}` : undefined,
        ilike(members.city, like),
        sql`(${members.firstName} || ' ' || ${members.lastName}) ilike ${like}`,
      ),
    );
  }

  switch (p.standing as StandingFilter | undefined) {
    case "current":
      conds.push(sql`${standing} in ('active', 'expiring')`);
      break;
    case "renewal":
      conds.push(sql`${standing} in ('expiring', 'expired')`);
      break;
    case "expiring":
    case "expired":
    case "pending":
    case "inactive":
      conds.push(sql`${standing} = ${p.standing}`);
      break;
  }

  if (p.type === "none") conds.push(sql`${members.membershipTypeId} is null`);
  else if (isUuid(p.type)) conds.push(eq(members.membershipTypeId, p.type));

  return and(...conds);
}
