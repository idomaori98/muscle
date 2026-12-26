// The ready-made plans, which anyone can read, also without a login. They are a fixed part of
// the app and not data of a user, so they live in code. An exercise is named by its `slug`,
// which is the same in every database (ids are not). There are no weights: each person has
// their own.
export interface ReadyPlanExercise {
  slug: string;
  sets: number;
  reps: number;
}

export interface ReadyPlan {
  // Used in the URL: /plans/ready/<slug>.
  slug: string;
  name: string;
  days: { name: string; exercises: ReadyPlanExercise[] }[];
}

export const READY_PLANS: ReadyPlan[] = [
  {
    slug: "full-body-ab",
    name: "Full Body A/B",
    days: [
      {
        name: "A",
        exercises: [
          { slug: "barbell-back-squat", sets: 3, reps: 6 },
          { slug: "barbell-bench-press", sets: 3, reps: 6 },
          { slug: "barbell-row", sets: 3, reps: 8 },
          { slug: "romanian-deadlift", sets: 3, reps: 8 },
          { slug: "dumbbell-lateral-raise", sets: 3, reps: 12 },
        ],
      },
      {
        name: "B",
        exercises: [
          { slug: "deadlift", sets: 3, reps: 5 },
          { slug: "overhead-press", sets: 3, reps: 6 },
          { slug: "pull-up", sets: 3, reps: 8 },
          { slug: "bulgarian-split-squat", sets: 3, reps: 10 },
          { slug: "incline-dumbbell-press", sets: 3, reps: 10 },
        ],
      },
    ],
  },
  {
    slug: "upper-lower",
    name: "Upper / Lower",
    days: [
      {
        name: "Upper A",
        exercises: [
          { slug: "barbell-bench-press", sets: 4, reps: 6 },
          { slug: "barbell-row", sets: 4, reps: 8 },
          { slug: "dumbbell-shoulder-press", sets: 3, reps: 10 },
          { slug: "lat-pulldown", sets: 3, reps: 10 },
          { slug: "ez-bar-curl", sets: 3, reps: 10 },
          { slug: "triceps-pushdown", sets: 3, reps: 12 },
        ],
      },
      {
        name: "Lower A",
        exercises: [
          { slug: "barbell-back-squat", sets: 4, reps: 6 },
          { slug: "romanian-deadlift", sets: 3, reps: 8 },
          { slug: "leg-press", sets: 3, reps: 10 },
          { slug: "seated-leg-curl", sets: 3, reps: 12 },
          { slug: "standing-calf-raise", sets: 4, reps: 12 },
        ],
      },
      {
        name: "Upper B",
        exercises: [
          { slug: "overhead-press", sets: 4, reps: 6 },
          { slug: "pull-up", sets: 4, reps: 8 },
          { slug: "incline-dumbbell-press", sets: 3, reps: 10 },
          { slug: "seated-cable-row", sets: 3, reps: 10 },
          { slug: "hammer-curl", sets: 3, reps: 10 },
          { slug: "skull-crusher", sets: 3, reps: 10 },
        ],
      },
      {
        name: "Lower B",
        exercises: [
          { slug: "deadlift", sets: 3, reps: 5 },
          { slug: "front-squat", sets: 3, reps: 8 },
          { slug: "hip-thrust", sets: 3, reps: 10 },
          { slug: "leg-extension", sets: 3, reps: 12 },
          { slug: "seated-calf-raise", sets: 4, reps: 15 },
        ],
      },
    ],
  },
  {
    slug: "push-pull-legs",
    name: "Push / Pull / Legs",
    days: [
      {
        name: "Push",
        exercises: [
          { slug: "barbell-bench-press", sets: 4, reps: 8 },
          { slug: "overhead-press", sets: 3, reps: 8 },
          { slug: "incline-dumbbell-press", sets: 3, reps: 10 },
          { slug: "cable-lateral-raise", sets: 3, reps: 15 },
          { slug: "triceps-pushdown", sets: 3, reps: 12 },
        ],
      },
      {
        name: "Pull",
        exercises: [
          { slug: "pull-up", sets: 4, reps: 8 },
          { slug: "barbell-row", sets: 3, reps: 8 },
          { slug: "seated-cable-row", sets: 3, reps: 10 },
          { slug: "face-pull", sets: 3, reps: 15 },
          { slug: "dumbbell-curl", sets: 3, reps: 12 },
        ],
      },
      {
        name: "Legs",
        exercises: [
          { slug: "barbell-back-squat", sets: 4, reps: 8 },
          { slug: "romanian-deadlift", sets: 3, reps: 10 },
          { slug: "leg-press", sets: 3, reps: 12 },
          { slug: "lying-leg-curl", sets: 3, reps: 12 },
          { slug: "standing-calf-raise", sets: 4, reps: 15 },
        ],
      },
    ],
  },
];
