# Code Structure

> Status: reflects the code as of B5 step 2 (2026-12-30). The code is the source of truth.

## Purpose

This file describes how the code is organized: the monorepo, the shared package, the
client and the API. The technology choices and their reasons are in `architecture.md`.

## Repo structure

One git repo, organized as an npm workspaces monorepo (decided in A0):

- `client/` (`@training/client`): the React + Vite PWA.
- `server/` (`@training/server`): the Express API. Its `knowledge/` folder holds the documents that the coach searches, and in `disconnected/` those that it does not (see `knowledge.md`).
- `shared/` (`@training/shared`): code used by both sides. Today: the muscle and
  equipment lists, the `Exercise` type, the plan zod schemas and types (`plan.ts`),
  the workout schema (`workout.ts`), the sign-up and login schemas (`auth.ts`) and the profile
  schema (`profile.ts`), the ready-made plans (`ready-plans.ts`), the coach's question and conversation (`coach.ts`) and its
  proposed plan changes and new plans (`proposal.ts`).
  The server validates requests with them and the plan editor reuses them for its form.
- `package.json` at the root declares the three workspaces.

npm links the packages to each other, so both sides can write
`import { ... } from "@training/shared"` instead of fragile relative paths. One
`npm install` at the root installs everything.

Server tooling: `tsx` runs TypeScript directly in development (fast, supports
ESM, watch mode) but does not type-check, so `tsc` does the type-check and the
production build. All packages use ESM (`"type": "module"`), so there is one module
syntax across the repo. In `server/` this means relative imports need a `.js`
extension.

The client calls the API on its own site, under `/api`, and the request is forwarded to the
server without that prefix: `/api/plans` becomes `/plans`. Vite's proxy
(`client/vite.config.ts`) forwards it in development and a rewrite in `client/vercel.json`
in production. To the browser there is only one site, so the login cookie is first-party;
Safari blocks cookies between the two Vercel domains. The server still allows one other
origin through CORS, `CLIENT_ORIGIN` (default `http://localhost:5173`), but nothing uses it now.

`shared/` is compiled with `tsc` into `shared/dist`, and the packages import that
output. The server and client builds run `tsc -b` with a project reference to
`shared/`, so it is always built first. The same happens on Vercel, whose build only
sees the server or client folder. The root `postinstall` also builds it after every
`npm install`, so local development works without extra steps. After editing `shared/`,
run `npm run build -w @training/shared` (or `npm run dev -w @training/shared` to watch).
A project that imports `@training/shared` must list it under `references` in its own
tsconfig (the client puts it in `tsconfig.app.json`). TypeScript 7 builds projects in
parallel, so a reference only on the outer "solution" file does not order the build,
and a clean build failed because the app was checked before `shared/dist` existed.
Each `tsBuildInfoFile` is kept inside `dist/`, so deleting `dist` also forces a rebuild.
We compile it, instead of importing its TypeScript source directly, because the
server's production build and Vercel's function bundler expect plain JavaScript from
packages in `node_modules`.

Alternatives considered: plain sibling folders without workspaces (types would be
imported by relative path or a tsconfig alias in both packages, which is brittle),
and separate repos for client and server (no natural way to share types, and every
API change would need two commits).

## Client structure

- `client/src/App.tsx` holds the route table (URL to screen); `main.tsx` sets up the
  router and the query cache.
- Screens are in `client/src/screens/`, shared pieces in `client/src/components/`.
- The look is controlled by CSS variables in `client/src/index.css` (colors, spacing,
  radius). Each component has its own CSS Module. The screen list is provisional, so a
  screen should stay a thin layer over the data and the API.
- The Library screen fetches the whole exercise list once (`client/src/api.ts`, cached
  by TanStack Query) and filters it in the browser. The filters (`muscle`, `equipment`,
  `q`) live in the URL, so refresh, back and shared links keep them. The server's own
  filters in `GET /exercises` are not used by the client for now; they stay for when the
  library grows (for example with external sources).
- The ready-made plans are data in `shared/`, with exercises named by `slug`. `PlansScreen`,
  open to everyone, lists them, and `/plans/ready/:slug` (`ReadyPlanScreen`) shows one, taking
  the names from the cached library. Nothing checks the slugs at build time, so check them
  against the library after editing the file. "Use this plan" opens
  `/plans/new?from=<slug>`, where the editor starts from a copy with empty weights
  (`draftFromReadyPlan`), and saving is the usual `POST /plans`.
