"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { db, organizations, membershipTypes, members } from "@/db";
import { assertAdmin, logActivity } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { bool, errorMessage, isEmail, isUuid, str } from "@/lib/form";
import { parseMoneyToCents } from "@/lib/format";
import { MAX_CUSTOM_FIELDS, type CustomFieldType } from "@/db/schema";

export async function updateOrganization(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const name = str(fd, "name");
    if (!name) return { error: "Organization name is required." };
    const contactEmail = str(fd, "contactEmail");
    if (contactEmail && !isEmail(contactEmail)) return { error: "Contact email doesn't look right." };
    const windowDays = Number(str(fd, "renewalWindowDays") ?? 30);
    if (!Number.isInteger(windowDays) || windowDays < 0 || windowDays > 365) {
      return { error: "Renewal reminder window must be between 0 and 365 days." };
    }
    await db
      .update(organizations)
      .set({ name, contactEmail, settings: { ...ctx.org.settings, renewalWindowDays: windowDays } })
      .where(eq(organizations.id, ctx.orgId));
    await logActivity(ctx, "settings.update", "Updated organization settings");
    revalidatePath("/", "layout");
    return { success: "Settings saved." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

function readTypeForm(fd: FormData) {
  const name = str(fd, "name");
  if (!name) throw new Error("Membership type needs a name.");
  const duesCents = parseMoneyToCents(str(fd, "dues") ?? "0");
  if (duesCents == null || duesCents < 0) throw new Error("Enter valid dues, like 30.00.");
  const durationRaw = str(fd, "durationMonths");
  const durationMonths = durationRaw == null || durationRaw === "0" ? null : Number(durationRaw);
  if (durationMonths != null && (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 120)) {
    throw new Error("Length must be a whole number of months (1–120), or blank for never expires.");
  }
  return { name, duesCents, durationMonths, description: str(fd, "description") };
}

export async function createMembershipType(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const data = readTypeForm(fd);
    const [{ max }] = await db
      .select({ max: sql<number>`coalesce(max(${membershipTypes.sortOrder}), 0)` })
      .from(membershipTypes)
      .where(eq(membershipTypes.orgId, ctx.orgId));
    await db.insert(membershipTypes).values({ ...data, orgId: ctx.orgId, sortOrder: Number(max) + 1 });
    await logActivity(ctx, "type.create", `Added membership type "${data.name}"`);
    revalidatePath("/settings");
    return { success: `Added "${data.name}".` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function updateMembershipType(typeId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const data = readTypeForm(fd);
    const rows = await db
      .update(membershipTypes)
      .set({ ...data, active: bool(fd, "active") })
      .where(and(eq(membershipTypes.id, typeId), eq(membershipTypes.orgId, ctx.orgId)))
      .returning({ id: membershipTypes.id });
    if (!rows[0]) return { error: "Membership type not found." };
    revalidatePath("/settings");
    return { success: "Saved." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function deleteMembershipType(fd: FormData): Promise<void> {
  const ctx = await assertAdmin();
  const id = str(fd, "id");
  if (!isUuid(id)) throw new Error("Invalid membership type.");
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(members)
    .where(and(eq(members.orgId, ctx.orgId), eq(members.membershipTypeId, id)));
  if (count > 0) {
    // In use: retire it instead so existing members keep their type.
    await db
      .update(membershipTypes)
      .set({ active: false })
      .where(and(eq(membershipTypes.id, id), eq(membershipTypes.orgId, ctx.orgId)));
  } else {
    await db.delete(membershipTypes).where(and(eq(membershipTypes.id, id), eq(membershipTypes.orgId, ctx.orgId)));
  }
  revalidatePath("/settings");
}

const FIELD_TYPES: CustomFieldType[] = ["text", "number", "date", "checkbox"];

export async function addCustomField(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const label = str(fd, "label");
    if (!label) return { error: "Give the field a label." };
    const type = (str(fd, "type") ?? "text") as CustomFieldType;
    if (!FIELD_TYPES.includes(type)) return { error: "Invalid field type." };

    const fields = ctx.org.settings.customFields;
    if (fields.length >= MAX_CUSTOM_FIELDS) {
      return { error: `You can have up to ${MAX_CUSTOM_FIELDS} custom fields. Remove one to add another.` };
    }
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "field";
    let key = base;
    for (let i = 2; fields.some((f) => f.key === key); i++) key = `${base}_${i}`;

    await db
      .update(organizations)
      .set({ settings: { ...ctx.org.settings, customFields: [...fields, { key, label, type }] } })
      .where(eq(organizations.id, ctx.orgId));
    revalidatePath("/settings");
    return { success: `Added field "${label}".` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function removeCustomField(fd: FormData): Promise<void> {
  const ctx = await assertAdmin();
  const key = str(fd, "key");
  await db
    .update(organizations)
    .set({
      settings: { ...ctx.org.settings, customFields: ctx.org.settings.customFields.filter((f) => f.key !== key) },
    })
    .where(eq(organizations.id, ctx.orgId));
  revalidatePath("/settings");
}
