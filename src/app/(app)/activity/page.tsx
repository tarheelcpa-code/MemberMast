import { desc, eq } from "drizzle-orm";
import { db, activityLog } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const { orgId } = await requireAdmin();
  const rows = await db
    .select()
    .from(activityLog)
    .where(eq(activityLog.orgId, orgId))
    .orderBy(desc(activityLog.createdAt))
    .limit(300);

  return (
    <>
      <PageHeader title="Activity" description="A record of changes made by admins and members (most recent 300)." />
      <Card bodyClassName="overflow-x-auto">
        {rows.length === 0 ? (
          <EmptyState title="No activity yet." />
        ) : (
          <table className="data-table">
            <thead>
              <tr><th>When</th><th>Who</th><th>What</th></tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap text-slate-600 tabular-nums">
                    {a.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td className="whitespace-nowrap">{a.actorName ?? "—"}</td>
                  <td>{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
