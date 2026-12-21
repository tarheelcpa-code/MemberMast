import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, members, membershipTypes } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { standingSql } from "@/lib/queries";
import { memberWhere, standingFilters } from "@/lib/member-filters";
import { formatDate } from "@/lib/dates";
import { fullName } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { Card, EmptyState, PageHeader, StandingBadge } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

export const metadata = { title: "Members" };

export default async function MembersPage({ searchParams }: PageProps<"/members">) {
  const { orgId, org } = await requireAdmin();
  const sp = await searchParams;
  const params = {
    q: typeof sp.q === "string" ? sp.q : "",
    standing: typeof sp.standing === "string" ? sp.standing : "all",
    type: typeof sp.type === "string" ? sp.type : "",
  };

  const [rows, types] = await Promise.all([
    db
      .select({
        id: members.id,
        firstName: members.firstName,
        lastName: members.lastName,
        email: members.email,
        phone: members.phone,
        city: members.city,
        expiresOn: members.expiresOn,
        standing: standingSql(org.settings.renewalWindowDays),
        typeName: membershipTypes.name,
        hasLogin: members.clerkUserId,
      })
      .from(members)
      .leftJoin(membershipTypes, eq(members.membershipTypeId, membershipTypes.id))
      .where(memberWhere(orgId, org.settings.renewalWindowDays, params))
      .orderBy(asc(members.lastName), asc(members.firstName)),
    db
      .select({ id: membershipTypes.id, name: membershipTypes.name })
      .from(membershipTypes)
      .where(eq(membershipTypes.orgId, orgId))
      .orderBy(asc(membershipTypes.sortOrder)),
  ]);

  const emails = rows.map((r) => r.email).filter(Boolean).join(", ");
  const exportQuery = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  const filtered = params.q || params.type || params.standing !== "all";

  return (
    <>
      <PageHeader
        title="Members"
        description={`${rows.length} ${filtered ? "matching" : "total"}`}
        actions={
          <>
            <CopyButton text={emails} label="Copy emails" />
            <a href={`/api/export/members?${exportQuery}`} className="btn-secondary">
              Export CSV
            </a>
            <Link href="/members/import" className="btn-secondary">
              Import
            </Link>
            <Link href="/members/new" className="btn-primary">
              Add member
            </Link>
          </>
        }
      />

      <form className="no-print mb-4 flex flex-wrap gap-2" method="get">
        <input
          name="q"
          defaultValue={params.q}
          placeholder="Search name, email, phone, city…"
          className="input sm:max-w-xs sm:flex-1"
          aria-label="Search members"
        />
        <select name="standing" defaultValue={params.standing} className="input w-auto" aria-label="Status">
          {Object.entries(standingFilters).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select name="type" defaultValue={params.type} className="input w-auto" aria-label="Membership type">
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value="none">No type</option>
        </select>
        <button className="btn-secondary">Filter</button>
        {filtered && (
          <Link href="/members" className="btn text-slate-500 hover:text-slate-800">
            Clear
          </Link>
        )}
      </form>

      <Card bodyClassName="overflow-x-auto">
        {rows.length === 0 ? (
          <EmptyState title={filtered ? "No members match those filters." : "No members yet."}>
            {!filtered && (
              <>
                <Link href="/members/new" className="link">
                  Add a member
                </Link>{" "}
                or{" "}
                <Link href="/members/import" className="link">
                  import a spreadsheet
                </Link>
                .
              </>
            )}
          </EmptyState>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Contact</th>
                <th>Type</th>
                <th>Paid through</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td>
                    <Link href={`/members/${m.id}`} className="link">
                      {m.lastName ? `${m.lastName}, ${m.firstName}` : fullName(m)}
                    </Link>
                    {m.city && <div className="text-xs text-slate-500">{m.city}</div>}
                  </td>
                  <td className="text-slate-600">
                    {m.email && <div>{m.email}</div>}
                    {m.phone && <div className="text-xs text-slate-500">{formatPhone(m.phone)}</div>}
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
        )}
      </Card>
    </>
  );
}
