import type { CookieOptions, Request, Response } from "express";
import jwt from "jsonwebtoken";

// Signs the tokens. Whoever has it can log in as any user, so it is never in the code.
const secret = process.env.JWT_SECRET ?? "";

if (secret.length < 32) {
  throw new Error("JWT_SECRET is missing or shorter than 32 characters (see docs/deployment.md).");
}

const COOKIE_NAME = "session";
const SESSION_DAYS = 30;

const cookieOptions: CookieOptions = {
  // JavaScript in the page cannot read the cookie, so injected code cannot steal it.
  httpOnly: true,
  // Other sites cannot send it with their POST, PUT or DELETE requests (CSRF).
  sameSite: "lax",
  // HTTPS only. Off in development, which runs on plain http://localhost.
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

// Logs the user in: a signed token that says who they are, in a cookie.
export function startSession(res: Response, userId: string): void {
  const token = jwt.sign({}, secret, { subject: userId, expiresIn: `${SESSION_DAYS}d`, algorithm: "HS256" });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
}

export function endSession(res: Response): void {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

// The user id from the request's cookie, or null when there is no valid token (missing,
// expired, or changed by someone without the secret).
export function readSession(req: Request): string | null {
  const prefix = `${COOKIE_NAME}=`;
  const cookie = req.headers.cookie?.split("; ").find((part) => part.startsWith(prefix));
  if (!cookie) return null;
  try {
    // Naming the algorithm stops a token from choosing a weaker one for itself.
    const payload = jwt.verify(cookie.slice(prefix.length), secret, { algorithms: ["HS256"] });
    return typeof payload === "object" ? (payload.sub ?? null) : null;
  } catch {
    return null;
  }
}
