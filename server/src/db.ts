import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// Supabase's Transaction pooler connection string (port 6543). See docs/deployment.md.
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Set it in server/.env (see docs/deployment.md).");
}

const client = postgres(connectionString, {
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
