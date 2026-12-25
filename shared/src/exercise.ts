// The exercise library vocabulary, shared by the server and the client.
// The database stores muscles and equipment as plain text; these lists are the
// single source of truth for which values are valid.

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

// Every exercise with external equipment needs a weight above 0, in a plan and in a logged
// set. On a bodyweight exercise the weight is only the added weight, so it is optional.
export function requiresWeight(equipment: Equipment): boolean {
  return equipment !== "bodyweight";
}

// An exercise as the API returns it (GET /exercises).
export interface Exercise {
  id: string;
  slug: string;
  name: string;
  primaryMuscle: Muscle;
  secondaryMuscles: Muscle[];
  equipment: Equipment;
  // Photo paths relative to the client site; empty if there is no photo.
  images: string[];
}
