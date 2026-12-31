import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type CoachConversation,
  coachQuestionSchema,
  DAILY_QUESTION_LIMIT,
  MAX_QUESTION_LENGTH,
} from "@training/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { askCoach, endConversation, fetchConversation } from "../api.ts";
import form from "../components/AuthForm.module.css";
import MemoryChanges from "../components/MemoryChanges.tsx";
import Proposals from "../components/Proposals.tsx";
import screen from "../components/Screen.module.css";
import { askKeyOf, conversationKeyOf } from "../lib/conversation.ts";
import { useCurrentUser } from "../lib/current-user.ts";
import { proposalsKey } from "../lib/proposals.ts";
import styles from "./CoachScreen.module.css";

// /coach: the current conversation with the coach. The server keeps it, so it is still here after leaving
// the screen, until the user starts a new chat.
function CoachScreen() {
  const [question, setQuestion] = useState("");
  const queryClient = useQueryClient();
  const user = useCurrentUser();
  const conversationKey = conversationKeyOf(user.id);
  const askKey = askKeyOf(user.id);

  const conversation = useQuery({ queryKey: conversationKey, queryFn: fetchConversation, retry: 1 });
  const turns = conversation.data?.turns ?? [];

  // A mutation and not a query: every call costs money, so it runs only on a tap, and never
  // again by itself (a query refetches and retries on its own).
  const ask = useMutation({
    mutationKey: askKey,
    // By default a mutation waits silently while offline. Here the user should see an error.
    networkMode: "always",
    mutationFn: askCoach,
    // The box is emptied at once, like in any chat.
    onMutate: () => setQuestion(""),
    onSuccess: async (result, asked) => {
      if ("refused" in result) return giveBack(asked);
      // Stops a refetch that began before the answer was saved, because it would remove the new turn.
      await queryClient.cancelQueries({ queryKey: conversationKey });
      // Added here and not read again from the server, so the answer shows even if saving it failed.
      queryClient.setQueryData<CoachConversation>(
        conversationKey,
        (old) => old && { turns: [...old.turns, { id: crypto.randomUUID(), question: asked, ...result }] },
      );
      // The new change may be of a fact from an earlier question, which then cannot be undone there any more. A
      // change was saved together with the answer, so reading the chat again cannot lose it.
      if (result.memoryChanges?.length) {
        void queryClient.invalidateQueries({ queryKey: conversationKey });
      }
    },
    onError: (_error, asked) => giveBack(asked),
    // The coach may have proposed something. Also after an error, because the answer can fail after the
    // proposal was already saved. Not returned: the question would count as waiting until the proposals
    // arrive, and "Thinking…" once stayed on the screen after the question had failed.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: proposalsKey });
    },
  });

  // Puts a question with no answer back in the box, before anything written while waiting.
  function giveBack(asked: string) {
    setQuestion((written) => (written.trim() ? `${asked}\n${written}` : asked));
  }

  // The question that waits for an answer. Not from `ask`, which knows only what was sent since the
  // screen opened, and the user may leave and come back while the coach is thinking.
  const waiting = useMutationState({
    filters: { mutationKey: askKey, status: "pending" },
    select: (mutation) => mutation.state.variables as string,
  }).at(-1);

  const newChat = useMutation({
    networkMode: "always",
    mutationFn: endConversation,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: conversationKey });
      queryClient.setQueryData<CoachConversation>(conversationKey, { turns: [] });
      // Clears the message about an earlier question that failed.
      ask.reset();
    },
  });

  function handleNewChat() {
    // Asked first, because there is no way back: old chats are saved but not shown.
    if (window.confirm("Start a new chat? You will not see this one again.")) newChat.mutate();
  }

  // Moves to the last question when it is sent and when its answer arrives. To the question and not to
  // the end, so that a long answer is read from its start.
  const lastQuestion = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    lastQuestion.current?.scrollIntoView();
  }, [turns.length, waiting]);

  // The same schema the server uses, so both agree on what is valid.
  const parsed = coachQuestionSchema.safeParse({ question });
  const tooLong = question.trim().length > MAX_QUESTION_LENGTH;
  // Not before the conversation is here, so that the user sees what the coach remembers.
  const canSend =
    parsed.success && waiting === undefined && !newChat.isPending && conversation.isSuccess;

  function handleSubmit(event: FormEvent) {
    // Without this the browser would send the form itself and reload the page.
    event.preventDefault();
    if (canSend) ask.mutate(parsed.data.question);
  }

  return (
    <main className={`${screen.screen} ${styles.chat}`}>
      <header className={styles.header}>
        <h1>Coach</h1>
        {turns.length > 0 && (
          <button
            type="button"
            className={styles.newChat}
            disabled={waiting !== undefined || newChat.isPending}
            onClick={handleNewChat}
          >
            New chat
          </button>
        )}
      </header>

      {conversation.isPending && <p className={screen.muted}>Loading…</p>}
      {conversation.isError && !conversation.data && (
        <div>
          <p>Could not load your chat.</p>
          <button type="button" className={styles.newChat} onClick={() => conversation.refetch()}>
            Retry
          </button>
        </div>
      )}
      {conversation.isSuccess && turns.length === 0 && waiting === undefined && (
        <p className={screen.muted}>
          Ask about training, your progress or your plans. You can also ask for a change to a plan, or
          for a whole new one, and approve it here. The coach remembers lasting things you tell it, such as
          an injury or your equipment, and shows you when it does.
        </p>
      )}

      {/* A log: a screen reader announces what is added to it. */}
      <div role="log" className={styles.messages}>
        {turns.map((turn, index) => (
          <div key={turn.id} className={styles.turn}>
            {/* dir="auto": the first letter decides the direction, so Hebrew is right to left. */}
            <p
              dir="auto"
              className={styles.question}
              ref={waiting === undefined && index === turns.length - 1 ? lastQuestion : undefined}
            >
              {turn.question}
            </p>
            <p dir="auto" className={styles.answer}>
              {turn.answer}
            </p>
            {turn.cut && (
              <p className={styles.note}>The answer was too long and stops in the middle.</p>
            )}
            {/* `?.` and `??`: right after a deploy, the server may still be the version that does not send them. */}
            <MemoryChanges changes={turn.memoryChanges ?? []} />
          </div>
        ))}
        {waiting !== undefined && (
          <div className={styles.turn}>
            <p dir="auto" className={styles.question} ref={lastQuestion}>
              {waiting}
            </p>
            <p className={`${styles.answer} ${screen.muted}`}>Thinking…</p>
          </div>
        )}
      </div>

      {/* The key starts it afresh with each question, so the result of an earlier decision goes away. */}
      <Proposals key={ask.submittedAt} />

      <form className={styles.composer} onSubmit={handleSubmit}>
        {ask.isError && (
          <p role="alert" className={form.error}>
            The coach could not answer. Your question is back in the box, so you can try again in a
            moment.
          </p>
        )}
        {ask.data && "refused" in ask.data && (
          <p role="alert" className={form.error}>
            You've used today's {DAILY_QUESTION_LIMIT} questions. Try again tomorrow.
          </p>
        )}
        {newChat.isError && (
          <p role="alert" className={form.error}>
            Could not start a new chat. Check your connection and try again.
          </p>
        )}
        {tooLong && (
          <p id="question-error" className={form.error}>
            Use at most {MAX_QUESTION_LENGTH} characters (now {question.trim().length}).
          </p>
        )}
        <div className={styles.box}>
          <textarea
            aria-label="Message to the coach"
            placeholder="Ask the coach"
            dir="auto"
            rows={1}
            className={`${form.input} ${styles.input}`}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            aria-invalid={tooLong}
            aria-describedby={tooLong ? "question-error" : undefined}
          />
          <button type="submit" className={form.submit} disabled={!canSend}>
            Send
          </button>
        </div>
        {/* Always here and not with the answer, because by then it was already sent. */}
        <p className={styles.note}>
          The coach can be wrong. This chat, what it remembers about you, and what it needs from your plans,
          workouts and profile, are sent to Google, which may use them to improve its products.
        </p>
      </form>
    </main>
  );
}

export default CoachScreen;
