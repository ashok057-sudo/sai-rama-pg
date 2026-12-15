# Start here: database + owner login

Do these steps once. Keep your Supabase email and password safe.

## 1. Make the database

1. Open https://supabase.com in a browser.
2. Click **Start your project** and sign in with email or Google.
3. Click **New project**.
4. Fill in:
   - **Name**: sai-rama-pg
   - **Database Password**: type a strong password and write it down.
   - **Region**: Mumbai (ap-south-1) — closest to Hyderabad.
5. Click **Create new project**. Wait about 2 minutes until the screen stops loading.

## 2. Load the app tables

1. In the left menu click **SQL Editor**.
2. Click **New query**.
3. Open the file `database-schema.sql`. Select all the text and copy it.
4. Paste it in the big white box.
5. Click **Run** (or press Ctrl + Enter).
6. You should see **Success. No rows returned**. That is correct.

If you see a red error, the editor saved nothing. Copy the red text and send it to me. Then
paste the corrected file again from the start.

## 2b. Add the branch level (do this once)

1. Click **New query** again.
2. Open the file `branches-update.sql`. Select all the text and copy it.
3. Paste it and click **Run**.
4. Scroll the messages. You should see **Branches: 1, rooms: 44, beds: 156**.

This puts your rooms into one branch, called **Main Branch (KPHB)**. Nothing is deleted.

It also lets you use any floor number. If you already ran this file before, run it again. It
changes nothing that is already there.

## 2c. Add sub-branches and inmate login (do this once)

1. Click **New query** again.
2. Open the file `subbranches-and-inmate-portal.sql`. Select all the text and copy it.
3. Paste it and click **Run**.
4. You should see **Success. No rows returned**. That is correct.

This lets management add sub-branches and lets inmates sign in with a mobile number and a
6-digit PIN. It also lets you delete rooms and floors even after old rent bills exist.

## 3. Load your rooms and settings

1. Click **New query** again.
2. Paste this line and click **Run**:

   ```sql
   select public.seed_initial_data();
   ```

3. Check your rooms. Paste this and click **Run**:

   ```sql
   select count(*) as rooms from public.rooms;
   ```

   The answer must be **44**.

## 4. Make your owner login

1. In the left menu open **Authentication**, then **Users**.
2. Click **Add user**, then **Create new user**.
3. Type your email and a password you will remember.
4. Tick **Auto Confirm User**. This is important. Without it, login fails.
5. Click **Create user**.
6. The user appears in the list. Click the copy icon next to the long **User UID**.

## 5. Make that user the owner

1. Go back to **SQL Editor** and click **New query**.
2. Paste this, but replace `PASTE-UID-HERE` with the UID you copied. Keep the single quotes:

   ```sql
   update public.profiles
      set role = 'owner', full_name = 'Owner'
    where id = 'PASTE-UID-HERE';
   ```

3. Click **Run**. It should say **Success. 1 row**.

   If it says **0 rows**, the profile was not made. Paste this instead, with your UID in the
   quotes:

   ```sql
   insert into public.profiles (id, full_name, role)
   values ('PASTE-UID-HERE', 'Owner', 'owner');
   ```

   If the insert says `duplicate key ... profiles_pkey`, the profile does exist. Do not run the
   insert. Run the **update** above instead. It must say **Success. 1 row**.

4. Check the result. Run:

   ```sql
   select id, full_name, role from public.profiles;
   ```

   Your row must show **owner**.

## 6. Copy the two keys

1. Open **Project Settings** (the gear icon at the bottom of the left menu).
2. Click **API Keys**.
3. In the **Publishable key** box, click the copy icon next to the key. It starts with
   `sb_publishable_`. This is the key for the app. It is safe in a website.
4. Open **Data API** in the same left menu. Copy the **Project URL**. It looks like
   `https://abcdxyz.supabase.co`.

Do **not** copy the **Secret key**. It starts with `sb_secret_`. Never put it in the app or send
it in chat. It can change all your data.

Send the two safe values to me, or put them in the app's `.env.local` file like this:

```
NEXT_PUBLIC_SUPABASE_URL=https://abcdxyz.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```

The publishable key is safe to put in a website. The database rules stop a stranger from reading
or changing your data.

## 7. Sign in

Open the app and sign in with the email and password from step 4.

First things to do:

1. Open **Rooms → Room setup** and check the rent of each room. Set 604 if it is closed.
2. Open **Settings** and fill in the hostel phone number and the advance amount.
3. Add your manager and accountant as users, the same way as step 4, then set their role to
   `manager` or `accountant` in SQL Editor.

## If something goes wrong

| What you see | What to do |
|---|---|
| `relation already exists` | You ran the file twice. Ignore it, or make a new project. |
| Login says wrong password | Check the email is confirmed (step 4, Auto Confirm User). |
| App says database not connected | The two keys are missing or wrong in `.env.local`. |
| Login works but pages are empty | Your profile role is `staff`. Do step 5 again. |
| `duplicate key ... profiles_pkey` | The profile exists. Run the **update** in step 5, not the insert. |
| App says **No branch found** | Run `branches-update.sql` (step 2b). |
| App shows rooms from another branch | Check the branch name at the top of the menu. |
| Red error in SQL Editor | Send me the full red text. |
