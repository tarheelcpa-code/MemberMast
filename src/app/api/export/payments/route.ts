import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db, members, payments } from "@/db";
import { toCSV } from "@/lib/csv";

export async function GET(req: NextRequest) {
  const { orgId, orgRole } = await auth();
  if (!orgId || orgRole !== "org:admin") return new NextResponse("Forbidden", { status: 403 });

  const year = Number(req.nextUrl.searchParams.get("year")) || new Date().getFullYear();
  const rows = await db
    .select({ p: payments, firstName: members.firstName, lastName: members.lastName, email: members.email })
    .from(payments)
    .leftJoin(members, eq(payments.memberId, members.id))
    .where(and(eq(payments.orgId, orgId), gte(payments.paidOn, `${year}-01-01`), lte(payments.paidOn, `${year}-12-31`)))
    .orderBy(asc(payments.paidOn));

  const header = ["Date", "First Name", "Last Name", "Email", "Type", "Method", "Reference", "Amount", "Note"];
  const body = rows.map(({ p, firstName, lastName, email }) => [
    p.paidOn, firstName, lastName, email, p.kind, p.method, p.reference, (p.amountCents / 100).toFixed(2), p.note,
  ]);

  return new NextResponse(toCSV([header, ...body]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payments-${year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
