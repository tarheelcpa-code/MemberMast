import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { asc, eq } from "drizzle-orm";
import { db, members, membershipTypes, organizations } from "@/db";
import { memberWhere } from "@/lib/member-filters";
import { memberStanding, standingLabels } from "@/lib/membership";
import { toCSV } from "@/lib/csv";
import { todayISO } from "@/lib/dates";

export async function GET(req: NextRequest) {
  const { orgId, orgRole } = await auth();
  if (!orgId || orgRole !== "org:admin") return new NextResponse("Forbidden", { status: 403 });

  const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (!org) return new NextResponse("Not found", { status: 404 });

  const sp = req.nextUrl.searchParams;
  const rows = await db
    .select({ m: members, typeName: membershipTypes.name })
    .from(members)
    .leftJoin(membershipTypes, eq(members.membershipTypeId, membershipTypes.id))
    .where(
      memberWhere(orgId, org.settings.renewalWindowDays, {
        q: sp.get("q") ?? undefined,
        standing: sp.get("standing") ?? undefined,
        type: sp.get("type") ?? undefined,
      }),
    )
    .orderBy(asc(members.lastName), asc(members.firstName));

  const custom = org.settings.customFields;
  const header = [
    "First Name", "Last Name", "Email", "Phone", "Address", "Address 2", "City", "State", "Zip",
    "Membership Type", "Status", "Standing", "Joined", "Expires", "Birth Date",
    "Emergency Contact", "Emergency Phone", "Notes", ...custom.map((f) => f.label),
  ];
  const body = rows.map(({ m, typeName }) => [
    m.firstName, m.lastName, m.email, m.phone, m.address1, m.address2, m.city, m.state, m.postalCode,
    typeName, m.status, standingLabels[memberStanding(m, org.settings.renewalWindowDays)],
    m.joinedOn, m.expiresOn, m.birthDate, m.emergencyContactName, m.emergencyContactPhone, m.notes,
    ...custom.map((f) => m.customFields?.[f.key] ?? ""),
  ]);

  return new NextResponse(toCSV([header, ...body]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="members-${todayISO()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
