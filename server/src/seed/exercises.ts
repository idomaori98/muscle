import type { Equipment, Muscle } from "@training/shared";

// `images` is not listed here: the seed script fills it from the files found in
// client/public/exercise-images/<slug>/ (see run.ts).
export interface ExerciseSeed {
  slug: string;
  name: string;
  primaryMuscle: Muscle;
  secondaryMuscles: Muscle[];
  equipment: Equipment;
}

// The starting catalog. Edit freely: `npm run db:seed` upserts by slug.
// To rename a slug later, remember plans will reference the exercise by id.
export const exerciseSeeds: ExerciseSeed[] = [
  // Chest
  { slug: "barbell-bench-press", name: "Barbell Bench Press", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "barbell" },
  { slug: "incline-barbell-bench-press", name: "Incline Barbell Bench Press", primaryMuscle: "chest", secondaryMuscles: ["shoulders", "triceps"], equipment: "barbell" },
  { slug: "dumbbell-bench-press", name: "Dumbbell Bench Press", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "dumbbell" },
  { slug: "incline-dumbbell-press", name: "Incline Dumbbell Press", primaryMuscle: "chest", secondaryMuscles: ["shoulders", "triceps"], equipment: "dumbbell" },
  { slug: "machine-chest-press", name: "Machine Chest Press", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "machine" },
  { slug: "cable-fly", name: "Cable Fly", primaryMuscle: "chest", secondaryMuscles: ["shoulders"], equipment: "cable" },
  { slug: "pec-deck-fly", name: "Pec Deck Fly", primaryMuscle: "chest", secondaryMuscles: [], equipment: "machine" },
  { slug: "dips", name: "Dips", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "bodyweight" },
  { slug: "push-up", name: "Push-Up", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "bodyweight" },

  // Back
  { slug: "deadlift", name: "Deadlift", primaryMuscle: "hamstrings", secondaryMuscles: ["glutes", "lower_back", "upper_back", "forearms"], equipment: "barbell" },
  { slug: "pull-up", name: "Pull-Up", primaryMuscle: "lats", secondaryMuscles: ["biceps", "upper_back", "forearms"], equipment: "bodyweight" },
  { slug: "chin-up", name: "Chin-Up", primaryMuscle: "lats", secondaryMuscles: ["biceps", "upper_back"], equipment: "bodyweight" },
  { slug: "lat-pulldown", name: "Lat Pulldown", primaryMuscle: "lats", secondaryMuscles: ["biceps", "upper_back"], equipment: "cable" },
  { slug: "straight-arm-pulldown", name: "Straight-Arm Pulldown", primaryMuscle: "lats", secondaryMuscles: [], equipment: "cable" },
  { slug: "barbell-row", name: "Barbell Row", primaryMuscle: "upper_back", secondaryMuscles: ["lats", "biceps", "lower_back"], equipment: "barbell" },
  { slug: "dumbbell-row", name: "Dumbbell Row", primaryMuscle: "lats", secondaryMuscles: ["upper_back", "biceps"], equipment: "dumbbell" },
  { slug: "seated-cable-row", name: "Seated Cable Row", primaryMuscle: "upper_back", secondaryMuscles: ["lats", "biceps"], equipment: "cable" },
  { slug: "chest-supported-row", name: "Chest-Supported Row", primaryMuscle: "upper_back", secondaryMuscles: ["lats", "biceps"], equipment: "machine" },
  { slug: "back-extension", name: "Back Extension", primaryMuscle: "lower_back", secondaryMuscles: ["glutes", "hamstrings"], equipment: "bodyweight" },
  { slug: "barbell-shrug", name: "Barbell Shrug", primaryMuscle: "upper_back", secondaryMuscles: ["forearms"], equipment: "barbell" },
  { slug: "dumbbell-shrug", name: "Dumbbell Shrug", primaryMuscle: "upper_back", secondaryMuscles: ["forearms"], equipment: "dumbbell" },

  // Shoulders
  { slug: "overhead-press", name: "Overhead Press", primaryMuscle: "shoulders", secondaryMuscles: ["triceps"], equipment: "barbell" },
  { slug: "dumbbell-shoulder-press", name: "Dumbbell Shoulder Press", primaryMuscle: "shoulders", secondaryMuscles: ["triceps"], equipment: "dumbbell" },
  { slug: "machine-shoulder-press", name: "Machine Shoulder Press", primaryMuscle: "shoulders", secondaryMuscles: ["triceps"], equipment: "machine" },
  { slug: "dumbbell-lateral-raise", name: "Dumbbell Lateral Raise", primaryMuscle: "shoulders", secondaryMuscles: [], equipment: "dumbbell" },
  { slug: "cable-lateral-raise", name: "Cable Lateral Raise", primaryMuscle: "shoulders", secondaryMuscles: [], equipment: "cable" },
  { slug: "reverse-pec-deck", name: "Reverse Pec Deck", primaryMuscle: "shoulders", secondaryMuscles: ["upper_back"], equipment: "machine" },
  { slug: "face-pull", name: "Face Pull", primaryMuscle: "shoulders", secondaryMuscles: ["upper_back"], equipment: "cable" },

  // Biceps
  { slug: "barbell-curl", name: "Barbell Curl", primaryMuscle: "biceps", secondaryMuscles: ["forearms"], equipment: "barbell" },
  { slug: "ez-bar-curl", name: "EZ-Bar Curl", primaryMuscle: "biceps", secondaryMuscles: ["forearms"], equipment: "ez_bar" },
  { slug: "dumbbell-curl", name: "Dumbbell Curl", primaryMuscle: "biceps", secondaryMuscles: ["forearms"], equipment: "dumbbell" },
  { slug: "incline-dumbbell-curl", name: "Incline Dumbbell Curl", primaryMuscle: "biceps", secondaryMuscles: [], equipment: "dumbbell" },
  { slug: "hammer-curl", name: "Hammer Curl", primaryMuscle: "biceps", secondaryMuscles: ["forearms"], equipment: "dumbbell" },
  { slug: "cable-curl", name: "Cable Curl", primaryMuscle: "biceps", secondaryMuscles: ["forearms"], equipment: "cable" },
  { slug: "preacher-curl", name: "Preacher Curl", primaryMuscle: "biceps", secondaryMuscles: [], equipment: "ez_bar" },

  // Triceps
  { slug: "close-grip-bench-press", name: "Close-Grip Bench Press", primaryMuscle: "triceps", secondaryMuscles: ["chest", "shoulders"], equipment: "barbell" },
  { slug: "triceps-pushdown", name: "Triceps Pushdown", primaryMuscle: "triceps", secondaryMuscles: [], equipment: "cable" },
  { slug: "overhead-triceps-extension", name: "Overhead Triceps Extension", primaryMuscle: "triceps", secondaryMuscles: [], equipment: "cable" },
  { slug: "skull-crusher", name: "Skull Crusher", primaryMuscle: "triceps", secondaryMuscles: [], equipment: "ez_bar" },

  // Quads
  { slug: "barbell-back-squat", name: "Barbell Back Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes", "lower_back"], equipment: "barbell" },
  { slug: "front-squat", name: "Front Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes", "upper_back"], equipment: "barbell" },
  { slug: "leg-press", name: "Leg Press", primaryMuscle: "quads", secondaryMuscles: ["glutes"], equipment: "machine" },
  { slug: "hack-squat", name: "Hack Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes"], equipment: "machine" },
  { slug: "leg-extension", name: "Leg Extension", primaryMuscle: "quads", secondaryMuscles: [], equipment: "machine" },
  { slug: "bulgarian-split-squat", name: "Bulgarian Split Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes"], equipment: "dumbbell" },
  { slug: "walking-lunge", name: "Walking Lunge", primaryMuscle: "quads", secondaryMuscles: ["glutes", "hamstrings"], equipment: "dumbbell" },

  // Hamstrings and glutes
  { slug: "romanian-deadlift", name: "Romanian Deadlift", primaryMuscle: "hamstrings", secondaryMuscles: ["glutes", "lower_back"], equipment: "barbell" },
  { slug: "lying-leg-curl", name: "Lying Leg Curl", primaryMuscle: "hamstrings", secondaryMuscles: [], equipment: "machine" },
  { slug: "seated-leg-curl", name: "Seated Leg Curl", primaryMuscle: "hamstrings", secondaryMuscles: [], equipment: "machine" },
  { slug: "hip-thrust", name: "Hip Thrust", primaryMuscle: "glutes", secondaryMuscles: ["hamstrings"], equipment: "barbell" },
  { slug: "hip-abduction", name: "Hip Abduction", primaryMuscle: "glutes", secondaryMuscles: [], equipment: "machine" },

  // Calves
  { slug: "standing-calf-raise", name: "Standing Calf Raise", primaryMuscle: "calves", secondaryMuscles: [], equipment: "machine" },
  { slug: "seated-calf-raise", name: "Seated Calf Raise", primaryMuscle: "calves", secondaryMuscles: [], equipment: "machine" },

  // Abs and forearms
  { slug: "hanging-leg-raise", name: "Hanging Leg Raise", primaryMuscle: "abs", secondaryMuscles: [], equipment: "bodyweight" },
  { slug: "cable-crunch", name: "Cable Crunch", primaryMuscle: "abs", secondaryMuscles: [], equipment: "cable" },
  { slug: "ab-wheel-rollout", name: "Ab Wheel Rollout", primaryMuscle: "abs", secondaryMuscles: ["shoulders"], equipment: "bodyweight" },
  { slug: "plank", name: "Plank", primaryMuscle: "abs", secondaryMuscles: ["shoulders"], equipment: "bodyweight" },
  { slug: "wrist-curl", name: "Wrist Curl", primaryMuscle: "forearms", secondaryMuscles: [], equipment: "dumbbell" },
];
