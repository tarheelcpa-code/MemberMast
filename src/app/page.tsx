import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";

const appName = process.env.NEXT_PUBLIC_APP_NAME || "ClubRoster";

const features = [
  ["Member directory", "Contact details, membership type, join and paid-through dates, notes and your own custom fields."],
  ["Dues & renewals", "Record cash, check or online payments. Renewals automatically extend each member's paid-through date."],
  ["Events & attendance", "Track meetings, tournaments, and work days, and who showed up."],
  ["Member portal", "Members sign in to see their status and payment history and keep their contact info current."],
  ["Import & export", "Bring your spreadsheet in with CSV, and export members or payments any time."],
  ["Multi-organization", "Each organization's data is fully separate. Admins and members get different access."],
];

export default async function Home() {
  const { userId } = await auth();
  if (userId) redirect("/dashboard");

  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2 text-lg font-semibold text-brand-900">
          <Logo /> {appName}
        </div>
        <div className="flex gap-2">
          <Link href="/sign-in" className="btn-secondary">Sign in</Link>
          <Link href="/sign-up" className="btn-primary">Get started</Link>
        </div>
      </header>

      <section className="mx-auto w-full max-w-6xl px-6 pt-16 pb-20">
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
          Membership management for clubs that would rather be out doing the thing.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-slate-600">
          Keep your roster, dues, renewals and events in one place — built for volunteer-run clubs and
          nonprofits from 20 members to 2,000.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/sign-up" className="btn-primary px-5 py-2.5 text-base">Create your organization</Link>
          <Link href="/sign-in" className="btn-secondary px-5 py-2.5 text-base">I&apos;m a member</Link>
        </div>
      </section>

      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid w-full max-w-6xl gap-x-10 gap-y-8 px-6 py-16 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([title, body]) => (
            <div key={title}>
              <h3 className="font-semibold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} {appName}
      </footer>
    </main>
  );
}