- For a logged-in user, `MyPlans` above that list shows the plans from `GET /plans` (query key `plans`), with an empty
  state and a "New plan" button. Tapping a plan goes to `/plans/:id` and the button to
  `/plans/new`; both routes show the plan editor screen.
- Each plan has a "Start workout" button to `/plans/:id/start` (`StartWorkoutScreen`), where
  the user picks a day. That creates the workout draft and opens `/workout`
  (`WorkoutScreen`): a `WorkoutExercise` per exercise, with weight and reps boxes per set, a
  remove button on each set and "Add set".
- Finish checks that every set has a number, typed or grey, and marks what is missing. Then it
  asks whether to use today's numbers next time, with the boxes locked, and sends
  `POST /workouts`. The draft is deleted only after the server answered, so a failed or lost
  request can be sent again. These requests use `networkMode: "always"`: by default TanStack
  Query holds a mutation silently while offline, and here the user should see an error.
- The grey numbers are the boxes' placeholders. They are fetched when the workout starts and
  copied into the draft, because an untouched box is saved with them, so they must be on the
  phone for the whole workout. A set takes the numbers of the same set last time, and extra
  sets repeat its last one. The first time, the grey numbers are the plan's sets (0 kg for a
  bodyweight set with no planned weight). On an exercise that requires a weight, 0 is marked
  as invalid.
- The draft (`client/src/lib/workout-draft.ts`) is kept in `localStorage` until Finish, so it
  survives closing the app. Every change is written at once. It copies the names and targets of
  the day, so the workout screen needs no request. It belongs to one browser: a workout started
  in Safari may not appear in the app installed on an iPhone, which keeps its own storage. There is one at a
  time for each user: the storage key includes the user's id, so on a shared phone nobody sees
  someone else's workout, and neither a logout nor an expired login deletes it. While it exists, the Plans screen shows "Continue
  workout" instead of the Start buttons. The storage key carries a version number, so a later
  change of shape never reads an old draft.
- The History tab (`/history`, `HistoryScreen`) lists the saved workouts from `GET /workouts`
  (query key `workouts`): the date in the phone's time zone, the day and plan names, and the
  exercise and set counts. A row opens `/history/:id` (`WorkoutDetailsScreen`, query key
  `["workout", id]`): every set, with names from the cached library, and "Delete workout" with a
  confirmation. After a delete the cached list is removed and fetched again.
- An exercise name on the details screen opens `/history/exercise/:exerciseId`
  (`ExerciseChartScreen`, query key `["exercise-history", id]`). `client/src/lib/exercise-metrics.ts`
  turns each workout's sets into one number: heaviest weight or estimated 1RM, and for a
  bodyweight exercise reps (and the added weight, if any). `ProgressChart` is the only file that
  imports Recharts and is loaded with `React.lazy`, because the library is about as large as the
  rest of the app. If that download fails, the screen still lists the numbers.
- The Coach tab (`/coach`, `CoachScreen`) is a chat. `GET /coach/conversation` fills it, so it is still there after leaving
  the screen. A question is a mutation and not a query, because each call costs money and must run only on a tap. Its
  answer is added to the cached conversation and not read again, so it shows even if the server could not save it.
  - A question that waits for its answer is read from the mutation cache (`useMutationState`), so it also shows after
    leaving the screen and coming back. If it fails, it returns to the box. The two cache keys
    (`client/src/lib/conversation.ts`) hold the user's id, because an answer can arrive after another user logged in.
  - The screen scrolls to the last question and not to the end, so a long answer is read from its start.
  - "New chat" asks for a confirmation, because old chats are not shown anywhere.
  - What the coach changed in its memory is under each answer (`client/src/components/MemoryChanges.tsx`), with Undo on each change
    that can still be undone. After a change or an undo the chat is read again, because it can decide whether an earlier change of the same
    fact can be undone.
  - Every message uses `dir="auto"`, so its first letter decides the direction, and is shown as plain text, never as HTML.
  - A `429` is an expected answer, so `askCoach` returns it and the screen says that today's questions
    are used up. Any other failure is thrown and gets the general message.
  - A line under the box says that the chat, and what it needs from the plans, workouts and profile, go to Google.
    It is always there, because by the time of the answer they were already sent.
