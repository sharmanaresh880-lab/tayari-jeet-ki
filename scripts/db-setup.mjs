// Runs supabase/setup.sql against the database in DATABASE_URL (from .env), in one transaction.
// Usage: npm run db:setup
import { readFileSync } from "node:fs";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is empty. Add the Supabase Session pooler connection string to .env first.");
  process.exit(1);
}

const sql = postgres(url, { ssl: "require", max: 1, onnotice: () => {} });
try {
  const [{ exists }] = await sql`select to_regclass('public.profiles') is not null as exists`;
  if (exists) {
    console.log("Database is already set up (public.profiles exists). Nothing to do.");
  } else {
    const script = readFileSync(new URL("../supabase/setup.sql", import.meta.url), "utf8");
    await sql.begin((tx) => tx.unsafe(script));
    console.log("Database setup complete.");
  }
  const tables = await sql`
    select c.relname as table, c.relrowsecurity as rls
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' order by 1`;
  for (const t of tables) console.log(`  ${t.table.padEnd(22)} row-level security: ${t.rls ? "ON" : "OFF"}`);
} catch (error) {
  console.error("Setup failed, nothing was changed:", error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
