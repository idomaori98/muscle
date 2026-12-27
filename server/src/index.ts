import cors from "cors";
import { sql } from "drizzle-orm";
import express from "express";
import { requireUser } from "./current-user.js";
import { db } from "./db.js";
import { authRouter } from "./routes/auth.js";
import { coachRouter } from "./routes/coach.js";
import { exercisesRouter } from "./routes/exercises.js";
import { plansRouter } from "./routes/plans.js";
import { profileRouter } from "./routes/profile.js";
import { proposalsRouter } from "./routes/proposals.js";
import { workoutsRouter } from "./routes/workouts.js";

const app = express();
const port = Number(process.env.PORT) || 3001;
// The only origin allowed to call this API from a browser.
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

app.use(cors({ origin: clientOrigin }));
// Parses JSON request bodies into `req.body` (needed by POST /plans). Without it,
// `req.body` is undefined.
app.use(express.json());

// Used to check that the server is up (by us now, and by the host later).
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Checks that the database is reachable by running the simplest possible query.
app.get("/health/db", async (_req, res) => {
  try {
    await db.execute(sql`select 1`);
    res.json({ status: "ok" });
  } catch (error) {
    console.error("Database health check failed:", error);
    res.status(503).json({ status: "error" });
  }
});

app.use("/auth", authRouter);
// The exercise library is a shared catalog with no user data, so a guest can read it.
app.use("/exercises", exercisesRouter);

// Everything below needs a login. A new router goes here, unless it is meant to be open.
app.use(requireUser);
app.use("/plans", plansRouter);
app.use("/workouts", workoutsRouter);
app.use("/profile", profileRouter);
app.use("/coach", coachRouter);
app.use("/proposals", proposalsRouter);

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

// Vercel imports the app from this file and runs it as a function.
export default app;