- `Proposals`, under the last answer, shows what waits for the user (query key `proposals`): a whole new plan first, and then
  each plan change. `ProposalCard` is the frame of both, with the reason, Reject and Approve. `ProposedPlanDays` shows a new plan
  open, one line for each exercise, with a mark on an estimated weight and a warning under one that may be too heavy. After its
  approval there is a link to the plan. A change is shown set by set, before and after. A replaced exercise is crossed out above the new one, with
  only the new sets; an added one shows its place in the day, and a removed one is crossed out; a new exercise has a warning when the weight is an estimate. It reads them from the server and not from the
  answer, so they are still there after leaving the screen. `CoachScreen` refreshes them after every
  question, also a failed one, because a proposal can be saved before the answer fails. After a decision
  the cached plans are dropped. When approving also deletes a day or the plan, the card has a warning, and
  Approve asks once more with `window.confirm`, like the delete buttons. A `409` or `404` is an expected answer, shown as "out of date".
- `/login` and `/signup` are two thin screens around one form, `AuthForm`, which checks the
  fields with the schemas the server uses. `/account` (`AccountScreen`), opened by the icon on
  the Plans screen, shows who is logged in, the profile and the logout button.
- The profile form is `ProfileForm`, loaded by `ProfileSection` (query key `profile`), which mounts
  the form only once the saved values are there. It is on `/account` and on `/about-you`
  (`AboutYouScreen`), where `GuestOnly` sends a new account after sign-up. Skip is outside the
  form, so it works also when the profile cannot be loaded. The number boxes are text inputs with
  a number keyboard, so that a comma is accepted; an empty box is sent as null.
- The library and the Plans screens above are open to everyone (`OpenToAll`), with a "Log in"
  link for a guest. Login and
  sign-up show the bottom navigation, so a guest can go back to it.
- Every other screen needs a login: `App.tsx` puts them inside `RequireUser`
  (`client/src/components/AuthGates.tsx`), which sends a guest to `/login` and back to the same
  screen after it. `GuestOnly` does the opposite around login and sign-up. This is only for the
  screens; protecting the data is the server's job. Screens get the user from `useCurrentUser`.
- JavaScript cannot read the login cookie, so the client asks `GET /auth/me` (query key
  `current-user`, `null` when nobody is logged in). The last answer (id and email) is kept in
  `localStorage` and used when the server cannot be reached, so a workout can continue with no
  signal. A 401 from any request makes the client ask again (`checkLogin` in `main.tsx`), so an
  expired login leads to `/login`, or on the open screens to the guest's view. After a login or logout, `changeCurrentUser`
  (`client/src/lib/current-user.ts`) drops the cached plans and workouts of the previous user.
- The plan editor (`PlanEditorScreen`) loads the plan for `/plans/:id` (query key
  `["plan", id]`, a 404 shows "not found") and only then mounts `PlanEditorForm`, so the
  form's state can start from the loaded plan with no effect to copy it.
  "Add exercise" opens `ExercisePicker`, a bottom sheet with its own local search and
  filters over the cached exercise list. It shares `ExerciseRow` and `filterExercises`
  (`client/src/lib/filter-exercises.ts`) with the Library screen, so the two cannot
  drift apart. A new planned exercise gets default values from `newDraftExercise`
  (3 sets of 8 reps, no weight yet); exercises move with up and down
  buttons (`moveItem`, `client/src/lib/arrays.ts`). `PlannedSets` shows a row per set
  (weight and reps); "Add set" copies the last row, and the last set cannot be removed.
  The numbers of a set are kept as text in the draft, because a number input must
  be able to hold "" or "2." while typing. `toPlanInput` turns the draft into the API's
  shape (a comma counts as a decimal point), and `validateDraft`
  (`client/src/lib/validate-draft.ts`) runs the shared `planInputSchema` and the weight
  rule (`requiresWeight`) on every change. Zod decides what is valid; the messages shown are
  our own. A day tab shows a warning mark when one of its sets has an error. A missing
  required weight, and problems outside the sets (empty plan or day name, a day with no
  exercises), are shown only after the first tap on Save, so a new plan does not start
  covered in errors.
  Save (`savePlan` in `client/src/api.ts`) sends `POST /plans` for a new plan or
  `PUT /plans/:id` for an existing one, then refreshes the cached plans list, drops the
  cached plans (a replace gives days and exercises new ids) and returns to the list. If
  the request fails the editor stays open with the draft intact and an error message.
  The form keeps
  the whole plan as one draft (`client/src/lib/draft-plan.ts`): days carry a client-only
  `key` for React lists, which is never sent.
- Exercise photos are static files in `client/public/exercise-images/`. The API returns
  their paths, and the client builds the URL from its own origin (`/<path>`). They are
  lazy-loaded, 3:2 thumbnails in the list. They are not resized yet (about 65 KB each);
  small thumbnails can be generated later if the list feels heavy on mobile data.
