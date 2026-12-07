import type { ClubEvent } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, SubmitButton } from "./action-form";
import { Field } from "./ui";

export function EventForm({
  action,
  event,
  submitLabel,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  event?: ClubEvent;
  submitLabel: string;
}) {
  return (
    <ActionForm action={action} className="space-y-4">
      <Field label="Title" name="title" required defaultValue={event?.title} placeholder="e.g. Spring Bass Tournament" />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Date" name="startsOn" type="date" required defaultValue={event?.startsOn} />
        <Field label="Start time" name="startTime" type="time" defaultValue={event?.startTime ?? ""} />
      </div>
      <Field label="Location" name="location" defaultValue={event?.location ?? ""} />
      <div>
        <label htmlFor="description" className="label">Description</label>
        <textarea id="description" name="description" rows={3} className="input" defaultValue={event?.description ?? ""} />
      </div>
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
