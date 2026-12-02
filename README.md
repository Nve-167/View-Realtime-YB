# TPOP Analytics — Private Starter

A working React + Supabase starter for a private music analytics dashboard. No real data is bundled; import data only after review.

## Setup
1. Create a Supabase project. In Authentication settings, disable public sign-ups. Create your own user in Authentication > Users.
2. Run `supabase/schema.sql` in Supabase SQL Editor. Run the commented bootstrap SQL at the end after replacing `REPLACE-WITH-OWNER-UUID` with your actual auth user UUID.
3. Copy `.env.example` to `.env`; fill in the Supabase project URL and **publishable/anon** key. Never use a service-role key in the frontend.
4. Run `npm install`, then `npm run dev`. Open the local Vite URL.
5. Sign in using the account created in step 1. Add a video from Music Library.

## Included
- Private email/password login, sign out
- Dashboard with totals and top videos
- Music Library add-video form and table
- Rankings by latest recorded views
- View Goals placeholder and table in database
- Workspace membership design (owner/admin/viewer) with RLS; single workspace bootstrapping
- Responsive layout

## Not included yet
- Import from the 11 Google Sheets tabs
- Goal management UI, award calculator, hourly/daily charts, notifications, YouTube API updates
- User invitations, audit log, advanced editing

## Security notes
RLS is enabled for all tables. Workspace and membership provisioning should occur through trusted admin actions only. `add_music_video` chooses the first editable workspace of the authenticated user; extend this for workspace selection in a multi-workspace future. The app uses the latest snapshot, not live YouTube statistics. Keep sign-ups disabled until invitation workflows are implemented.
