import Link from "next/link";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db, members, payments, events, activityLog, membershipTypes } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { standingSql } from "@/lib/queries";
import { formatDate, todayISO } from "@/lib/dates";
import { formatMoney, fullName } from "@/lib/format";
import { Card, EmptyState, PageHeader, StatCard, StandingBadge } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { orgId, org } = await requireAdmin();
  const today = todayISO();
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const standing = standingSql(org.settings.renewalWindowDays);

  const [counts, ytd, expiring, upcoming, recentPayments, recent] = await Promise.all([
    db
      .select({ standing, n: sql<number>`count(*)::int` })
      .from(members)
      .where(eq(members.orgId, orgId))
      .groupBy(standing),
    db
      .select({ kind: payments.kind, total: sql<number>`coalesce(sum(${payments.amountCents}), 0)::int` })
      .from(payments)
      .where(and(eq(payments.orgId, orgId), gte(payments.paidOn, yearStart)))
      .groupBy(payments.kind),
    db
      .select({
        id: members.id,
        firstName: members.firstName,
        lastName: members.lastName,
        expiresOn: members.expiresOn,
        standing,
        typeName: membershipTypes.name,
      })
      .from(members)
      .leftJoin(membershipTypes, eq(members.membershipTypeId, membershipTypes.id))
      .where(and(eq(members.orgId, orgId), sql`${standing} in ('expiring', 'expired')`))
      .orderBy(asc(members.expiresOn))
      .limit(10),
    db
      .select()
      .from(events)
      .where(and(eq(events.orgId, orgId), gte(events.startsOn, today)))
      .orderBy(asc(events.startsOn))
      .limit(5),
    db
      .select({
        id: payments.id,
        amountCents: payments.amountCents,
        paidOn: payments.paidOn,
        kind: payments.kind,
        memberId: members.id,
        firstName: members.firstName,
        lastName: members.lastName,
      })
      .from(payments)
      .leftJoin(members, eq(payments.memberId, members.id))
      .where(eq(payments.orgId, orgId))
      .orderBy(desc(payments.paidOn), desc(payments.createdAt))
      .limit(5),
    db
      .select()
      .from(activityLog)
      .where(eq(activityLog.orgId, orgId))
      .orderBy(desc(activityLog.createdAt))
      .limit(6),
  ]);

  const count = (k: string) => counts.find((c) => c.standing === k)?.n ?? 0;
  const total = counts.reduce((s, c) => s + c.n, 0);
  const dues = ytd.find((r) => r.kind === "dues")?.total ?? 0;
  const allYtd = ytd.reduce((s, r) => s + r.total, 0);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${org.name} at a glance`}
        actions={
          <>
            <Link href="/payments" className="btn-secondary">Record payment</Link>
            <Link href="/members/new" className="btn-primary">Add member</Link>
          </>
        }
      />

      {total === 0 && (
        <div className="card mb-6 border-brand-200 bg-brand-50 p-5">
          <h2 className="font-semibold text-brand-900">Welcome! Let&apos;s get your roster in.</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-brand-900">
            <li>
              Check your <Link className="link" href="/settings">membership types and dues</Link> (we added
              Individual, Family and Lifetime to start).
            </li>
            <li>
              <Link className="link" href="/members/import">Import your member spreadsheet</Link> as CSV, or{" "}
              <Link className="link" href="/members/new">add members one by one</Link>.
            </li>
            <li>
              Invite other officers as admins, and members to the portal, from{" "}
              <Link className="link" href="/settings/access">Settings → Logins &amp; access</Link>.
            </li>
          </ol>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="In good standing"
          value={count("active") + count("expiring")}
          hint={`${total} on the roster`}
          href="/members?standing=current"
        />
        <StatCard
          label="Expiring soon"
          value={count("expiring")}
          hint={`Within ${org.settings.renewalWindowDays} days`}
          href="/members?standing=expiring"
        />
        <StatCard
          label="Expired"
          value={count("expired")}
          hint={count("pending") ? `${count("pending")} pending approval` : "Need to renew"}
          href="/members?standing=expired"
        />
        <StatCard
          label={`Dues collected ${today.slice(0, 4)}`}
          value={formatMoney(dues, org.currency)}
          hint={`${formatMoney(allYtd, org.currency)} total income`}
          href="/payments"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card
          title="Renewals needed"
          className="lg:col-span-2"
          bodyClassName=""
          actions={
            <Link href="/members?standing=renewal" className="link text-sm">
              View all
            </Link>
          }
        >
          {expiring.length === 0 ? (
            <EmptyState title="Everyone is paid up." />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Type</th>
                    <th>Expires</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {expiring.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <Link className="link" href={`/members/${m.id}`}>
                          {fullName(m)}
                        </Link>
                      </td>
                      <td className="text-slate-600">{m.typeName ?? "—"}</td>
                      <td className="tabular-nums">{formatDate(m.expiresOn)}</td>
                      <td>
                        <StandingBadge standing={m.standing} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          title="Upcoming events"
          bodyClassName=""
          actions={
            <Link href="/events" className="link text-sm">
              All events
            </Link>
          }
        >
          {upcoming.length === 0 ? (
            <EmptyState title="No upcoming events">
              <Link className="link" href="/events/new">
                Schedule one
              </Link>
            </EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((e) => (
                <li key={e.id} className="px-5 py-3">
                  <Link href={`/events/${e.id}`} className="link">
                    {e.title}
                  </Link>
                  <div className="text-xs text-slate-500">
                    {formatDate(e.startsOn)}
                    {e.location ? ` · ${e.location}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Recent payments"
          className="lg:col-span-2"
          bodyClassName=""
          actions={
            <Link href="/payments" className="link text-sm">
              All payments
            </Link>
          }
        >
          {recentPayments.length === 0 ? (
            <EmptyState title="No payments recorded yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <tbody>
                  {recentPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="tabular-nums text-slate-600">{formatDate(p.paidOn)}</td>
                      <td>
                        {p.memberId ? (
                          <Link className="link" href={`/members/${p.memberId}`}>
                            {p.firstName} {p.lastName}
                          </Link>
                        ) : (
                          <span className="text-slate-500">No member</span>
                        )}
                      </td>
                      <td className="text-slate-600 capitalize">{p.kind}</td>
                      <td className="text-right font-medium tabular-nums">
                        {formatMoney(p.amountCents, org.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          title="Recent activity"
          bodyClassName=""
          actions={
            <Link href="/activity" className="link text-sm">
              View log
            </Link>
          }
        >
          {recent.length === 0 ? (
            <EmptyState title="Nothing yet." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((a) => (
                <li key={a.id} className="px-5 py-2.5 text-sm">
                  <div className="text-slate-800">{a.summary}</div>
                  <div className="text-xs text-slate-500">
                    {a.actorName ?? "Someone"} ·{" "}
                    {a.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
