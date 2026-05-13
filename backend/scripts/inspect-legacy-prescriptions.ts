/**
 * One-shot diagnostic for the legacy `public.prescriptions` table.
 */
import { loadEnvironment } from "../shared/config/envLoader.ts";
await loadEnvironment();

const conn = Deno.env.get("TEST_DATABASE_URL") ?? Deno.env.get("DATABASE_URL") ?? "";
if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL");
  Deno.exit(1);
}

async function psql(sql: string): Promise<string> {
  const cmd = new Deno.Command("psql", {
    args: ["--dbname=" + conn, "-At", "-c", sql],
    stdout: "piped",
    stderr: "piped",
  });
  const out = await cmd.output();
  if (out.code !== 0) {
    console.error(new TextDecoder().decode(out.stderr));
    Deno.exit(out.code ?? 1);
  }
  return new TextDecoder().decode(out.stdout).trim();
}

const rowCount = await psql("SELECT count(*) FROM public.prescriptions");
console.log(`\nRow count: ${rowCount}`);

const columns = await psql(
  `SELECT column_name || ' (' || data_type || ')' FROM information_schema.columns
    WHERE table_schema='public' AND table_name='prescriptions' ORDER BY ordinal_position`,
);
console.log("\nColumns:\n" + columns);

const fkInbound = await psql(
  `SELECT conrelid::regclass::text || '.' || a.attname || ' -> prescriptions.' || af.attname
     FROM pg_constraint c
     JOIN pg_attribute a  ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
     JOIN pg_attribute af ON af.attrelid = c.confrelid AND af.attnum = ANY(c.confkey)
    WHERE c.contype = 'f' AND c.confrelid = 'public.prescriptions'::regclass`,
);
console.log("\nInbound FKs to public.prescriptions:\n" + (fkInbound || "(none)"));
