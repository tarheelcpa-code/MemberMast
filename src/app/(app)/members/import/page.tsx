import { requireAdmin } from "@/lib/auth";
import { importMembers } from "@/actions/members";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Import members" };

const columns = [
  ["First Name", "Required (or a single “Name” column)"],
  ["Last Name", ""],
  ["Email", "Rows with an email already on file are skipped"],
  ["Phone", ""],
  ["Address, Address 2, City, State, Zip", ""],
  ["Membership Type", "Must match a type name in Settings"],
  ["Status", "active, pending or inactive (default active)"],
  ["Joined", "Dates as 2026-03-15 or 3/15/2026"],
  ["Expires", "Paid-through date"],
  ["Birth Date, Emergency Contact, Emergency Phone, Notes", ""],
];

export default async function ImportPage() {
  const { org } = await requireAdmin();
  const header = [
    "First Name", "Last Name", "Email", "Phone", "Address", "City", "State", "Zip",
    "Membership Type", "Joined", "Expires", ...org.settings.customFields.map((f) => f.label),
  ].join(",");

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Import members"
        description="Upload a CSV exported from Excel, Google Sheets, or another membership system."
        back={{ href: "/members", label: "Members" }}
      />
      <div className="space-y-6">
        <Card title="Upload">
          <ActionForm action={importMembers} resetOnSuccess className="space-y-4">
            <input
              type="file"
              name="file"
              accept=".csv,text/csv"
              required
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-700 hover:file:bg-brand-100"
            />
            <SubmitButton pendingText="Importing…">Import</SubmitButton>
          </ActionForm>
        </Card>

        <Card title="Columns we recognize">
          <p className="mb-3 text-sm text-slate-600">
            The first row must be column headers. Column order doesn&apos;t matter and extra columns are ignored.
            {org.settings.customFields.length > 0 && " Custom fields are matched by their label."}
          </p>
          <table className="data-table">
            <tbody>
              {columns.map(([c, n]) => (
                <tr key={c}>
                  <td className="font-medium">{c}</td>
                  <td className="text-slate-600">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-xs text-slate-500">Example header row:</p>
          <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-xs">{header}</pre>
        </Card>
      </div>
    </div>
  );
}
