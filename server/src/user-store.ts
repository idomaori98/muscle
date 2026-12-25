import type { AuthUser } from "@training/shared";
import { eq } from "drizzle-orm";
import { db } from "./db.js";
import { users } from "./schema.js";

// Returns null when the email already has an account. The unique constraint decides, not a
// SELECT before the INSERT, so two sign-ups at the same moment cannot both succeed.
export async function createUser(email: string, passwordHash: string): Promise<AuthUser | null> {
  const [row] = await db
    .insert(users)
    .values({ email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  return row ? { id: row.id, email } : null;
}

// For login only: the one place that reads the password hash.
export async function findCredentials(email: string) {
  const [row] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email));
  return row ?? null;
}

export async function findUser(id: string): Promise<AuthUser | null> {
  const [row] = await db.select({ email: users.email }).from(users).where(eq(users.id, id));
  return row?.email ? { id, email: row.email } : null;
}

// For the owner's local script. Returns false when the user does not exist.
export async function setCredentials(id: string, email: string, passwordHash: string): Promise<boolean> {
  const rows = await db.update(users).set({ email, passwordHash }).where(eq(users.id, id)).returning({ id: users.id });
  return rows.length > 0;
}
