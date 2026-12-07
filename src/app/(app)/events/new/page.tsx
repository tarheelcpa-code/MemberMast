import { requireAdmin } from "@/lib/auth";
import { createEvent } from "@/actions/events";
import { EventForm } from "@/components/event-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "New event" };

export default async function NewEventPage() {
  await requireAdmin();
  return (
    <div className="max-w-2xl">
      <PageHeader title="New event" back={{ href: "/events", label: "Events" }} />
      <Card>
        <EventForm action={createEvent} submitLabel="Create event" />
      </Card>
    </div>
  );
}
