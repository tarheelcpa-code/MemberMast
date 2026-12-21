import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, members, membershipTypes, payments, events, eventAttendance } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/form";
import { formatDate } from "@/lib/dates";
import { formatMoney, fullName } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { memberStanding } from "@/lib/membership";
import { deleteMember, unlinkMemberLogin } from "@/actions/members";
import { deletePayment } from "@/actions/payments";
import { ConfirmButton } from "@/components/action-form";
import { PaymentForm } from "@/components/payment-form";
import { Badge, Card, DefinitionList, EmptyState, PageHeader, StandingBadge } from "@/components/ui";

export const metadata = { title: "Member" };

export default async function MemberPage({ params }: PageProps<"/members/[id]">) {
  const { id } = await params;
  const { orgId, org } = await requireAdmin();
  if (!isUuid(id)) notFound();

  const [[member], types, history, attended] = await Promise.all([
    db.select().from(members).where(and(eq(members.id, id), eq(members.orgId, orgId))).limit(1),
    db.select().from(membershipTypes).where(eq(membershipTypes.orgId, orgId)).orderBy(asc(membershipTypes.sortOrder)),
    db
      .select()
      .from(payments)
      .where(and(eq(payments.memberId, id), eq(payments.orgId, orgId)))
      .orderBy(desc(payments.paidOn), desc(payments.createdAt)),
    db
      .select({ id: events.id, title: events.title, startsOn: events.startsOn })
      .from(eventAttendance)
      .innerJoin(events, eq(eventAttendance.eventId, events.id))
      .where(and(eq(eventAttendance.memberId, id), eq(events.orgId, orgId)))
      .orderBy(desc(events.startsOn)),
  ]);
  if (!member) notFound();

  const type = types.find((t) => t.id === member.membershipTypeId);
  const standing = memberStanding(member, org.settings.renewalWindowDays);
  const address = [
    member.address1,
    member.address2,
    [member.city, [member.state, member.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join("\n");
  const totalPaid = history.reduce((s, p) => s + p.amountCents, 0);

  return (
    <>
      <PageHeader
        title={fullName(member)}
        back={{ href: "/members", label: "Members" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StandingBadge standing={standing} />
            {type && <Badge>{type.name}</Badge>}
            {member.clerkUserId && <Badge>Portal login linked</Badge>}
          </span>
        }
        actions={
          <>
            {member.email && (
              <a href={`mailto:${member.email}`} className="btn-secondary">
                Email
              </a>
            )}
            <Link href={`/members/${id}/edit`} className="btn-primary">
              Edit
            </Link>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Details">
            <DefinitionList
              items={[
                ["Email", member.email && <a className="link" href={`mailto:${member.email}`}>{member.email}</a>],
                ["Phone", member.phone && <a className="link" href={`tel:${member.phone}`}>{formatPhone(member.phone)}</a>],
                ["Address", address && <span className="whitespace-pre-line">{address}</span>],
                ["Birth date", member.birthDate && formatDate(member.birthDate)],
                ["Member since", formatDate(member.joinedOn)],
                ["Paid through", member.expiresOn ? formatDate(member.expiresOn) : type && !type.durationMonths ? "Never expires" : "—"],
                ["Emergency contact", [member.emergencyContactName, formatPhone(member.emergencyContactPhone)].filter(Boolean).join(" · ")],
                ...org.settings.customFields.map((f): [string, React.ReactNode] => [f.label, member.customFields?.[f.key]]),
              ]}
            />
            {member.notes && (
              <div className="mt-5 rounded-lg bg-amber-50 p-3 text-sm whitespace-pre-line text-amber-900">
                {member.notes}
              </div>
            )}
          </Card>

          <Card title={`Payment history · ${formatMoney(totalPaid, org.currency)}`} bodyClassName="overflow-x-auto">
            {history.length === 0 ? (
              <EmptyState title="No payments recorded." />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Method</th>
                    <th className="text-right">Amount</th>
                    <th className="no-print" />
                  </tr>
                </thead>
                <tbody>
                  {history.map((p) => (
                    <tr key={p.id}>
                      <td className="tabular-nums">{formatDate(p.paidOn)}</td>
                      <td className="capitalize">{p.kind}</td>
                      <td className="text-slate-600 capitalize">
                        {p.method}
                        {p.reference ? ` #${p.reference}` : ""}
                        {p.note && <div className="text-xs normal-case text-slate-500">{p.note}</div>}
                      </td>
                      <td className="text-right font-medium tabular-nums">{formatMoney(p.amountCents, org.currency)}</td>
                      <td className="no-print text-right">
                        <ConfirmButton
                          action={deletePayment}
                          hidden={{ id: p.id }}
                          message="Delete this payment? The member's paid-through date will not change automatically."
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

          <Card title={`Event attendance · ${attended.length}`} bodyClassName="">
            {attended.length === 0 ? (
              <EmptyState title="No attendance recorded." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {attended.map((e) => (
                  <li key={e.id} className="flex justify-between px-5 py-2.5 text-sm">
                    <Link className="link" href={`/events/${e.id}`}>{e.title}</Link>
                    <span className="tabular-nums text-slate-500">{formatDate(e.startsOn)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="no-print space-y-6">
          <Card title="Record a payment">
            <PaymentForm types={types} member={{ id: member.id, membershipTypeId: member.membershipTypeId }} />
          </Card>

          <Card title="Danger zone">
            <div className="space-y-3 text-sm text-slate-600">
              {member.clerkUserId && (
                <div className="flex items-center justify-between gap-3">
                  <span>Unlink the portal login from this record.</span>
                  <ConfirmButton action={unlinkMemberLogin} hidden={{ id: member.id }} message="Unlink this member's portal login?" className="btn-secondary btn-sm">
                    Unlink
                  </ConfirmButton>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span>Tip: mark members <em>Inactive</em> to keep their history.</span>
                <ConfirmButton
                  action={deleteMember}
                  hidden={{ id: member.id }}
                  message={`Permanently delete ${fullName(member)}? Their payments stay in your records but are no longer linked.`}
                >
                  Delete
                </ConfirmButton>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
