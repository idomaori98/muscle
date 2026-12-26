import type { Profile } from "@training/shared";
import { eq } from "drizzle-orm";
import { db } from "./db.js";
import { users } from "./schema.js";
import { weightFromDb, weightToDb } from "./weights.js";

// Named one by one, because the same row also holds the password hash.
const profileColumns = {
  bodyWeight: users.bodyWeight,
  heightCm: users.heightCm,
  experience: users.experience,
};

// Null when the user does not exist. A user who filled in nothing has a profile of nulls.
export async function getProfile(userId: string): Promise<Profile | null> {
  const [row] = await db.select(profileColumns).from(users).where(eq(users.id, userId));
  if (!row) return null;
  return { ...row, bodyWeight: row.bodyWeight === null ? null : weightFromDb(row.bodyWeight) };
}

// Replaces all three fields. Returns false when the user does not exist.
export async function saveProfile(userId: string, profile: Profile): Promise<boolean> {
  const rows = await db
    .update(users)
    .set({
      bodyWeight: profile.bodyWeight === null ? null : weightToDb(profile.bodyWeight),
      heightCm: profile.heightCm,
      experience: profile.experience,
    })
    .where(eq(users.id, userId))
    .returning({ id: users.id });
  return rows.length > 0;
}
