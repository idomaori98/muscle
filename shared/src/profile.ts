// The user's profile. Nothing in the app depends on it: it is for the agent (phase B), and
// every field may stay empty.

// Years of strength training. A range is easier to answer honestly than "beginner" or
// "advanced", and does not go out of date as fast as an exact number.
export const EXPERIENCE_LEVELS = [
  "under_1_year",
  "1_to_3_years",
  "3_to_5_years",
  "over_5_years",
] as const;

export type Experience = (typeof EXPERIENCE_LEVELS)[number];