- The app installs to the home screen as "Muscle". `client/public/manifest.webmanifest` holds
  the name, icons, colors and full-screen mode, and opens the app on `/plans`, where a workout
  starts. iPhones read the icon and the status bar color from tags in `client/index.html`. The
  PNG files in `client/public/icons/` are made from the drawing in `favicon.svg`; the maskable
  and Apple ones have square corners, because the phone cuts the shape itself. There is no
  service worker, so the app needs a connection to open (offline is C1).
- `UpdateNotice`, above all the screens, says that a new version was deployed and offers a Reload button. The
  page downloads its code once, so an app that stays open runs old code against the new server; this hid
  the first proposal on the live site. `client/src/lib/new-version.ts` compares the hashed name of the
  running script with the one in the current `index.html`. It checks on opening, on coming back to the
  app and every 5 minutes, and only in a production build. There is no automatic reload, which could lose
  an unsaved plan. A change of CSS alone is not noticed.
- `client/vercel.json` rewrites every path except `/api/...` to `index.html` (the first rule
  that matches wins, so the API rule is first). Without it, opening or
  refreshing a URL such as `/plans` on Vercel would return 404, because only
  `index.html` exists as a file.

## API conventions

- Every request of the client goes through `request` in `client/src/api.ts`, which gives it a time limit: 20 seconds, and 40 for a
  question to the coach. A request that is never answered becomes an error that the user can retry.
- Routes live in `server/src/routes/`, one router per area, mounted in `index.ts`.
- Every input (query string now, request bodies later) is parsed with a zod schema
  before it is used. The allowed values come from the same lists the database seed
  uses, so there is one source of truth.
- Invalid input returns `400` with `{ error, issues }`, where `issues` is zod's own
  list. Unexpected failures return `500` with a generic message, and the details go to
  the server log only.
- Plans: `GET /plans` (list: id, name, day count), `GET /plans/:id` (one nested plan) and
  `POST /plans` (create from one nested body, `201`) and `PUT /plans/:id` (replace the whole plan in one transaction; the plan keeps its id, days and exercises get new ones). `DELETE /plans/:id` (`204`, or `404`) removes a plan with its days and sets; past
  workouts stay. The editor has a "Delete plan" button with a confirmation. Routes are thin; reading and writing
  the plan tables is in `server/src/plan-store.ts`, so the update and the agent can reuse it.
  The body is parsed with the shared `planInputSchema`; unknown exercise ids return `400`,
  an unknown or foreign plan `404` (also for `PUT`). `express.json()` parses request bodies.
- `POST /workouts` saves one finished workout from one nested body (`workoutInputSchema`), in
  one transaction (`server/src/workout-store.ts`). The phone creates the workout's id, so
  sending it again (a lost reply) replaces the same workout and never adds a second one; the
  answer is `200` with `{ id }` both times. An id that belongs to another user returns `409`.
  If the plan was deleted meanwhile, the workout is saved without the link to it.
- `GET /workouts` returns `{ workouts }`, newest first by finish time, each with its exercise and
  set counts. `GET /workouts/:id` returns `{ workout }` with the exercises and sets in order
  (`404` if this user has no such workout). Exercises are ids only, because the client already
  has the library.
- `DELETE /workouts/:id` (`204`, or `404`) removes a saved workout with its sets. The "last
  time" numbers then come from the workout before it.
- `GET /workouts/exercise-history/:exerciseId` returns `{ sessions }` for a chart: each workout
  that included the exercise, oldest first, with its sets. It includes workouts saved with
  `useNextTime: false`, and returns raw sets, so the client decides what to plot.
- `GET /workouts/last-sets?exerciseIds=<id>,<id>` returns `{ lastSets }`: for each exercise,
  the sets of the last workout that included it, in any plan, skipping workouts saved with
  `useNextTime: false`. An exercise never done is missing from the result, and one done twice
  in that workout has two items, in order. One request serves a whole day.
- `POST /auth/signup` (`201`, or `409` for a taken email), `POST /auth/login` (`401` with one
  answer for an unknown email and a wrong password) and `GET /auth/me` (`401` when logged out)
  return `{ user }`. `POST /auth/logout` returns `204`. The token and its cookie are only in
  `server/src/session.ts`, hashing only in `server/src/password.ts`.
- `server/src/scripts/set-owner-account.ts` gives the default user an email and a password, or
  replaces them, with the sign-up form's rules. It asks in the terminal and hides the password,
  because command arguments are saved in the terminal's history. A login that is already open
  stays valid after a password change, because tokens cannot be cancelled.
