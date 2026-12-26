// The user's profile. Nothing in the app depends on it: it is for the agent (phase B), and
// every field may stay empty. The same schema validates PUT /profile and the form.
import { z } from "zod";
import { weightSchema } from "./plan.js";

// Years of strength training. A range is easier to answer honestly than "beginner" or
// "advanced", and does not go out of date as fast as an exact number.
export const EXPERIENCE_LEVELS = [
  "under_1_year",
  "1_to_3_years",
  "3_to_5_years",
  "over_5_years",
] as const;

export type Experience = (typeof EXPERIENCE_LEVELS)[number];

// Wide on purpose: these only catch typing mistakes, such as a height of 1.80 (meters).
export const BODY_WEIGHT_KG = { min: 20, max: 400 };
export const HEIGHT_CM = { min: 100, max: 250 };

// Null means the user did not say. Every field must be sent, so a forgotten field is an
// error and never clears a saved value by accident.
export const profileSchema = z.object({
  bodyWeight: weightSchema.min(BODY_WEIGHT_KG.min).max(BODY_WEIGHT_KG.max).nullable(),
  heightCm: z.number().int().min(HEIGHT_CM.min).max(HEIGHT_CM.max).nullable(),
  experience: z.enum(EXPERIENCE_LEVELS).nullable(),
});

export type Profile = z.infer<typeof profileSchema>;
