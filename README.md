# MemberMast — membership management for clubs & nonprofits

A multi-organization (multi-tenant) web app for running a membership club: roster, dues and renewals,
events and attendance, and a self-service member portal. You can sell it to many organizations.
Each organization's data is kept fully separate.

**Stack:** Next.js 16 (Node.js) · Clerk (sign-in + organizations) · Neon (Postgres) · Drizzle ORM · Tailwind CSS.
It runs on any Node.js host, including **Hostinger Node.js Web Apps**. See [DEPLOY.md](DEPLOY.md).

## Features

| Area | What it does |
|---|---|
| **Dashboard** | Members in good standing, expiring soon, expired, dues collected this year, renewals needed, upcoming events, recent activity |
| **Members** | Directory with search and filters (good standing / needs renewal / expired / pending / inactive / type), contact details, emergency contact, admin notes, **custom fields** (e.g. boat name, fishing license #) |
| **Dues & renewals** | Record cash/check/card/online payments. With *Renew* ticked, a dues payment extends the paid-through date by the membership type's length (renewing early adds to the current date, renewing late starts from the payment date). Lifetime types never expire. |
| **Membership types** | Dues amount and length per type (Individual, Family, Junior, Lifetime…). A type that members still use is retired, not deleted. |
| **Payments** | Year-by-year ledger with totals by type (dues / donations / event fees / other). CSV export for your treasurer's books. |
| **Events** | Meetings, tournaments, cleanups. Check off attendance per member. |
| **Member portal** | Members sign in and see their status, paid-through date, payments and upcoming events, and can update their own contact info. They are matched to their record by verified email. |
| **Import / export** | CSV import from Excel or Google Sheets. It recognizes common column names, converts date formats, and skips emails already on file. CSV export of members (respects filters) and payments. |
| **Copy emails** | Copies the email addresses of the members shown, ready to paste into the BCC line. |
| **Activity log** | Who changed what, and when. |
| **Roles** | Clerk organization roles: **Admin** (officers: full access) and **Member** (portal only). |

## How multi-tenancy works

- Each customer is a **Clerk Organization**. The first person to create one becomes its Admin.
- Every database row carries `org_id` = the Clerk organization ID. Every query and action filters on the
  signed-in user's active organization, so one club can never see another's data.
- The first visit to a new organization creates its record and adds three starter membership types.
- Logins are optional per member. The roster works without them. Invite only officers (Admin) and any
  members who want portal access (Member).

## Local development

```bash
npm install
cp .env.example .env.local     # fill in Neon + Clerk keys
npm run db:migrate             # creates the tables in your database
npm run dev                    # http://localhost:3000
```

A `DATABASE_URL` that points at `localhost` uses a plain Postgres connection, so you can develop
without Neon.

Useful scripts: `npm run typecheck`, `npm run lint`, `npm run db:generate` (after editing
`src/db/schema.ts`), `npm run db:studio`.

## Project layout

```
src/
  proxy.ts                 Clerk auth on every non-public route (Next 16 "proxy", formerly middleware)
  db/schema.ts             Tables: organizations, membership_types, members, payments, events, event_attendance, activity_log
  db/index.ts              Neon (HTTPS) or local Postgres client
  lib/auth.ts              requireOrg / requireAdmin / tenant bootstrap / portal email linking / activity log
  lib/membership.ts        Standing rules (active / expiring / expired) and renewal math
  actions/*.ts             Server actions (all admin-checked and org-scoped)
  app/(app)/...            Dashboard, members, payments, events, settings, activity, member portal (/me)
  app/api/export/...       CSV exports
drizzle/0000_init.sql      Database migration (can also be pasted into Neon's SQL Editor)
```

## Ideas for the commercial roadmap

- Online dues payments (Stripe Checkout + webhook that calls the same renewal logic)
- Automatic renewal-reminder emails (Resend / Postmark plus a daily scheduled job)
- Billing organizations for the app itself (Clerk Billing or Stripe subscriptions per organization)
- Households / family linking, member applications from a public join form, waivers
