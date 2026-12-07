import { notFound } from "next/navigation";
import { and, asc, eq, ne } from "drizzle-orm";
import { db, events, eventAttendance, members } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/form";
import { formatDate } from "@/lib/dates";
import { deleteEvent, saveAttendance, updateEvent } from "@/actions/events";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { EventForm } from "@/components/event-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Event" };

export default async function EventPage({ params }: PageProps<"/events/[id]">) {
  const { id } = await params;
  const { orgId } = await requireAdmin();
  if (!isUuid(id)) notFound();

  const [[event], roster, present] = await Promise.all([
    db.select().from(events).where(and(eq(events.id, id), eq(events.orgId, orgId))).limit(1),
    db
      .select({ id: members.id, firstName: members.firstName, lastName: members.lastName, status: members.status })
      .from(members)
      .where(and(eq(members.orgId, orgId), ne(members.status, "inactive")))
      .orderBy(asc(members.lastName), asc(members.firstName)),
    db.select({ memberId: eventAttendance.memberId }).from(eventAttendance).where(eq(eventAttendance.eventId, id)),
  ]);
  if (!event) notFound();
  const presentIds = new Set(present.map((p) => p.memberId));

  return (
    <>
      <PageHeader
        title={event.title}
        description={`${formatDate(event.startsOn)}${event.location ? ` · ${event.location}` : ""}`}
        back={{ href: "/events", label: "Events" }}
        actions={
          <ConfirmButton action={deleteEvent} hidden={{ id: event.id }} message="Delete this event and its attendance?" className="btn-danger">
            Delete event
          </ConfirmButton>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={`Attendance · ${presentIds.size} of ${roster.length}`} className="lg:col-span-2">
          {roster.length === 0 ? (
            <p className="text-sm text-slate-500">Add members first to take attendance.</p>
          ) : (
            <ActionForm action={saveAttendance.bind(null, event.id)}>
              <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {roster.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
                    <input
                      type="checkbox"
                      name="memberIds"
                      value={m.id}
                      defaultChecked={presentIds.has(m.id)}
                      className="h-4 w-4 accent-brand-600"
                    />
                    {m.lastName}, {m.firstName}
                  </label>
                ))}
              </div>
              <div className="mt-4">
                <SubmitButton>Save attendance</SubmitButton>
              </div>
            </ActionForm>
          )}
        </Card>
        <Card title="Event details">
          <EventForm action={updateEvent.bind(null, event.id)} event={event} submitLabel="Save event" />
        </Card>
      </div>
    </>
  );
}
