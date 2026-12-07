# Deploying ClubRoster: Neon + Clerk + Hostinger

Plan on about 30–45 minutes the first time. You will create three accounts, copy five values between
them, and deploy.

---

## 1. Neon (database)

1. Sign up at **neon.tech** and create a project, e.g. `clubroster`. Pick the region closest to your
   Hostinger server (for example, US East).
2. On the project dashboard, click **Connect** and copy the connection string. It looks like
   `postgresql://neondb_owner:...@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require`.
   This is your **`DATABASE_URL`**.
3. Create the tables. Use either method:
   - **No tools needed:** open **SQL Editor** in Neon, paste the whole contents of
     `drizzle/0000_init.sql`, and click **Run**.
   - **From a computer with Node.js:** put `DATABASE_URL` in `.env.local` and run `npm run db:migrate`.

> If you change `src/db/schema.ts` later, run `npm run db:generate` to create the next migration file,
> then apply it the same way.

## 2. Clerk (sign-in)

1. Sign up at **clerk.com** and create an application. Turn on **Email** sign-in (Google sign-in is
   optional).
2. Turn on **Organizations** in the Clerk dashboard (under *Organizations* / *Organization settings*).
   - Keep the default roles **Admin** (`org:admin`) and **Member** (`org:member`). The app depends on
     these two role keys.
   - Recommended: allow members to be invited by email.
3. Go to **API keys** and copy:
   - **`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`** (`pk_...`)
   - **`CLERK_SECRET_KEY`** (`sk_...`)
4. Before you go live, create a **Production** instance in Clerk. Use its `pk_live_` and `sk_live_`
   keys, and add the DNS records Clerk lists for your domain. Development keys work for testing but
   show a "development mode" badge.

## 3. Hostinger (hosting)

You need a Hostinger plan that includes **Node.js Web Apps** (Business web hosting or Cloud plans at
the time of writing). Basic shared PHP hosting cannot run this app.

> I could not open Hostinger's help pages while writing this guide. The menu names below are the
> usual ones, but check them against Hostinger's article "How to deploy a Node.js website".

### Option A: deploy from GitHub (recommended, because each push redeploys)

1. Push this folder to a **GitHub** repository. It can be private.
2. In **hPanel**, go to **Websites → Add website → Node.js Web App** (or **Deploy Node.js app**), and
   choose **Import Git repository**. Connect GitHub and pick the repo.
3. Build settings. Hostinger normally detects Next.js automatically:
   - Framework: **Next.js**
   - Node version: **22.x** (20.9 or newer is required)
   - Install: `npm install` · Build: `npm run build` · Start: `npm start`
   - Output directory: `.next` (if asked)
4. **Environment variables.** Add all five before the first build. The `NEXT_PUBLIC_` values are
   built into the app, so you must rebuild after changing them.

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | from Neon |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | from Clerk |
   | `CLERK_SECRET_KEY` | from Clerk |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `/sign-in` |
   | `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-up` |
   | `NEXT_PUBLIC_APP_NAME` | e.g. `ClubRoster` (your product name) |

5. Click **Deploy**. When the build finishes, open the temporary URL Hostinger gives you.

### Option B: upload a ZIP

Zip the project **without** `node_modules`, `.next`, or `.env*` files and upload it in the same
Node.js Web App wizard (**Upload files**). The build settings and environment variables are the same
as in Option A.

### Custom domain

Connect your domain to the Node.js app in hPanel (the app's **Domains** settings) and let Hostinger
issue SSL. Then add that domain in Clerk (**Domains**, and in the production instance's allowed
origins).

The app talks to Neon over HTTPS (port 443), so Hostinger needs no special firewall settings.

---

## 4. First-time setup for the fishing club

1. Visit your site and click **Get started**. Create your Clerk account, then **create an
   organization** (e.g. "Lakeside Anglers Club"). You are now its Admin.
2. **Settings:** adjust dues for *Individual / Family / Lifetime*, or add types such as *Junior* or
   *Senior*. Add custom fields such as *Boat name*, *Fishing license #*, and *Volunteer*.
3. **Members → Import:** export your current spreadsheet as CSV. Headers such as `First Name, Last Name,
   Email, Phone, Address, City, State, Zip, Membership Type, Joined, Expires` are recognized
   automatically. Custom fields match by their label.
4. **Settings → Logins & access:** invite the other officers as **Admin**. Invite members who want
   portal access as **Member**, using the same email that is on their member record.
5. During the season, use **Record payment** for each check or cash payment and leave *Renew* ticked.
   The dashboard then shows who needs to renew.

## Selling to other organizations

Every new customer signs up and creates their own organization. No extra deployment is needed. To
charge them, see the roadmap ideas in README.md.
