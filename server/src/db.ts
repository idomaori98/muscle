import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// Supabase's Transaction pooler connection string (port 6543). See docs/deployment.md.
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Set it in server/.env (see docs/deployment.md).");
}

// `prepare: false` is required in the pooler's Transaction mode, which does not
// support prepared statements.
const client = postgres(connectionString, { prepare: false });

export const db = drizzle(client);
