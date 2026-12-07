"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, members, membershipTypes, payments } from "@/db";
import { assertAdmin, logActivity } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { bool, errorMessage, isUuid, str } from "@/lib/form";
import { formatDate, isValidISODate, todayISO } from "@/lib/dates";
import { formatMoney, parseMoneyToCents } from "@/lib/format";
import { extendExpiration } from "@/lib/membership";

const METHODS = ["cash", "check", "card", "online", "other"] as const;
const KINDS = ["dues", "donation", "event", "other"] as const;

export async function recordPayment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await assertAdmin();

    const memberId = str(fd, "memberId");
    if (memberId && !isUuid(memberId)) return { error: "Invalid member." };

    const amountCents = parseMoneyToCents(str(fd, "amount"));
    if (amountCents == null || amountCents < 0) return { error: "Enter a valid amount, like 30 or 30.00." };

    const paidOn = str(fd, "paidOn") ?? todayISO();
    if (!isValidISODate(paidOn)) return { error: "Enter a valid payment date." };

    const method = (str(fd, "method") ?? "check") as (typeof METHODS)[number];
    if (!METHODS.includes(method)) return { error: "Invalid payment method." };
    const kind = (str(fd, "kind") ?? "dues") as (typeof KINDS)[number];
    if (!KINDS.includes(kind)) return { error: "Invalid payment type." };

    let renewalNote = "";
    let memberName = "";

    if (memberId) {
      const [member] = await db
        .select()
        .from(members)
        .where(and(eq(members.id, memberId), eq(members.orgId, ctx.orgId)))
        .limit(1);
      if (!member) return { error: "Member not found." };
      memberName = `${member.firstName} ${member.lastName}`;

      if (kind === "dues" && bool(fd, "extend")) {
        const typeId = str(fd, "membershipTypeId") ?? member.membershipTypeId;
        if (!typeId || !isUuid(typeId)) {
          return { error: "Pick a membership type so the renewal period is known." };
        }
        const [type] = await db
          .select()
          .from(membershipTypes)
          .where(and(eq(membershipTypes.id, typeId), eq(membershipTypes.orgId, ctx.orgId)))
          .limit(1);
        if (!type) return { error: "Membership type not found." };

        const newExpires = extendExpiration(member.expiresOn, type.durationMonths, paidOn);
        await db
          .update(members)
          .set({
            membershipTypeId: type.id,
            expiresOn: newExpires,
            status: member.status === "inactive" ? "inactive" : "active",
            updatedAt: new Date(),
          })
          .where(eq(members.id, member.id));
        renewalNote = newExpires
          ? ` Membership now paid through ${formatDate(newExpires)}.`
          : " Membership set to never expire.";
      }
    }

    await db.insert(payments).values({
      orgId: ctx.orgId,
      memberId,
      kind,
      amountCents,
      paidOn,
      method,
      reference: str(fd, "reference"),
      note: str(fd, "note"),
      recordedBy: ctx.userId,
    });

    const money = formatMoney(amountCents, ctx.org.currency);
    await logActivity(
      ctx,
      "payment.create",
      `Recorded ${money} ${kind} payment${memberName ? ` from ${memberName}` : ""}`,
    );

    revalidatePath("/payments");
    revalidatePath("/dashboard");
    if (memberId) revalidatePath(`/members/${memberId}`);
    return { success: `Recorded ${money}.${renewalNote}` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function deletePayment(fd: FormData): Promise<void> {
  const ctx = await assertAdmin();
  const id = str(fd, "id");
  if (!isUuid(id)) throw new Error("Invalid payment.");
  const [row] = await db
    .delete(payments)
    .where(and(eq(payments.id, id), eq(payments.orgId, ctx.orgId)))
    .returning();
  if (row) {
    await logActivity(
      ctx,
      "payment.delete",
      `Deleted ${formatMoney(row.amountCents, ctx.org.currency)} payment dated ${formatDate(row.paidOn)}`,
    );
    if (row.memberId) revalidatePath(`/members/${row.memberId}`);
  }
  revalidatePath("/payments");
}
