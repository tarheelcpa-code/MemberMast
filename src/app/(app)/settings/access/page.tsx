import { OrganizationProfile } from "@clerk/nextjs";
import { requireAdmin } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Logins & access" };

export default async function AccessPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader
        title="Logins & access"
        back={{ href: "/settings", label: "Settings" }}
        description="Invite people to sign in. Your roster doesn't require logins — only invite those who need one."
      />
      <Card className="mb-6">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li><strong>Admin</strong> — officers and board members. Full access to the roster, payments, events and settings.</li>
          <li><strong>Member</strong> — sees only their own membership in the member portal and can update their contact info.</li>
          <li>Invite members with the same email that&apos;s on their member record so the portal can find them.</li>
        </ul>
      </Card>
      <OrganizationProfile routing="hash" />
    </>
  );
}
