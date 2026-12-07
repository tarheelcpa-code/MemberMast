import type { MembershipType } from "@/db/schema";
import { recordPayment } from "@/actions/payments";
import { todayISO } from "@/lib/dates";
import { centsToInput } from "@/lib/format";
import { ActionForm, SubmitButton } from "./action-form";
import { Field } from "./ui";

type Props = {
  types: MembershipType[];
  /** Fixed member (member detail page). */
  member?: { id: string; membershipTypeId: string | null };
  /** Member picker (payments page). */
  memberOptions?: { id: string; label: string }[];
};

export function PaymentForm({ types, member, memberOptions }: Props) {
  const activeTypes = types.filter((t) => t.active || t.id === member?.membershipTypeId);
  const currentType = types.find((t) => t.id === member?.membershipTypeId) ?? activeTypes[0];

  return (
    <ActionForm action={recordPayment} resetOnSuccess className="space-y-4">
      {member ? (
        <input type="hidden" name="memberId" value={member.id} />
      ) : (
        <div>
          <label htmlFor="memberId" className="label">Member</label>
          <select id="memberId" name="memberId" className="input" defaultValue="">
            <option value="">— Not tied to a member —</option>
            {memberOptions?.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="kind" className="label">Type</label>
          <select id="kind" name="kind" className="input" defaultValue="dues">
            <option value="dues">Dues</option>
            <option value="donation">Donation</option>
            <option value="event">Event fee</option>
            <option value="other">Other</option>
          </select>
        </div>
        <Field
          label="Amount"
          name="amount"
          inputMode="decimal"
          required
          placeholder="0.00"
          defaultValue={member && currentType ? centsToInput(currentType.duesCents) : ""}
        />
        <Field label="Date paid" name="paidOn" type="date" required defaultValue={todayISO()} />
        <div>
          <label htmlFor="method" className="label">Method</label>
          <select id="method" name="method" className="input" defaultValue="check">
            <option value="check">Check</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="online">Online (PayPal, Venmo…)</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>
      <Field label="Check # / reference" name="reference" />

      <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" name="extend" defaultChecked className="mt-0.5 h-4 w-4 accent-brand-600" />
          <span>
            Renew membership with this dues payment
            <span className="block text-xs text-slate-500">
              Extends the paid-through date by the membership type&apos;s length.
            </span>
          </span>
        </label>
        <div className="mt-3">
          <label htmlFor="membershipTypeId" className="label">Renew as</label>
          <select id="membershipTypeId" name="membershipTypeId" className="input" defaultValue={member ? (currentType?.id ?? "") : ""}>
            {!member && <option value="">Member&apos;s current type</option>}
            {activeTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} — {t.durationMonths ? `${t.durationMonths} mo` : "never expires"}
              </option>
            ))}
          </select>
        </div>
      </fieldset>

      <Field label="Note" name="note" />
      <SubmitButton pendingText="Recording…">Record payment</SubmitButton>
    </ActionForm>
  );
}
