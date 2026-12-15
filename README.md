# Sai Rama Men's PG Management

A hostel management app for Sai Rama Men's PG, KPHB Colony, Hyderabad.
Next.js front end, Supabase database. Works on phone, tablet and computer.
Installs as an app (PWA).

## What is inside

| Page | What it does |
|---|---|
| Dashboard | Live counts, money, charts, today's admissions and vacations |
| Rooms & Beds | Floor tabs, bed colours, tap a bed to see or admit an inmate |
| Room setup | Add, edit or remove rooms. Each room makes its own beds. |
| Inmates | Search, full admission form, photo and ID upload, rent statement |
| Rent & Payments | Monthly bills created automatically, part payments, receipts |
| Expenses | Daily expenses by category, bill upload, CSV export |
| Income & Profit | Received money only, pending rent shown apart |
| Food & Mess | Daily menu, meal counts, meal skips |
| Complaints | Register, assign, resolve |
| Vacating | Settlement, bed freed, records kept |
| Reports | CSV and Excel exports, PDF by print |
| Settings | Rates, timings, policy, staff roles, branches and sub-branches |
| Inmate login (`/inmate`) | Inmate signs in with mobile number + 6-digit PIN. Sees own rent bills and fee receipts. |

More than one building? Each **branch** has its own rooms, inmates, rent, expenses, mess and
complaints. Switch branch from the menu. Add or delete a branch, or add a **sub-branch** under
a branch, in **Settings → Branches and sub-branches** (owner and manager).

To let an inmate sign in: open the inmate record, click **Create login PIN**, and give the
inmate their mobile number and PIN. They open `/inmate` (link on the login screen) to see
their rent bills and print fee receipts.

## Setup (about 20 minutes)

### 1. Create the database
1. Open https://supabase.com and make a free project. Choose region **Mumbai (ap-south-1)**.
2. Open **SQL Editor**, paste the whole of `../files/database-schema.sql` (or the copy in this
   folder), and run it.
3. Run `../files/branches-update.sql` the same way. This adds the branch level and keeps your
   rooms in one branch, called Main Branch (KPHB).
4. Run `../files/subbranches-and-inmate-portal.sql` the same way. This adds sub-branches and
   the inmate login. It is safe to run again.
5. Run this line:
   ```sql
   select public.seed_initial_data();
   ```
   This also adds your 44 rooms with their real sharing numbers (156 beds). Rent follows the
   sharing: 2 = ₹9,000, 3 = ₹8,000, 4 = ₹7,000, 5 = ₹6,500. Change any room in
   **Rooms → Room setup**.
6. Go to **Authentication → Users → Add user**. Make the owner account with email and password.
7. Copy that user's id, then run:
   ```sql
   update public.profiles set role = 'owner' where id = '<paste-user-id>';
   ```

### 2. Connect the app
1. In Supabase open **Project Settings → API**.
2. Copy the project URL and the `anon` public key.
3. In this folder copy `.env.local.example` to `.env.local` and paste both values.
4. After the first sign-in, open **Rooms → Room setup** and check the room rents and sharing
numbers. Your room list is already loaded, so you only need to correct the details.

### 3. Run it locally
```bash
npm install
npm run dev
```
Open http://localhost:3000 and sign in with the owner account.

### 4. Put it online
1. Push this folder to a GitHub repository.
2. On https://vercel.com choose **Add New → Project**, import the repository.
3. Add the two environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
4. Deploy. Add your own domain in Vercel if you have one.

### 5. Install on phones
Open the live address in Chrome on Android (menu → Install app) or Safari on iPhone
(Share → Add to Home Screen).

## Rules the app follows

- Pending rent is never counted as income. Only money received is income.
- A vacated inmate is never deleted. The record stays for history.
- The database itself blocks the wrong role from changing money or inmate data.
- Every change to inmates, money, rooms and settings is written to `audit_log`.
- Bed status follows the inmate: occupied on admission, free on vacating.

## Daily use

1. Morning: check Dashboard and Pending Rent.
2. When rent comes in: Rent & Payments → Collect → print receipt.
3. Spend money: Expenses → Add expense with the bill photo.
4. Complaints: register and update until completed.
5. Inmate leaves: Vacating → confirm. Bed frees itself.

## Trouble

- **Login says "no staff profile yet"**: the login exists but its role is not set. Ask the owner
  to set it in Settings → Staff accounts.
- **Nothing loads after deploy**: the two environment variables are missing in Vercel. Add them,
  then redeploy.
- **Patiently keep backups**: Supabase → Database → Backups (paid plan) or export CSV every week
  from the Reports page.

## Cost

Supabase Free is enough to start. Supabase Pro (about ₹2,100/month) adds daily backups and more
space. Vercel Free is enough for a small staff. A domain is about ₹800 a year.
