import type { Request } from "express";
import { DEFAULT_USER_ID } from "./default-user.js";

// Who is making this request. Every route that touches per-user data asks here, and
// never reads a user id from the request body, so a client cannot act as someone else.
// Before sign-up exists (A5) it is always the fixed default user. In A5 only this
// function changes: it will read the user from the JWT in the request.
export function getCurrentUserId(_req: Request): string {
  return DEFAULT_USER_ID;
}
