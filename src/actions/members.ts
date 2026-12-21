"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db, members, membershipTypes } from "@/db";
import { assertAdmin, logActivity } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { str, isEmail, errorMessage, isUuid } from "@/lib/form";
import { isValidISODate, parseLooseDate, todayISO } from "@/lib/dates";
import { parseCSV } from "@/lib/csv";
import { formatPhone } from "@/lib/phone";
import type { OrgSettings } from "@/db/schema";

const STATUSES = ["pending", "active", "inactive"] as const;
type Status = (typeof STATUSES)[number];

function readMemberForm(fd: FormData, settings: OrgSettings) {
  const firstName = str(fd, "firstName");
  const lastName = str(fd, "lastName");
  if (!firstName || !lastName) throw new Error("First and last name are required.");

  const email = str(fd, "email")?.toLowerCase() ?? null;
  if (email && !isEmail(email)) throw new Error("That email address doesn't look right.");

  const status = (str(fd, "status") ?? "active") as Status;
  if (!STATUSES.includes(status)) throw new Error("Invalid status.");

  const dates = {
    birthDate: str(fd, "birthDate"),
    joinedOn: str(fd, "joinedOn"),
    expiresOn: str(fd, "expiresOn"),
  };
  for (const [k, v] of Object.entries(dates)) {
    if (v && !isValidISODate(v)) throw new Error(`Invalid date for ${k}.`);
  }

  const membershipTypeId = str(fd, "membershipTypeId");
  if (membershipTypeId && !isUuid(membershipTypeId)) throw new Error("Invalid membership type.");

  const customFields: Record<string, string> = {};
  for (const f of settings.customFields) {
    const raw = fd.get(`cf_${f.key}`);
    if (f.type === "checkbox") {
      customFields[f.key] = raw === "on" ? "yes" : "";
    } else if (typeof raw === "string" && raw.trim()) {
      customFields[f.key] = raw.trim();
    }
  }

  return {
    firstName,
    lastName,
    email,
    phone: formatPhone(str(fd, "phone")),
    address1: str(fd, "address1"),
    address2: str(fd, "address2"),
    city: str(fd, "city"),
    state: str(fd, "state"),
    postalCode: str(fd, "postalCode"),
    membershipTypeId,
    status,
    ...dates,
    emergencyContactName: str(fd, "emergencyContactName"),
    emergencyContactPhone: formatPhone(str(fd, "emergencyContactPhone")),
    notes: str(fd, "notes"),
    customFields,
  };
}

async function assertTypeInOrg(orgId: string, typeId: string | null) {
  if (!typeId) return;
  const t = await db
    .select({ id: membershipTypes.id })
    .from(membershipTypes)
    .where(and(eq(membershipTypes.id, typeId), eq(membershipTypes.orgId, orgId)))
    .limit(1);
  if (!t[0]) throw new Error("Membership type not found.");
}

export async function createMember(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const ctx = await assertAdmin();
    const data = readMemberForm(fd, ctx.org.settings);
    await assertTypeInOrg(ctx.orgId, data.membershipTypeId);
    const [row] = await db
      .insert(members)
      .values({ ...data, orgId: ctx.orgId, joinedOn: data.joinedOn ?? todayISO() })
      .returning({ id: members.id });
    id = row.id;
    await logActivity(ctx, "member.create", `Added member ${data.firstName} ${data.lastName}`);
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/members");
  redirect(`/members/${id}`);
}

export async function updateMember(memberId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const data = readMemberForm(fd, ctx.org.settings);
    await assertTypeInOrg(ctx.orgId, data.membershipTypeId);
    const updated = await db
      .update(members)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(members.id, memberId), eq(members.orgId, ctx.orgId)))
      .returning({ id: members.id });
    if (!updated[0]) return { error: "Member not found." };
    await logActivity(ctx, "member.update", `Updated member ${data.firstName} ${data.lastName}`);
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/members");
  redirect(`/members/${memberId}`);
}

export async function deleteMember(fd: FormData): Promise<void> {
  const ctx = await assertAdmin();
  const id = str(fd, "id");
  if (!isUuid(id)) throw new Error("Invalid member.");
  const [row] = await db
    .delete(members)
    .where(and(eq(members.id, id), eq(members.orgId, ctx.orgId)))
    .returning({ firstName: members.firstName, lastName: members.lastName });
  if (row) await logActivity(ctx, "member.delete", `Deleted member ${row.firstName} ${row.lastName}`);
  revalidatePath("/members");
  redirect("/members");
}

export async function unlinkMemberLogin(fd: FormData): Promise<void> {
  const ctx = await assertAdmin();
  const id = str(fd, "id");
  if (!isUuid(id)) throw new Error("Invalid member.");
  await db
    .update(members)
    .set({ clerkUserId: null })
    .where(and(eq(members.id, id), eq(members.orgId, ctx.orgId)));
  revalidatePath(`/members/${id}`);
}

/* ------------------------------------------------------------------ */
/* CSV import                                                          */
/* ------------------------------------------------------------------ */

