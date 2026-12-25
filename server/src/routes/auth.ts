import { type AuthUser, loginInputSchema, signupInputSchema } from "@training/shared";
import { Router } from "express";
import { hashPassword, verifyPassword } from "../password.js";
import { endSession, readSession, startSession } from "../session.js";
import { createUser, findCredentials, findUser } from "../user-store.js";

export const authRouter = Router();

// Compared against when the email has no account, so that login takes the same time either
// way and does not reveal which emails are registered.
const unusedHash = hashPassword("no account has this hash");

// POST /auth/signup: create an account and log in.
authRouter.post("/signup", async (req, res) => {
  const parsed = signupInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid sign-up", issues: parsed.error.issues });
    return;
  }
  try {
    const user = await createUser(parsed.data.email, await hashPassword(parsed.data.password));
    if (!user) {
      res.status(409).json({ error: "This email already has an account" });
      return;
    }
    startSession(res, user.id);
    res.status(201).json({ user });
  } catch (error) {
    console.error("Sign-up failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /auth/login: the same answer for an unknown email and for a wrong password.
authRouter.post("/login", async (req, res) => {
  const parsed = loginInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid login", issues: parsed.error.issues });
    return;
  }
  try {
    const { email, password } = parsed.data;
    const found = await findCredentials(email);
    const matches = await verifyPassword(password, found?.passwordHash ?? (await unusedHash));
    if (!found?.passwordHash || !matches) {
      res.status(401).json({ error: "Wrong email or password" });
      return;
    }
    startSession(res, found.id);
    const user: AuthUser = { id: found.id, email };
    res.json({ user });
  } catch (error) {
    console.error("Login failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /auth/logout: remove the cookie. Works also when nobody is logged in.
authRouter.post("/logout", (_req, res) => {
  endSession(res);
  res.status(204).end();
});

// GET /auth/me: who is logged in. The client asks this when it opens.
authRouter.get("/me", async (req, res) => {
  try {
    const userId = readSession(req);
    const user = userId && (await findUser(userId));
    if (!user) {
      res.status(401).json({ error: "Not logged in" });
      return;
    }
    res.json({ user });
  } catch (error) {
    console.error("Reading the current user failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});
