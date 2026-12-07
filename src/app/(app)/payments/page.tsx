import Link from "next/link";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, members, membershipTypes, payments } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { deletePayment } from "@/actions/payments";
import { ConfirmButton } from "@/components/action-form";
import { PaymentForm } from "@/components/payment-form";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const { orgId, org } = await requireAdmin();
  const sp = await searchParams;
  const currentYear = Number(todayISO().slice(0, 4));
  const year = Number(typeof sp.year === "string" ? sp.year : currentYear) || currentYear;
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  const [rows, totals, years, memberOptions, types] = await Promise.all([
    db
      .select({
        id: payments.id,
        paidOn: payments.paidOn,
        kind: payments.kind,
        method: payments.method,
        reference: payments.reference,
        note: payments.note,
        amountCents: payments.amountCents,
        memberId: members.id,
        firstName: members.firstName,
        lastName: members.lastName,
      })
      .from(payments)
      .leftJoin(members, eq(payments.memberId, members.id))
      .where(and(eq(payments.orgId, orgId), gte(payments.paidOn, from), lte(payments.paidOn, to)))
      .orderBy(desc(payments.paidOn), desc(payments.createdAt)),
    db
      .select({ kind: payments.kind, total: sql<number>`sum(${payments.amountCents})::int` })
      .from(payments)
      .where(and(eq(payments.orgId, orgId), gte(payments.paidOn, from), lte(payments.paidOn, to)))
      .groupBy(payments.kind),
    db
      .selectDistinct({ y: sql<number>`extract(year from ${payments.paidOn})::int` })
      .from(payments)
      .where(eq(payments.orgId, orgId)),
    db
      .select({ id: members.id, firstName: members.firstName, lastName: members.lastName })
      .from(members)
      .where(eq(members.orgId, orgId))
      .orderBy(asc(members.lastName), asc(members.firstName)),
    db.select().from(membershipTypes).where(eq(membershipTypes.orgId, orgId)).orderBy(asc(membershipTypes.sortOrder)),
  ]);

  const yearList = Array.from(new Set([currentYear, year, ...years.map((y) => y.y)])).sort((a, b) => b - a);
  const grand = totals.reduce((s, t) => s + t.total, 0);

  return (
    <>
      <PageHeader
        title="Payments"
        description="Dues, donations and other income."
        actions={
          <a href={`/api/export/payments?year=${year}`} className="btn-secondary">
            Export {year} CSV
          </a>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="no-print flex flex-wrap gap-2">
            {yearList.map((y) => (
              <Link
                key={y}
                href={`/payments?year=${y}`}
                className={`btn btn-sm ${y === year ? "bg-brand-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                {y}
              </Link>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(["dues", "donation", "event", "other"] as const).map((k) => (
              <div key={k} className="card p-4">
                <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">{k === "event" ? "Event fees" : k}</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {formatMoney(totals.find((t) => t.kind === k)?.total ?? 0, org.currency)}
                </div>
              </div>
            ))}
          </div>

          <Card title={`${year} · ${rows.length} payments · ${formatMoney(grand, org.currency)}`} bodyClassName="overflow-x-auto">
            {rows.length === 0 ? (
              <EmptyState title={`No payments recorded in ${year}.`} />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Member</th>
                    <th>Type</th>
                    <th>Method</th>
                    <th className="text-right">Amount</th>
                    <th className="no-print" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id}>
                      <td className="tabular-nums">{formatDate(p.paidOn)}</td>
                      <td>
                        {p.memberId ? (
                          <Link className="link" href={`/members/${p.memberId}`}>
                            {p.firstName} {p.lastName}
                          </Link>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                        {p.note && <div className="text-xs text-slate-500">{p.note}</div>}
                      </td>
                      <td className="capitalize">{p.kind}</td>
                      <td className="text-slate-600 capitalize">
                        {p.method}
                        {p.reference ? ` #${p.reference}` : ""}
                      </td>
                      <td className="text-right font-medium tabular-nums">{formatMoney(p.amountCents, org.currency)}</td>
                      <td className="no-print text-right">
                        <ConfirmButton
                          action={deletePayment}
                          hidden={{ id: p.id }}
                          message="Delete this payment? Paid-through dates will not change automatically."
                          className="text-xs text-slate-400 hover:text-red-600"
                        >
                          Delete
                        </ConfirmButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <div className="no-print">
          <Card title="Record a payment">
            <PaymentForm
              types={types}
              memberOptions={memberOptions.map((m) => ({ id: m.id, label: `${m.lastName}, ${m.firstName}` }))}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
