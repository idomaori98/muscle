import { EQUIPMENT, MUSCLES, type Exercise } from "@training/shared";
import { and, asc, eq, ilike } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { exercises } from "../schema.js";

// What a client may send in the query string: GET /exercises?muscle=chest&q=press
// Everything is optional. zod rejects unknown muscle or equipment values.
const listQuery = z.object({
  muscle: z.enum(MUSCLES).optional(),
  equipment: z.enum(EQUIPMENT).optional(),
  q: z.string().trim().min(1).max(50).optional(),
});

// ILIKE treats % and _ as wildcards, so a user's search text must escape them.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

export const exercisesRouter = Router();

// The whole library is about 60 rows, so there is no pagination yet.
exercisesRouter.get("/", async (req, res) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query", issues: parsed.error.issues });
    return;
  }
  const { muscle, equipment, q } = parsed.data;

  try {
    // Selecting named columns (not the whole row) keeps the response equal to the
    // shared `Exercise` type: no internal columns such as created_at leak out.
    const rows: Exercise[] = await db
      .select({
        id: exercises.id,
        slug: exercises.slug,
        name: exercises.name,
        primaryMuscle: exercises.primaryMuscle,
        secondaryMuscles: exercises.secondaryMuscles,
        equipment: exercises.equipment,
        images: exercises.images,
      })
      .from(exercises)
      .where(
        and(
          // `muscle` filters by the primary muscle only.
          muscle ? eq(exercises.primaryMuscle, muscle) : undefined,
          equipment ? eq(exercises.equipment, equipment) : undefined,
          q ? ilike(exercises.name, `%${escapeLike(q)}%`) : undefined,
        ),
      )
      .orderBy(asc(exercises.name));
    res.json({ exercises: rows });
  } catch (error) {
    console.error("Listing exercises failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});
