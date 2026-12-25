// Gives the default user an email and a password, so it becomes the owner's account and
// keeps every plan and workout. Running it again changes them, which is also how the owner
// resets a forgotten password (there is no reset by email in version 1).
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { signupInputSchema } from "@training/shared";
import { db } from "../db.js";
import { DEFAULT_USER_ID } from "../default-user.js";
import { hashPassword } from "../password.js";
import { findCredentials, setCredentials } from "../user-store.js";

// Everything readline prints passes through here, so what is typed can be hidden.
let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});

// One interface for all the questions. While it is open the terminal itself prints nothing;
// closing it between questions would show a password typed at that moment.
const terminal = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
terminal.on("SIGINT", () => {
  terminal.close();
  console.log("\nCancelled. Nothing was changed.");
  process.exit(130);
});

// Asked for here and not passed as an argument, because arguments are saved in the
// terminal's history.
async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  hidden = true;
  const answer = await terminal.question("");
  hidden = false;
  console.log();
  return answer;
}

// Returns what went wrong, or null when the account was saved.
async function run(): Promise<string | null> {
  const email = await terminal.question("Email: ");
  const password = await askHidden("Password (hidden): ");
  if ((await askHidden("Password again (hidden): ")) !== password) {
    return "The passwords are not the same.";
  }

  // The rules of the sign-up form, so this account can always log in.
  const parsed = signupInputSchema.safeParse({ email, password });
  if (!parsed.success) {
    return parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  }

  const existing = await findCredentials(parsed.data.email);
  if (existing && existing.id !== DEFAULT_USER_ID) {
    return "Another account already uses this email.";
  }
  const passwordHash = await hashPassword(parsed.data.password);
  if (!(await setCredentials(DEFAULT_USER_ID, parsed.data.email, passwordHash))) {
    return "The default user does not exist. Run db:seed first.";
  }
  console.log(`Done. You can now log in as ${parsed.data.email}.`);
  return null;
}

try {
  const problem = await run();
  if (problem) {
    console.error(`${problem}\nNothing was changed.`);
    process.exitCode = 1;
  }
} finally {
  terminal.close();
  // Close the connection pool, otherwise the script would never exit.
  await db.$client.end();
}
