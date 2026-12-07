import type { Member } from "@/db/schema";
import { addDays, addMonths, todayISO } from "./dates";

export type StandingKey = "active" | "expiring" | "expired" | "pending" | "inactive";

export const standingLabels: Record<StandingKey, string> = {
  active: "Active",
  expiring: "Expiring soon",
  expired: "Expired",
  pending: "Pending",
  inactive: "Inactive",
};

/**
 * A member's real-world standing, combining the stored status with the
 * paid-through date. Stored status is what an admin sets; standing is what
 * the club cares about day to day.
 */
export function memberStanding(
  m: Pick<Member, "status" | "expiresOn">,
  renewalWindowDays = 30,
  today = todayISO(),
): StandingKey {
  if (m.status === "inactive") return "inactive";
  if (m.status === "pending") return "pending";
  if (!m.expiresOn) return "active";
  if (m.expiresOn < today) return "expired";
  if (m.expiresOn <= addDays(today, renewalWindowDays)) return "expiring";
  return "active";
}

/**
 * New paid-through date after a dues payment. Renewals stack on the current
 * expiration if it is still in the future, otherwise they start from the
 * payment date.
 */
export function extendExpiration(
  currentExpiresOn: string | null,
  durationMonths: number | null,
  paidOn: string,
): string | null {
  if (durationMonths == null) return null; // lifetime / never expires
  const base = currentExpiresOn && currentExpiresOn >= paidOn ? currentExpiresOn : paidOn;
  return addMonths(base, durationMonths);
}
