import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { SUPABASE_ROOTS } from "./supabase-ca.js";

// Supabase's Transaction pooler connection string (port 6543). See docs/deployment.md.
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Set it in server/.env (see docs/deployment.md).");
}

// Only a temporary database for tests runs on this machine, and it has no encryption.
const isLocal = ["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname);

const client = postgres(connectionString, {
  // Encrypted, and only with a server that proves with its certificate that it is Supabase. The driver's default is no encryption.
  ssl: isLocal ? false : { ca: SUPABASE_ROOTS, rejectUnauthorized: true },
  // Required in the pooler's Transaction mode, which does not support prepared statements.
  prepare: false,
  // One query at a time on each connection. By default the driver sends the next ones without waiting for the answer,
  // and the pooler then stops answering: with 20 queries at once, 9 waited forever.
  max_pipeline: 1,
  // Closes a connection after 5 seconds without a query.
  idle_timeout: 5,
});

// Vercel suspends the server between requests, and a connection that is left open can die meanwhile without the driver
// knowing, so the next query on it gets no answer. This keeps the server awake until the idle connections are closed. Outside Vercel it does nothing.
attachDatabasePool(client);

export const db = drizzle(client);
