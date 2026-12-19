import {
  pgTable,
  pgEnum,
  text,
  uuid,
  integer,
  boolean,
  date,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Tenants                                                             */
/* ------------------------------------------------------------------ */

export type CustomFieldType = "text" | "number" | "date" | "checkbox";
export type CustomFieldDef = { key: string; label: string; type: CustomFieldType };

/** Most custom member fields one organization may define. */
export const MAX_CUSTOM_FIELDS = 20;

export type OrgSettings = {
  customFields: CustomFieldDef[];
  /** Days before expiration that a member shows as "expiring soon". */
  renewalWindowDays: number;
};

export const defaultOrgSettings: OrgSettings = {
  customFields: [],
  renewalWindowDays: 30,
};

/**
 * One row per customer organization. The id is the Clerk organization id
 * (org_...), so every signed-in request already knows its tenant.
 */
export const organizations = pgTable("organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  contactEmail: text("contact_email"),
  currency: text("currency").notNull().default("USD"),
  settings: jsonb("settings").$type<OrgSettings>().notNull().default(defaultOrgSettings),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Membership types (plans)                                            */
/* ------------------------------------------------------------------ */

export const membershipTypes = pgTable(
  "membership_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    duesCents: integer("dues_cents").notNull().default(0),
    /** null = never expires (e.g. lifetime / honorary). */
    durationMonths: integer("duration_months"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("membership_types_org_idx").on(t.orgId)],
);

/* ------------------------------------------------------------------ */
/* Members                                                             */
/* ------------------------------------------------------------------ */

export const memberStatus = pgEnum("member_status", ["pending", "active", "inactive"]);

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    address1: text("address1"),
    address2: text("address2"),
    city: text("city"),
    state: text("state"),
    postalCode: text("postal_code"),
    birthDate: date("birth_date", { mode: "string" }),
    membershipTypeId: uuid("membership_type_id").references(() => membershipTypes.id, {
      onDelete: "set null",
    }),
    status: memberStatus("status").notNull().default("active"),
    joinedOn: date("joined_on", { mode: "string" }),
    /** Paid-through date. null = no expiration. */
    expiresOn: date("expires_on", { mode: "string" }),
    emergencyContactName: text("emergency_contact_name"),
    emergencyContactPhone: text("emergency_contact_phone"),
    notes: text("notes"),
    customFields: jsonb("custom_fields").$type<Record<string, string>>().notNull().default({}),
    /** Linked Clerk user, set the first time the member signs in to the portal. */
    clerkUserId: text("clerk_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("members_org_idx").on(t.orgId),
    index("members_org_name_idx").on(t.orgId, t.lastName, t.firstName),
    index("members_org_email_idx").on(t.orgId, t.email),
    uniqueIndex("members_org_clerk_user_idx").on(t.orgId, t.clerkUserId),
  ],
);

/* ------------------------------------------------------------------ */
/* Payments (dues, donations, fees)                                    */
/* ------------------------------------------------------------------ */

export const paymentMethod = pgEnum("payment_method", ["cash", "check", "card", "online", "other"]);
export const paymentKind = pgEnum("payment_kind", ["dues", "donation", "event", "other"]);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    kind: paymentKind("kind").notNull().default("dues"),
    amountCents: integer("amount_cents").notNull(),
    paidOn: date("paid_on", { mode: "string" }).notNull(),
    method: paymentMethod("method").notNull().default("check"),
    reference: text("reference"),
    note: text("note"),
    recordedBy: text("recorded_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("payments_org_paid_idx").on(t.orgId, t.paidOn),
    index("payments_member_idx").on(t.memberId),
  ],
);

/* ------------------------------------------------------------------ */
/* Events & attendance                                                 */
/* ------------------------------------------------------------------ */

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    location: text("location"),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    startTime: text("start_time"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_org_date_idx").on(t.orgId, t.startsOn)],
);

export const eventAttendance = pgTable(
  "event_attendance",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.memberId] })],
);

/* ------------------------------------------------------------------ */
/* Activity log                                                        */
/* ------------------------------------------------------------------ */

export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id"),
    actorName: text("actor_name"),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_org_created_idx").on(t.orgId, t.createdAt)],
);

export type Organization = typeof organizations.$inferSelect;
export type MembershipType = typeof membershipTypes.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type ClubEvent = typeof events.$inferSelect;
