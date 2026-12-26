import { profileSchema } from "@training/shared";
import { Router } from "express";
import { getCurrentUserId } from "../current-user.js";
import { getProfile, saveProfile } from "../profile-store.js";

// There is no id in these URLs: it is always the profile of the logged-in user.
export const profileRouter = Router();

// GET /profile: fields the user did not fill in are null.
profileRouter.get("/", async (req, res) => {
  try {
    const profile = await getProfile(getCurrentUserId(req));
    if (!profile) {
      // A valid token of a user who was deleted, answered as in GET /auth/me.
      res.status(401).json({ error: "Not logged in" });
      return;
    }
    res.json({ profile });
  } catch (error) {
    console.error("Reading the profile failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// PUT /profile: replace the whole profile.
profileRouter.put("/", async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid profile", issues: parsed.error.issues });
    return;
  }
  try {
    if (!(await saveProfile(getCurrentUserId(req), parsed.data))) {
      res.status(401).json({ error: "Not logged in" });
      return;
    }
    res.json({ profile: parsed.data });
  } catch (error) {
    console.error("Saving the profile failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});
