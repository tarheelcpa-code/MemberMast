import { and, asc, desc, eq, gte } from "drizzle-orm";
import { currentUser } from "@clerk/nextjs/server";
import { db, events, membershipTypes, payments } from "@/db";
import { findOwnMemberRecord, requireOrg } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/dates";
import { formatMoney, fullName } from "@/lib/format";
import { memberStanding } from "@/lib/membership";
import { updateOwnContact } from "@/actions/portal";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PhoneField } from "@/components/phone-field";
import { Card, DefinitionList, EmptyState, Field, PageHeader, StandingBadge } from "@/components/ui";

export const metadata = { title: "My membership" };

export default async function MyMembershipPage() {
  const ctx = await requireOrg();
  const { org } = ctx;
  const me = await findOwnMemberRecord(ctx);

  if (!me) {
    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress;
    return (
      <>
        <PageHeader title="My membership" />
        <Card>
          <EmptyState title="We couldn't find a member record for your login.">
            <p>
              {org.name} doesn&apos;t have a member on file with the email <strong>{email ?? "you signed in with"}</strong>.
              {org.contactEmail ? (
                <> Contact <a className="link" href={`mailto:${org.contactEmail}`}>{org.contactEmail}</a> to get it linked.</>
              ) : (
                <> Ask a club officer to add this email to your member record.</>
              )}
            </p>
          </EmptyState>
        </Card>
      </>
    );
  }

  const [typeRows, myPayments, upcoming] = await Promise.all([
    me.membershipTypeId
      ? db.select().from(membershipTypes).where(eq(membershipTypes.id, me.membershipTypeId)).limit(1)
      : Promise.resolve([]),
    db
      .select()
      .from(payments)
      .where(and(eq(payments.memberId, me.id), eq(payments.orgId, ctx.orgId)))
      .orderBy(desc(payments.paidOn))
      .limit(50),
    db
      .select()
      .from(events)
      .where(and(eq(events.orgId, ctx.orgId), gte(events.startsOn, todayISO())))
      .orderBy(asc(events.startsOn))
      .limit(5),
  ]);
  const type = typeRows[0];
  const standing = memberStanding(me, org.settings.renewalWindowDays);

  return (
    <>
      <PageHeader title={`Welcome, ${me.firstName}`} description={`Your membership with ${org.name}`} />

      {(standing === "expired" || standing === "expiring") && (
        <div className="card mb-6 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Your membership {standing === "expired" ? "expired" : "expires"} on <strong>{formatDate(me.expiresOn)}</strong>.
          {type && type.duesCents > 0 && <> Dues are {formatMoney(type.duesCents, org.currency)}.</>}
          {org.contactEmail && (
            <> Questions? Email <a className="link" href={`mailto:${org.contactEmail}`}>{org.contactEmail}</a>.</>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Membership">
            <DefinitionList
              items={[
                ["Name", fullName(me)],
                ["Status", <StandingBadge key="s" standing={standing} />],
                ["Membership type", type?.name],
                ["Member since", formatDate(me.joinedOn)],
                ["Paid through", me.expiresOn ? formatDate(me.expiresOn) : type && !type.durationMonths ? "Never expires" : "—"],
                ["Email on file", me.email],
              ]}
            />
          </Card>

          <Card title="Update my contact details">
            <ActionForm action={updateOwnContact} className="grid gap-4 sm:grid-cols-2">
              <PhoneField label="Phone" name="phone" defaultValue={me.phone} />
              <div className="hidden sm:block" />
              <Field label="Address" name="address1" defaultValue={me.address1 ?? ""} className="sm:col-span-2" />
              <Field label="Address line 2" name="address2" defaultValue={me.address2 ?? ""} className="sm:col-span-2" />
              <Field label="City" name="city" defaultValue={me.city ?? ""} />
              <div className="grid grid-cols-2 gap-4">
                <Field label="State" name="state" defaultValue={me.state ?? ""} />
                <Field label="ZIP" name="postalCode" defaultValue={me.postalCode ?? ""} />
              </div>
              <Field label="Emergency contact" name="emergencyContactName" defaultValue={me.emergencyContactName ?? ""} />
              <PhoneField label="Emergency phone" name="emergencyContactPhone" defaultValue={me.emergencyContactPhone} />
              <div className="sm:col-span-2">
                <SubmitButton>Save my details</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Upcoming events" bodyClassName="">
            {upcoming.length === 0 ? (
              <EmptyState title="Nothing scheduled." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcoming.map((e) => (
                  <li key={e.id} className="px-5 py-3">
                    <div className="text-sm font-medium text-slate-900">{e.title}</div>
                    <div className="text-xs text-slate-500">
                      {formatDate(e.startsOn)}
                      {e.location ? ` · ${e.location}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="My payments" bodyClassName="">
            {myPayments.length === 0 ? (
              <EmptyState title="No payments on file." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {myPayments.map((p) => (
                  <li key={p.id} className="flex justify-between px-5 py-2.5 text-sm">
                    <span>
                      {formatDate(p.paidOn)} <span className="text-slate-500 capitalize">· {p.kind}</span>
                    </span>
                    <span className="font-medium tabular-nums">{formatMoney(p.amountCents, org.currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
