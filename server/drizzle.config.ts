import { defineConfig } from "drizzle-kit";
import { SUPABASE_ROOTS } from "./src/supabase-ca";

// Only `migrate` connects to the database, and `generate` works without the address.
const url = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : undefined;
const isLocal = url && ["localhost", "127.0.0.1"].includes(url.hostname);

// Used by drizzle-kit only (generate and migrate), run from the developer's machine.
export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/schema.ts", "./src/knowledge-schema.ts"],
  out: "./drizzle",
  // In parts, because drizzle-kit ignores `ssl` next to a whole address. Encrypted and checked as in src/db.ts.
  dbCredentials: {
    host: url?.hostname ?? "",
    port: Number(url?.port || 5432),
    user: decodeURIComponent(url?.username ?? ""),
    password: decodeURIComponent(url?.password ?? ""),
    database: url?.pathname.slice(1) || "postgres",
    ssl: isLocal ? false : { ca: SUPABASE_ROOTS.join("\n"), rejectUnauthorized: true },
  },
});
