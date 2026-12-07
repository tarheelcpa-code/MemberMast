import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth, clerkClient, currentUser } from "@clerk/nextjs/server";
import { and, eq, sql, isNull } from "drizzle-orm";
import { db, organizations, membershipTypes, members, activityLog, defaultOrgSettings } from "@/db";
import type { Organization, Member } from "@/db/schema";

export type OrgContext = {
  userId: string;
  orgId: string;
  isAdmin: boolean;
  org: Organization;
};

/**
 * Creates the tenant row the first time an organization uses the app,
 * seeded with a few starter membership types.
 */
async function ensureOrganization(orgId: string): Promise<Organization> {
  const existing = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (existing[0]) return existing[0];

  const client = await clerkClient();
  const clerkOrg = await client.organizations.getOrganization({ organizationId: orgId });

  const inserted = await db
    .insert(organizations)
    .values({ id: orgId, name: clerkOrg.name, settings: defaultOrgSettings })
    .onConflictDoNothing()
    .returning();

  if (inserted[0]) {
    await db.insert(membershipTypes).values([
      { orgId, name: "Individual", duesCents: 3000, durationMonths: 12, sortOrder: 1 },
      { orgId, name: "Family", duesCents: 4500, durationMonths: 12, sortOrder: 2 },
      { orgId, name: "Lifetime", duesCents: 0, durationMonths: null, sortOrder: 3 },
    ]);
    return inserted[0];
  }
  const again = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
  return again[0];
}

/** Any signed-in user who belongs to the active organization. */
export const requireOrg = cache(async (): Promise<OrgContext> => {
  const { userId, orgId, orgRole } = await auth();
  if (!userId) redirect("/sign-in");
  if (!orgId) redirect("/select-org");
  const org = await ensureOrganization(orgId);
  return { userId, orgId, isAdmin: orgRole === "org:admin", org };
});

/** Organization admins only. Members are sent to their own portal page. */
export async function requireAdmin(): Promise<OrgContext> {
  const ctx = await requireOrg();
  if (!ctx.isAdmin) redirect("/me");
  return ctx;
}

/** For server actions: same as requireAdmin but throws instead of redirecting. */
export async function assertAdmin(): Promise<OrgContext> {
  const { userId, orgId, orgRole } = await auth();
  if (!userId || !orgId) throw new Error("You must be signed in to an organization.");
  if (orgRole !== "org:admin") throw new Error("Only organization admins can do that.");
  const org = await ensureOrganization(orgId);
  return { userId, orgId, isAdmin: true, org };
}

/**
 * Finds the member record for the signed-in user. Links by Clerk user id,
 * or on first visit by matching a verified email address.
 */
export async function findOwnMemberRecord(ctx: OrgContext): Promise<Member | null> {
  const linked = await db
    .select()
    .from(members)
    .where(and(eq(members.orgId, ctx.orgId), eq(members.clerkUserId, ctx.userId)))
    .limit(1);
  if (linked[0]) return linked[0];

  const user = await currentUser();
  const verified = (user?.emailAddresses ?? [])
    .filter((e) => e.verification?.status === "verified")
    .map((e) => e.emailAddress.toLowerCase());
  if (verified.length === 0) return null;

  for (const email of verified) {
    const match = await db
      .select()
      .from(members)
      .where(
        and(
          eq(members.orgId, ctx.orgId),
          isNull(members.clerkUserId),
          sql`lower(${members.email}) = ${email}`,
        ),
      )
      .limit(1);
    if (match[0]) {
      const [updated] = await db
        .update(members)
        .set({ clerkUserId: ctx.userId })
        .where(eq(members.id, match[0].id))
        .returning();
      return updated;
    }
  }
  return null;
}

export async function logActivity(ctx: Pick<OrgContext, "orgId" | "userId">, action: string, summary: string) {
  let actorName: string | null = null;
  try {
    const user = await currentUser();
    actorName = user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || null : null;
  } catch {
    // Logging must never block the action itself.
  }
  await db.insert(activityLog).values({
    orgId: ctx.orgId,
    actorUserId: ctx.userId,
    actorName,
    action,
    summary,
  });
}
