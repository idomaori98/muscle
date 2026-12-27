import { useMutation, useQueryClient } from "@tanstack/react-query";
import { coachQuestionSchema, DAILY_QUESTION_LIMIT, MAX_QUESTION_LENGTH } from "@training/shared";
import { type FormEvent, useState } from "react";
import { askCoach } from "../api.ts";
import form from "../components/AuthForm.module.css";
import Proposals from "../components/Proposals.tsx";
import screen from "../components/Screen.module.css";
import { proposalsKey } from "../lib/proposals.ts";
import styles from "./CoachScreen.module.css";

// /coach: one question and one answer. Nothing of them is saved, so leaving the screen clears both.
// Only a plan change that the coach proposed stays, until the user decides.
function CoachScreen() {
  const [question, setQuestion] = useState("");
  const queryClient = useQueryClient();

  // A mutation and not a query: every call costs money, so it runs only on a tap, and never
  // again by itself (a query refetches and retries on its own).
  const ask = useMutation({
    // By default a mutation waits silently while offline. Here the user should see an error.
    networkMode: "always",
    mutationFn: askCoach,
    // The coach may have proposed a change. Also after an error, because the answer can fail after the
    // proposal was already saved.
    onSettled: () => queryClient.invalidateQueries({ queryKey: proposalsKey }),
  });

  // The same schema the server uses, so both agree on what is valid.
  const parsed = coachQuestionSchema.safeParse({ question });
  const tooLong = question.trim().length > MAX_QUESTION_LENGTH;

  function handleSubmit(event: FormEvent) {
    // Without this the browser would send the form itself and reload the page.
    event.preventDefault();
    if (parsed.success && !ask.isPending) ask.mutate(parsed.data.question);
  }

  return (
    <main className={screen.screen}>
      <h1>Coach</h1>

      <form className={form.form} onSubmit={handleSubmit}>
        <div className={form.field}>
          <label htmlFor="question">Your question about training</label>
          {/* dir="auto": the first letter decides the direction, so Hebrew is right to left. */}
          <textarea
            id="question"
            dir="auto"
            rows={4}
            className={`${form.input} ${styles.question}`}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            aria-invalid={tooLong}
            aria-describedby={tooLong ? "question-error" : undefined}
          />
          {tooLong && (
            <span id="question-error" className={form.error}>
              Use at most {MAX_QUESTION_LENGTH} characters (now {question.trim().length}).
            </span>
          )}
        </div>
        <button type="submit" className={form.submit} disabled={!parsed.success || ask.isPending}>
          {ask.isPending ? "Thinking…" : "Ask"}
        </button>
        {/* Before the tap and not with the answer, because by then it was already sent. */}
        <p className={styles.note}>
          Your question and the plans and workouts it needs are sent to Google, which may use them to
          improve its products.
        </p>
      </form>

      {ask.isError && (
        <p role="alert" className={`${form.error} ${styles.failed}`}>
          The coach could not answer. Your question is still here, so you can try again in a moment.
        </p>
      )}

      {ask.data && "refused" in ask.data && (
        <p role="alert" className={`${form.error} ${styles.failed}`}>
          You've used today's {DAILY_QUESTION_LIMIT} questions. Try again tomorrow.
        </p>
      )}

      {/* Always on the page, so a screen reader announces the answer when it arrives. */}
      <div aria-live="polite">
        {ask.data && "answer" in ask.data && (
          <section className={styles.reply}>
            {/* The question that was sent. The box above may already hold another one. */}
            <p dir="auto" className={styles.asked}>
              {ask.variables}
            </p>
            <p dir="auto" className={styles.answer}>
              {ask.data.answer}
            </p>
            {ask.data.cut && (
              <p className={screen.muted}>The answer was too long and stops in the middle.</p>
            )}
            <p className={styles.note}>
              The coach can be wrong. It sees your plans and logged workouts, but not your
              profile.
            </p>
          </section>
        )}
      </div>

      {/* The key starts it afresh with each question, so the result of an earlier decision goes away. */}
      <Proposals key={ask.submittedAt} />
    </main>
  );
}

export default CoachScreen;
