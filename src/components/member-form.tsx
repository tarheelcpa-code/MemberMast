import Link from "next/link";
import type { Member, MembershipType, OrgSettings } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, SubmitButton } from "./action-form";
import { PhoneField } from "./phone-field";
import { Card, Field } from "./ui";

type Props = {
  action: (state: ActionState, fd: FormData) => Promise<ActionState>;
  member?: Member;
  types: MembershipType[];
  settings: OrgSettings;
  cancelHref: string;
  submitLabel: string;
};

export function MemberForm({ action, member, types, settings, cancelHref, submitLabel }: Props) {
  const m = member;
  return (
    <ActionForm action={action} className="space-y-6">
      <Card title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" name="firstName" required defaultValue={m?.firstName} autoComplete="off" />
          <Field label="Last name" name="lastName" required defaultValue={m?.lastName} autoComplete="off" />
          <Field
            label="Email"
            name="email"
            type="email"
            defaultValue={m?.email ?? ""}
            hint="Used for the member portal login and renewal emails."
          />
          <PhoneField label="Phone" name="phone" defaultValue={m?.phone} />
          <Field label="Address" name="address1" defaultValue={m?.address1 ?? ""} className="sm:col-span-2" />
          <Field label="Address line 2" name="address2" defaultValue={m?.address2 ?? ""} className="sm:col-span-2" />
          <Field label="City" name="city" defaultValue={m?.city ?? ""} />
          <div className="grid grid-cols-2 gap-4">
            <Field label="State" name="state" defaultValue={m?.state ?? ""} />
            <Field label="ZIP" name="postalCode" defaultValue={m?.postalCode ?? ""} />
          </div>
          <Field label="Birth date" name="birthDate" type="date" defaultValue={m?.birthDate ?? ""} />
        </div>
      </Card>

      <Card title="Membership">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="membershipTypeId" className="label">Membership type</label>
            <select id="membershipTypeId" name="membershipTypeId" className="input" defaultValue={m?.membershipTypeId ?? types.find((t) => t.active)?.id ?? ""}>
              <option value="">— None —</option>
              {types.map((t) => (
                <option key={t.id} value={t.id} disabled={!t.active && t.id !== m?.membershipTypeId}>
                  {t.name}
                  {!t.active ? " (retired)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="status" className="label">Status</label>
            <select id="status" name="status" className="input" defaultValue={m?.status ?? "active"}>
              <option value="active">Active</option>
              <option value="pending">Pending (applied, not yet approved)</option>
              <option value="inactive">Inactive (resigned, moved, etc.)</option>
            </select>
          </div>
          <Field label="Member since" name="joinedOn" type="date" defaultValue={m?.joinedOn ?? ""} hint="Defaults to today for new members." />
          <Field
            label="Paid through"
            name="expiresOn"
            type="date"
            defaultValue={m?.expiresOn ?? ""}
            hint="Updated automatically when you record a dues payment. Leave blank for never expires."
          />
        </div>
      </Card>

      {settings.customFields.length > 0 && (
        <Card title="Additional details">
          <div className="grid gap-4 sm:grid-cols-2">
            {settings.customFields.map((f) =>
              f.type === "checkbox" ? (
                <label key={f.key} className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    name={`cf_${f.key}`}
                    defaultChecked={m?.customFields?.[f.key] === "yes"}
                    className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                  />
                  {f.label}
                </label>
              ) : (
                <Field
                  key={f.key}
                  label={f.label}
                  name={`cf_${f.key}`}
                  type={f.type}
                  defaultValue={m?.customFields?.[f.key] ?? ""}
                />
              ),
            )}
          </div>
        </Card>
      )}

      <Card title="Emergency contact & notes">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Emergency contact name" name="emergencyContactName" defaultValue={m?.emergencyContactName ?? ""} />
          <PhoneField label="Emergency contact phone" name="emergencyContactPhone" defaultValue={m?.emergencyContactPhone} />
          <div className="sm:col-span-2">
            <label htmlFor="notes" className="label">Notes (admins only)</label>
            <textarea id="notes" name="notes" rows={3} className="input" defaultValue={m?.notes ?? ""} />
          </div>
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Link href={cancelHref} className="btn-secondary">Cancel</Link>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
