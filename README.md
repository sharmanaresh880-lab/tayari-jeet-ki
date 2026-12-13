# Tayari Jeet Ki

A robotics study and practice portal for students. It covers industrial robots, cobots and AMRs.

- **Bookshelf:** read the original PDFs and slide decks in a page-by-page reader.
- **Question bank and mock tests:** made from the study material itself, with no AI credits needed. The exam screen follows the NTA (NEET/JEE) style.
- **Dashboard:** shows each student's progress, notes and quiz history.
- **Roles:** students sign up with email confirmation. Staff accounts need the admin's approval. There is a single admin.
- **Languages:** the portal works in English and 12 Indian languages.

## Tech

TanStack Start (React 19, Vite) · Tailwind CSS · shadcn/ui · Supabase (auth, Postgres, row-level security)

## Run it locally

1. Install Node.js 20 or newer, then run `npm install`.
2. Copy `.env.example` to `.env` and fill in your Supabase values. Never commit `.env`.
3. Set up the database. Either run `supabase/setup.sql` and then the files in `supabase/migrations/` in the Supabase SQL editor, or run `npm run db:setup`.
4. Run `npm run dev` and open http://localhost:8080.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Make a production build |
| `npm test` | Run the unit tests |
| `npm run e2e` | Run the browser checks against the dev server (needs Playwright) |

## Make yourself admin

Run this once in the Supabase SQL editor:

```sql
update public.profiles set role = 'admin', status = 'active' where email = 'you@example.com';
```