const headerAliases: Record<string, string[]> = {
  firstName: ["first name", "first", "firstname", "given name"],
  lastName: ["last name", "last", "lastname", "surname", "family name"],
  name: ["name", "full name"],
  email: ["email", "email address", "e-mail"],
  phone: ["phone", "phone number", "mobile", "cell"],
  address1: ["address", "address 1", "address1", "street", "street address"],
  address2: ["address 2", "address2", "apt", "unit"],
  city: ["city", "town"],
  state: ["state", "province", "region"],
  postalCode: ["zip", "zip code", "zipcode", "postal code", "postcode"],
  birthDate: ["birth date", "birthday", "dob", "date of birth"],
  membershipType: ["membership type", "type", "membership", "plan", "level"],
  status: ["status"],
  joinedOn: ["joined", "join date", "joined on", "member since", "start date"],
  expiresOn: ["expires", "expiration", "expiration date", "expires on", "renewal date", "paid through"],
  emergencyContactName: ["emergency contact", "emergency contact name"],
  emergencyContactPhone: ["emergency phone", "emergency contact phone"],
  notes: ["notes", "note", "comments"],
};

function normalizeHeader(h: string) {
  return h.toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
}

export async function importMembers(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file to import." };
    if (file.size > 2_000_000) return { error: "That file is too large (2 MB max)." };

    const rows = parseCSV(await file.text());
    if (rows.length < 2) return { error: "The file needs a header row and at least one member." };

    const headers = rows[0].map(normalizeHeader);
    const col: Record<string, number> = {};
    for (const [field, aliases] of Object.entries(headerAliases)) {
      const idx = headers.findIndex((h) => aliases.includes(h));
      if (idx >= 0) col[field] = idx;
    }
    // Custom fields can be imported by using their label as the column header.
    const customCols = ctx.org.settings.customFields
      .map((f) => ({ f, idx: headers.indexOf(normalizeHeader(f.label)) }))
      .filter((c) => c.idx >= 0);

    if (col.firstName === undefined && col.name === undefined) {
      return { error: 'Couldn\'t find a "First Name" (or "Name") column in the header row.' };
    }

    const types = await db.select().from(membershipTypes).where(eq(membershipTypes.orgId, ctx.orgId));
    const typeByName = new Map(types.map((t) => [t.name.toLowerCase(), t.id]));

    const existing = await db
      .select({ email: members.email })
      .from(members)
      .where(and(eq(members.orgId, ctx.orgId), sql`${members.email} is not null`));
    const seenEmails = new Set(existing.map((e) => e.email!.toLowerCase()));

    const toInsert: (typeof members.$inferInsert)[] = [];
    const problems: string[] = [];
    let skipped = 0;

    rows.slice(1).forEach((r, i) => {
      const line = i + 2;
      const get = (k: string) => (col[k] !== undefined ? (r[col[k]] ?? "").trim() : "");
      let firstName = get("firstName");
      let lastName = get("lastName");
      if (!firstName && get("name")) {
        const parts = get("name").split(/\s+/);
        lastName = parts.length > 1 ? parts.pop()! : "";
        firstName = parts.join(" ");
      }
      if (!firstName) {
        problems.push(`Row ${line}: missing first name — skipped.`);
        return;
      }
      const email = get("email").toLowerCase() || null;
      if (email && !isEmail(email)) problems.push(`Row ${line}: invalid email "${email}" — imported without it.`);
      const validEmail = email && isEmail(email) ? email : null;
      if (validEmail && seenEmails.has(validEmail)) {
        skipped++;
        return;
      }
      if (validEmail) seenEmails.add(validEmail);

      const typeName = get("membershipType");
      const membershipTypeId = typeName ? (typeByName.get(typeName.toLowerCase()) ?? null) : null;
      if (typeName && !membershipTypeId) problems.push(`Row ${line}: unknown membership type "${typeName}".`);

      const rawStatus = get("status").toLowerCase();
      const status: Status = (STATUSES as readonly string[]).includes(rawStatus) ? (rawStatus as Status) : "active";

      const customFields: Record<string, string> = {};
      for (const { f, idx } of customCols) {
        const v = (r[idx] ?? "").trim();
        if (v) customFields[f.key] = v;
      }

      toInsert.push({
        orgId: ctx.orgId,
        firstName,
        lastName: lastName || "",
        email: validEmail,
        phone: formatPhone(get("phone")),
        address1: get("address1") || null,
        address2: get("address2") || null,
        city: get("city") || null,
        state: get("state") || null,
        postalCode: get("postalCode") || null,
        birthDate: parseLooseDate(get("birthDate")),
        membershipTypeId,
        status,
        joinedOn: parseLooseDate(get("joinedOn")),
        expiresOn: parseLooseDate(get("expiresOn")),
        emergencyContactName: get("emergencyContactName") || null,
        emergencyContactPhone: formatPhone(get("emergencyContactPhone")),
        notes: get("notes") || null,
        customFields,
      });
    });

    if (toInsert.length > 0) {
      for (let i = 0; i < toInsert.length; i += 200) {
        await db.insert(members).values(toInsert.slice(i, i + 200));
      }
      await logActivity(ctx, "member.import", `Imported ${toInsert.length} members from CSV`);
    }
    revalidatePath("/members");

    const parts = [`Imported ${toInsert.length} member${toInsert.length === 1 ? "" : "s"}.`];
    if (skipped) parts.push(`Skipped ${skipped} with an email already on file.`);
    if (problems.length) parts.push(problems.slice(0, 10).join(" ") + (problems.length > 10 ? ` …and ${problems.length - 10} more.` : ""));
    return toInsert.length ? { success: parts.join(" ") } : { error: parts.join(" ") };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