- `GET /profile` returns `{ profile }`, with null for what the user did not fill in, and
  `PUT /profile` replaces all three fields (`profileSchema`; a missing field is `400`, so it never
  clears a saved value by accident). There is no id in the URL: it is always the logged-in user.
  The columns are on `users`, so `server/src/profile-store.ts` names them one by one and never
  reads the password hash.
- `POST /coach/ask` takes `{ question }` (at most 1,000 characters, `coachQuestionSchema`) and
  returns `{ answer, cut, memoryChanges }`, where `cut` means the answer hit the length limit and `memoryChanges` is what the coach saved,
  replaced or removed in its memory (`shared/src/memory.ts`). The question belongs to the user's current
  conversation: the last 10 turns are sent to the model with it, and it is saved with its answer
  (`server/src/conversation-store.ts`). The first question creates the conversation. A question with no answer is not
  saved. If saving fails, the user still gets the answer, and the log has only the database's message, because
  Drizzle's error holds the text.
  Any failure of the model is `503` with one message, and the reason is only in the server's
  log. The log has the number of model calls and tokens of each answer but never the question, the
  plans or the workouts. The model can read the logged-in user's plans, workouts and profile through `server/src/coach-data.ts`. The call itself is
  described in `agent.md`.
- `GET /coach/conversation` returns `{ turns }`, the whole current conversation, oldest first, or an empty list. Each turn has its
  `memoryChanges` too, without the ones that were undone.
  `POST /coach/conversation/end` ("New chat") ends it (`204`, also when there is none). There is no conversation id in the
  API: it is always the current one of the logged-in user. If a new chat starts while an answer is on its way, that
  answer is saved in the old conversation.
- `POST /coach/memories/:id/undo` takes `{ kind }` (`saved`, `replaced` or `removed`) and takes back that change: `204`, also when it
  was already undone, or `409` when a later question changed the same fact. The kind is sent because one fact can be saved in one
  question and removed in a later one, and so that a second tap on Undo does not do the opposite.
- `GET /proposals` returns `{ proposals, newPlan }`: the coach's plan changes that wait for the user, and the whole new plan
  that waits, or null.
  `POST /proposals/:id/approve` or `/reject` decides on one (`204`, or `200` with `{ planId }` when a new plan was created). The client sends only the id, never
  the changes, so what is written is exactly what the server checked and saved. Approving writes the plan
  and closes the proposal in one transaction, with `overwritePlan`, which `PUT /plans/:id` also uses,
  or `insertPlan` for a new plan, which `POST /plans` also uses.
  A proposal that removes everything deletes the plan with `deletePlan`, and the proposal goes with it.
  Repeating the same decision gets the same answer again and writes nothing (`404` if the plan was deleted). `409` means that the plan was edited after
  the proposal (which then becomes `outdated`) or that the proposal was already decided otherwise. The plan
  row is locked first, so an approval and a save in the editor cannot mix.
- Before calling the model, `POST /coach/ask` counts the question with `countQuestion`
  (`server/src/coach-usage-store.ts`). After `DAILY_QUESTION_LIMIT` (in `shared/src/coach.ts`)
  questions in one UTC day it answers `429` and does not call the model. The check and the count are
  one SQL statement, so questions sent at once cannot pass the limit. If counting fails the answer
  is `500`, also without calling the model. If the coach gives no answer (`503`), `giveBackQuestion` takes the
  question back before the reply is sent, because Vercel may stop the function after it.
- Weights are converted between `numeric` strings and numbers only in `server/src/weights.ts`.
- `requireUser` (`server/src/current-user.ts`) runs before every router except `/health`,
  `/auth` and `/exercises` (a shared catalog with no user data), and answers `401` without a valid login cookie. It is placed once in `index.ts`, so a
  new router is locked unless it is put above it on purpose.
- The owner of a request comes from `getCurrentUserId` (same file), never
  from the body. Every plan query filters by it. New plans get ids generated in the server,
  and the whole plan is saved in one transaction.
- `GET /exercises` accepts `muscle` (primary muscle only), `equipment` and `q` (a
  name search), and returns `{ exercises: [...] }` sorted by name. There is no
  pagination, because the library is about 60 rows. Search text is escaped, since
  `ILIKE` treats `%` and `_` as wildcards.

## Related documentation

- [architecture.md](architecture.md): the stack, and why each piece was chosen.
- [data-model.md](data-model.md): the tables and the migration workflow.
- [deployment.md](deployment.md): hosting and environment variables.
