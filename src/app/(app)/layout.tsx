import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";
import { requireOrg } from "@/lib/auth";
import { AppNav } from "@/components/app-nav";
import { Logo } from "@/components/logo";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { isAdmin, org } = await requireOrg();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="no-print border-b border-slate-200 bg-white md:sticky md:top-0 md:flex md:h-screen md:w-60 md:flex-col md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 px-4 py-4">
          <div className="flex min-w-0 items-center gap-2">
            <Logo className="h-7 w-7 shrink-0" />
            <span className="truncate text-sm font-semibold text-slate-900">{org.name}</span>
          </div>
          <div className="md:hidden">
            <UserButton />
          </div>
        </div>
        <div className="px-3 pb-3 md:flex-1">
          <AppNav isAdmin={isAdmin} />
        </div>
        <div className="hidden space-y-3 border-t border-slate-200 p-3 md:block">
          <OrganizationSwitcher
            hidePersonal
            afterSelectOrganizationUrl="/dashboard"
            afterCreateOrganizationUrl="/dashboard"
            appearance={{ elements: { rootBox: "w-full", organizationSwitcherTrigger: "w-full justify-between" } }}
          />
          <div className="flex items-center gap-2 px-1">
            <UserButton showName />
          </div>
        </div>
      </aside>
      <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
