import Link from "next/link";
import { asc, desc, eq, gte, lt, and, sql } from "drizzle-orm";
import { db, events, eventAttendance } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/dates";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Events" };

function formatTime(t: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return ` · ${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export default async function EventsPage() {
  const { orgId } = await requireAdmin();
  const today = todayISO();
  const attendees = sql<number>`(select count(*)::int from ${eventAttendance} where ${eventAttendance.eventId} = ${events.id})`;

  const [upcoming, past] = await Promise.all([
    db
      .select({ e: events, attendees })
      .from(events)
      .where(and(eq(events.orgId, orgId), gte(events.startsOn, today)))
      .orderBy(asc(events.startsOn)),
    db
      .select({ e: events, attendees })
      .from(events)
      .where(and(eq(events.orgId, orgId), lt(events.startsOn, today)))
      .orderBy(desc(events.startsOn))
      .limit(100),
  ]);

  const list = (rows: typeof upcoming, empty: string) =>
    rows.length === 0 ? (
      <EmptyState title={empty} />
    ) : (
      <ul className="divide-y divide-slate-100">
        {rows.map(({ e, attendees }) => (
          <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3">
            <div>
              <Link href={`/events/${e.id}`} className="link">{e.title}</Link>
              <div className="text-xs text-slate-500">
                {formatDate(e.startsOn)}
                {formatTime(e.startTime)}
                {e.location ? ` · ${e.location}` : ""}
              </div>
            </div>
            <span className="text-sm whitespace-nowrap text-slate-500 tabular-nums">{attendees} attended</span>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <PageHeader
        title="Events"
        description="Meetings, tournaments, cleanups and socials."
        actions={<Link href="/events/new" className="btn-primary">New event</Link>}
      />
      <div className="space-y-6">
        <Card title="Upcoming" bodyClassName="">{list(upcoming, "Nothing scheduled.")}</Card>
        <Card title="Past" bodyClassName="">{list(past, "No past events yet.")}</Card>
      </div>
    </>
  );
}
