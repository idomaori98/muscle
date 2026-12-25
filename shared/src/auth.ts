// Sign-up and login as they travel between the client and the API. The same schemas
// validate the request on the server and the forms on the client.
import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 8;
// Hashing is slow on purpose, so a huge password must not reach it.
const MAX_PASSWORD_LENGTH = 128;

// Lowercase, so one address is one account. The database checks the same rule.
const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

// The body of POST /auth/signup.
export const signupInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});

// The body of POST /auth/login. No minimum length: a short password is simply wrong.
export const loginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export type SignupInput = z.infer<typeof signupInputSchema>;
export type LoginInput = z.infer<typeof loginInputSchema>;

// The logged-in user, as the auth routes return it. Never includes the password hash.
export interface AuthUser {
  id: string;
  email: string;
}
