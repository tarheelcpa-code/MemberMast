import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, members, membershipTypes } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/form";
import { fullName } from "@/lib/format";
import { updateMember } from "@/actions/members";
import { MemberForm } from "@/components/member-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Edit member" };

export default async function EditMemberPage({ params }: PageProps<"/members/[id]/edit">) {
  const { id } = await params;
  const { orgId, org } = await requireAdmin();
  if (!isUuid(id)) notFound();

  const [[member], types] = await Promise.all([
    db.select().from(members).where(and(eq(members.id, id), eq(members.orgId, orgId))).limit(1),
    db.select().from(membershipTypes).where(eq(membershipTypes.orgId, orgId)).orderBy(asc(membershipTypes.sortOrder)),
  ]);
  if (!member) notFound();

  return (
    <div className="max-w-3xl">
      <PageHeader title={`Edit ${fullName(member)}`} back={{ href: `/members/${id}`, label: fullName(member) }} />
      <MemberForm
        action={updateMember.bind(null, id)}
        member={member}
        types={types}
        settings={org.settings}
        cancelHref={`/members/${id}`}
        submitLabel="Save changes"
      />
    </div>
  );
}
