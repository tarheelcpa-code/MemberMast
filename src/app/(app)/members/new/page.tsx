import { asc, eq } from "drizzle-orm";
import { db, membershipTypes } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { createMember } from "@/actions/members";
import { MemberForm } from "@/components/member-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Add member" };

export default async function NewMemberPage() {
  const { orgId, org } = await requireAdmin();
  const types = await db
    .select()
    .from(membershipTypes)
    .where(eq(membershipTypes.orgId, orgId))
    .orderBy(asc(membershipTypes.sortOrder));

  return (
    <div className="max-w-3xl">
      <PageHeader title="Add member" back={{ href: "/members", label: "Members" }} />
      <MemberForm action={createMember} types={types} settings={org.settings} cancelHref="/members" submitLabel="Add member" />
    </div>
  );
}
