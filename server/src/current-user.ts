import type { NextFunction, Request, Response } from "express";
import { readSession } from "./session.js";

// Runs before every route that needs a login (see index.ts). Without a valid login cookie
// it answers 401 and the route never runs.
export function requireUser(req: Request, res: Response, next: NextFunction): void {
  // Answers depend on who is asking, so no shared cache on the way may keep them.
  res.set("Cache-Control", "private, no-cache");
  if (!readSession(req)) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  next();
}

// Who is making this request, from the signed login cookie. Every route that touches
// per-user data asks here, and never reads a user id from the request itself, so a client
// cannot act as someone else.
export function getCurrentUserId(req: Request): string {
  const userId = readSession(req);
  // Only possible when a route was added without requireUser. Failing is safer than guessing.
  if (!userId) throw new Error("getCurrentUserId was called without requireUser");
  return userId;
}
