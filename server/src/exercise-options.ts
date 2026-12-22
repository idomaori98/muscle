// The allowed muscles and equipment for exercises. The database stores them as plain
// text; these lists are the single source of truth for which values are valid.
// They will move to `shared/` when the client and zod need them too.

export const MUSCLES = [
  "chest",
  "lats",
  "upper_back",
  "lower_back",
  "shoulders",
  "biceps",
  "triceps",
  "forearms",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "abs",
] as const;

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "ez_bar",
  "cable",
  "machine",
  "smith_machine",
  "bodyweight",
] as const;

export type Muscle = (typeof MUSCLES)[number];
export type Equipment = (typeof EQUIPMENT)[number];
