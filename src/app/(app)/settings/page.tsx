import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, membershipTypes } from "@/db";
import { MAX_CUSTOM_FIELDS } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { centsToInput, formatMoney } from "@/lib/format";
import {
  addCustomField,
  createMembershipType,
  deleteMembershipType,
  removeCustomField,
  updateMembershipType,
  updateOrganization,
} from "@/actions/settings";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { Card, Field, PageHeader } from "@/components/ui";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { orgId, org } = await requireAdmin();
  const types = await db
    .select()
    .from(membershipTypes)
    .where(eq(membershipTypes.orgId, orgId))
    .orderBy(asc(membershipTypes.sortOrder));

  return (
    <>
      <PageHeader
        title="Settings"
        actions={<Link href="/settings/access" className="btn-secondary">Logins &amp; access</Link>}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Organization">
          <ActionForm action={updateOrganization} className="space-y-4">
            <Field label="Name" name="name" required defaultValue={org.name} />
            <Field label="Contact email" name="contactEmail" type="email" defaultValue={org.contactEmail ?? ""} hint="Shown to members in their portal." />
            <Field
              label="“Expiring soon” window (days)"
              name="renewalWindowDays"
              type="number"
              min={0}
              max={365}
              defaultValue={org.settings.renewalWindowDays}
              hint="Members whose paid-through date is within this many days are flagged for renewal."
            />
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </Card>

        <Card title="Custom member fields">
          <p className="mb-3 text-sm text-slate-600">
            Track anything extra about members — e.g. boat name, fishing license number, or volunteer interests.{" "}
            <span className="text-slate-500">
              Using {org.settings.customFields.length} of {MAX_CUSTOM_FIELDS}.
            </span>
          </p>
          {org.settings.customFields.length > 0 && (
            <ul className="mb-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {org.settings.customFields.map((f) => (
                <li key={f.key} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>
                    {f.label} <span className="text-xs text-slate-500">({f.type})</span>
                  </span>
                  <ConfirmButton
                    action={removeCustomField}
                    hidden={{ key: f.key }}
                    message={`Remove "${f.label}"? Existing values are kept but hidden.`}
                    className="text-xs text-slate-400 hover:text-red-600"
                  >
                    Remove
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          )}
          {org.settings.customFields.length >= MAX_CUSTOM_FIELDS ? (
            <p className="text-sm text-slate-600">
              You&apos;ve reached the limit of {MAX_CUSTOM_FIELDS} custom fields. Remove one to add another.
            </p>
          ) : (
          <ActionForm action={addCustomField} resetOnSuccess className="flex flex-wrap items-end gap-2">
            <Field label="Label" name="label" required className="min-w-40 flex-1" />
            <div>
              <label htmlFor="type" className="label">Type</label>
              <select id="type" name="type" className="input">
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
                <option value="checkbox">Yes / no</option>
              </select>
            </div>
            <SubmitButton className="btn-secondary">Add field</SubmitButton>
          </ActionForm>
          )}
        </Card>

        <Card title="Membership types & dues" className="lg:col-span-2">
          <p className="mb-4 text-sm text-slate-600">
            Length is how many months a dues payment adds to the paid-through date. Leave it blank for memberships
            that never expire (lifetime, honorary).
          </p>
          <div className="space-y-3">
            {types.map((t) => (
              <div key={t.id} className={`rounded-lg border p-3 ${t.active ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50"}`}>
                <ActionForm action={updateMembershipType.bind(null, t.id)} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto_auto]">
                  <Field label="Name" name={`name`} id={`name-${t.id}`} required defaultValue={t.name} />
                  <Field label="Dues" name="dues" id={`dues-${t.id}`} inputMode="decimal" defaultValue={centsToInput(t.duesCents)} />
                  <Field label="Length (months)" name="durationMonths" id={`dur-${t.id}`} type="number" min={1} max={120} defaultValue={t.durationMonths ?? ""} placeholder="Never" />
                  <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                    <input type="checkbox" name="active" defaultChecked={t.active} className="h-4 w-4 accent-brand-600" /> Active
                  </label>
                  <SubmitButton className="btn-secondary">Save</SubmitButton>
                </ActionForm>
                <div className="mt-2 flex justify-end">
                  <ConfirmButton
                    action={deleteMembershipType}
                    hidden={{ id: t.id }}
                    message={`Delete "${t.name}"? If members use it, it will be retired instead.`}
                    className="text-xs text-slate-400 hover:text-red-600"
                  >
                    Delete
                  </ConfirmButton>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 border-t border-slate-200 pt-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Add a membership type</h3>
            <ActionForm action={createMembershipType} resetOnSuccess className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <Field label="Name" name="name" id="new-name" required placeholder="e.g. Junior (under 18)" />
              <Field label="Dues" name="dues" id="new-dues" inputMode="decimal" placeholder={formatMoney(0, org.currency)} />
              <Field label="Length (months)" name="durationMonths" id="new-dur" type="number" min={1} max={120} defaultValue={12} />
              <SubmitButton>Add</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  );
}
