import { useMutation, useQueryClient } from "@tanstack/react-query";
import { loginInputSchema, MIN_PASSWORD_LENGTH, signupInputSchema } from "@training/shared";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import { logIn, signUp } from "../api.ts";
import { changeCurrentUser } from "../lib/current-user.ts";
import styles from "./AuthForm.module.css";

// What differs between the two screens. The fields and the behaviour are the same.
const modes = {
  login: {
    schema: loginInputSchema,
    send: logIn,
    // Tells the password manager to fill in the saved password.
    autoComplete: "current-password",
    passwordError: "Enter your password.",
    submit: "Log in",
    pending: "Logging in…",
  },
  signup: {
    schema: signupInputSchema,
    send: signUp,
    // Tells the password manager to suggest a new password and save it.
    autoComplete: "new-password",
    passwordError: `Use at least ${MIN_PASSWORD_LENGTH} characters (128 at most).`,
    submit: "Create account",
    pending: "Creating account…",
  },
};

const refusals = {
  "wrong-credentials": "Wrong email or password.",
  "email-taken": "This email already has an account. Log in instead.",
};

function AuthForm({ mode }: { mode: keyof typeof modes }) {
  const { schema, send, autoComplete, passwordError, submit, pending } = modes[mode];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Field errors appear only after the first try, not while the user is still typing.
  const [submitted, setSubmitted] = useState(false);

  const auth = useMutation({
    // By default a mutation waits silently while offline. Here the user should see an error.
    networkMode: "always",
    mutationFn: send,
    onSuccess: async (result) => {
      if ("refused" in result) return;
      await changeCurrentUser(queryClient, result.user);
      navigate("/plans", { replace: true });
    },
  });

  // The same schema the server uses, so both agree on what is valid.
  const parsed = schema.safeParse({ email, password });
  const invalid = (field: string) =>
    submitted && !parsed.success && parsed.error.issues.some((issue) => issue.path[0] === field);
  const emailInvalid = invalid("email");
  const passwordInvalid = invalid("password");

  function handleSubmit(event: FormEvent) {
    // Without this the browser would send the form itself and reload the page.
    event.preventDefault();
    setSubmitted(true);
    if (parsed.success && !auth.isPending) auth.mutate(parsed.data);
  }

  return (
    // noValidate: our own messages instead of the browser's pop-ups.
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.field}>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          className={styles.input}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={emailInvalid}
          aria-describedby={emailInvalid ? "email-error" : undefined}
        />
        {emailInvalid && (
          <span id="email-error" className={styles.error}>
            Enter a valid email address.
          </span>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={autoComplete}
          className={styles.input}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={passwordInvalid}
          aria-describedby={passwordInvalid ? "password-error" : undefined}
        />
        {passwordInvalid && (
          <span id="password-error" className={styles.error}>
            {passwordError}
          </span>
        )}
      </div>

      {auth.data && "refused" in auth.data && (
        <p role="alert" className={styles.error}>
          {refusals[auth.data.refused]}
        </p>
      )}
      {auth.isError && (
        <p role="alert" className={styles.error}>
          Something went wrong. Check your connection and try again.
        </p>
      )}

      <button type="submit" className={styles.submit} disabled={auth.isPending}>
        {auth.isPending ? pending : submit}
      </button>
    </form>
  );
}

export default AuthForm;
