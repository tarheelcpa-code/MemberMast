"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { db, events, eventAttendance, members } from "@/db";
import { assertAdmin, logActivity } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { errorMessage, isUuid, str } from "@/lib/form";
import { isValidISODate } from "@/lib/dates";

function readEventForm(fd: FormData) {
  const title = str(fd, "title");
  if (!title) throw new Error("Give the event a title.");
  const startsOn = str(fd, "startsOn");
  if (!startsOn || !isValidISODate(startsOn)) throw new Error("Enter a valid date.");
  const startTime = str(fd, "startTime");
  if (startTime && !/^\d{2}:\d{2}$/.test(startTime)) throw new Error("Enter a valid time.");
  return { title, startsOn, startTime, location: str(fd, "location"), description: str(fd, "description") };
}

export async function createEvent(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const ctx = await assertAdmin();
    const data = readEventForm(fd);
    const [row] = await db.insert(events).values({ ...data, orgId: ctx.orgId }).returning({ id: events.id });
    id = row.id;
    await logActivity(ctx, "event.create", `Created event "${data.title}"`);
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/events");
  redirect(`/events/${id}`);
}

export async function updateEvent(eventId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const data = readEventForm(fd);
    const rows = await db
      .update(events)
      .set(data)
      .where(and(eq(events.id, eventId), eq(events.orgId, ctx.orgId)))
      .returning({ id: events.id });
    if (!rows[0]) return { error: "Event not found." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/events");
  revalidatePath(`/events/${eventId}`);
  return { success: "Event saved." };
}

export async function deleteEvent(fd: FormData): Promise<void> {
  const ctx = await assertAdmin();
  const id = str(fd, "id");
  if (!isUuid(id)) throw new Error("Invalid event.");
  const [row] = await db
    .delete(events)
    .where(and(eq(events.id, id), eq(events.orgId, ctx.orgId)))
    .returning({ title: events.title });
  if (row) await logActivity(ctx, "event.delete", `Deleted event "${row.title}"`);
  revalidatePath("/events");
  redirect("/events");
}

/** Replaces the attendance list for an event with the checked members. */
export async function saveAttendance(eventId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const [event] = await db
      .select({ id: events.id, title: events.title })
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.orgId, ctx.orgId)))
      .limit(1);
    if (!event) return { error: "Event not found." };

    const requested = fd.getAll("memberIds").filter((v): v is string => typeof v === "string" && isUuid(v));
    // Only accept members that belong to this organization.
    const valid = requested.length
      ? await db
          .select({ id: members.id })
          .from(members)
          .where(and(eq(members.orgId, ctx.orgId), inArray(members.id, requested)))
      : [];

    const ids = valid.map((m) => m.id);
    // Remove anyone unchecked, then add everyone checked (idempotent, safe to retry).
    await db
      .delete(eventAttendance)
      .where(
        ids.length
          ? and(eq(eventAttendance.eventId, event.id), notInArray(eventAttendance.memberId, ids))
          : eq(eventAttendance.eventId, event.id),
      );
    if (ids.length) {
      await db
        .insert(eventAttendance)
        .values(ids.map((memberId) => ({ eventId: event.id, memberId })))
        .onConflictDoNothing();
    }
    await logActivity(ctx, "event.attendance", `Recorded ${valid.length} attendee${valid.length === 1 ? "" : "s"} for "${event.title}"`);
    revalidatePath(`/events/${eventId}`);
    revalidatePath("/events");
    return { success: `Saved attendance: ${valid.length} member${valid.length === 1 ? "" : "s"}.` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
