import { OrganizationList } from "@clerk/nextjs";

export const metadata = { title: "Choose organization" };

export default function SelectOrgPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold text-slate-900">Choose your organization</h1>
        <p className="mt-2 text-sm text-slate-600">
          Club officers: create your organization to get started. Members: accept the invitation your club
          sent to your email, then pick your club below.
        </p>
      </div>
      <OrganizationList
        hidePersonal
        afterSelectOrganizationUrl="/dashboard"
        afterCreateOrganizationUrl="/dashboard"
      />
    </main>
  );
}
