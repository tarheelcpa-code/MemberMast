"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, members } from "@/db";
import { findOwnMemberRecord, logActivity, requireOrg } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { errorMessage, str } from "@/lib/form";
import { formatPhone } from "@/lib/phone";

/** Members can keep their own contact details up to date. */
export async function updateOwnContact(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ctx = await requireOrg();
    const me = await findOwnMemberRecord(ctx);
    if (!me) return { error: "We couldn't find your member record." };
    await db
      .update(members)
      .set({
        phone: formatPhone(str(fd, "phone")),
        address1: str(fd, "address1"),
        address2: str(fd, "address2"),
        city: str(fd, "city"),
        state: str(fd, "state"),
        postalCode: str(fd, "postalCode"),
        emergencyContactName: str(fd, "emergencyContactName"),
        emergencyContactPhone: formatPhone(str(fd, "emergencyContactPhone")),
        updatedAt: new Date(),
      })
      .where(eq(members.id, me.id));
    await logActivity(ctx, "portal.update", `${me.firstName} ${me.lastName} updated their contact details`);
    revalidatePath("/me");
    return { success: "Your details were saved." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
