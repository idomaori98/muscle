# Deployment

> Status: live since A0 (2026-12-22). The code is the source of truth.

## Purpose

This file records how the app is hosted, which settings matter, and the problems
met on the first deploy.

## Setup

One GitHub repo (`idomaori98/muscle`, public) feeds two Vercel projects on the
Hobby plan. Every push to `main` deploys both automatically.

| Project | Root Directory | Preset | URL |
|---|---|---|---|
| `muscle` (API) | `server` | Express | https://muscle-seven.vercel.app |
| `muscle-app` (client) | `client` | Vite | https://muscle-app-wheat.vercel.app |

GitHub also reports deployments of a third project, `muscle-api`. Nothing here uses it, and
whether it is a leftover is not confirmed (open question for the owner). It is built from the
same repo on every push, and its public address and access to the database were not checked.

Two projects, not one, because client and server stay independent: separate
environment variables, and the server can move to another host later (phase B)
without touching the client. The cost is that each project must know the other's URL.

The browser only talks to `muscle-app`: `client/vercel.json` forwards `/api/...` to the
`muscle` project, so the login cookie belongs to the client's site. The API's URL is written
in that file, because `vercel.json` cannot read environment variables; if the API moves,
change it there. The reason for the cookie is in `implementation-plan.md`.

## Environment variables

- Client (`muscle-app`): none. `VITE_API_URL` is no longer read and can be deleted in Vercel.
- Server (`muscle`): `CLIENT_ORIGIN` is the client's production URL, used by CORS.
  Use the stable production domain, not the per-deployment URL, which changes on
  every deploy. No trailing slash. The current client does not depend on it (see
  `code-structure.md`).
- Server (`muscle`): `DATABASE_URL` is Supabase's **Transaction pooler** connection
  string (port 6543), which contains the database password. It is required: the server
  stops at startup without it. Locally it lives in `server/.env` (git-ignored).
  The pooler, not the direct connection, because on Vercel every function call may open
  its own connection and Postgres limits them; the pooler shares a few real ones. In
  Transaction mode prepared statements are unsupported, so the driver runs with
  `prepare: false`. The driver also sends one query at a time on each connection (see "Problems met").
  `GET /health/db` checks that the database is reachable.
- **The connection to the database is encrypted and verified** (2027-01-01), in `server/src/db.ts` and in `server/drizzle.config.ts` for the
  migrations. The driver's default is no encryption. Supabase signs its certificates by itself, so its public root certificates are in
  `server/src/supabase-ca.ts`: the one in use, which ends on 2031-04-26, and the next one. A server that does not prove that it is Supabase is
  refused, and not only encrypted, because otherwise someone in the middle could pretend to be the database. Only a database on `localhost`, for tests, has no encryption.
- Server (`muscle`): `JWT_SECRET` signs the login tokens, at least 32 random characters. It is
  required: the server stops at startup without it. Production and `server/.env` use different
  values. Changing it logs everyone out. A new required variable must be in Vercel before the
  code that needs it is pushed, or the live server does not start.
- Server: `GEMINI_API_KEY` is the key from Google AI Studio, used by the coach. It is in
  `server/.env` and in Vercel (Production). It is not required at startup: without it only the coach fails,
  because the app must work without AI.
- A changed variable applies only to the next deployment: use Redeploy. The coach did not answer on
  the live site until this was done after adding its key.

The client project also needs `client/vercel.json` to rewrite every other path to
`index.html`; otherwise opening `/plans` directly returns 404. Both builds compile
`shared/` first (see `code-structure.md`). Secret values are typed by the owner in the
Vercel dashboard and in `server/.env`, never by the assistant.

## How the server runs on Vercel

Vercel detects Express from `server/src/index.ts` and runs the default export as a
function. The file keeps `app.listen` so local development still works.

It runs in Dublin (`dub1` in `server/vercel.json`), next to the database, which is in AWS `eu-west-1`. Vercel's default is Virginia, where
every query crossed the ocean, and opening an encrypted connection crossed it several times. If the database moves, change the region too.
The Hobby plan allows one region. Measured from the owner's machine on 2027-01-01, `GET /exercises` went from 0.38 seconds in Virginia to 0.24
in Dublin, and after a pause, when the connection has to be opened again, from 0.83 to 0.29.

## Problems met

- **TS2688 "Cannot find type definition file for 'node'":** Vercel runs its own
  type-check after `npm run build`. With `"types": ["node"]` in the server tsconfig
  it failed, although local `tsc` passed. Removing that line fixed it. The exact
  cause on Vercel's side was not confirmed.
- **Queries that never got an answer (2027-01-01):** the coach stayed on "Thinking…", and requests with no AI hung too, while the database
  was idle. The driver (`postgres`) sends more queries on a connection before the first is answered (pipelining), and Supabase's
  pooler then stops answering. From the owner's machine, 9 of 20 parallel queries never came back, and none with `max_pipeline: 1` in
  `server/src/db.ts`. The driver has no time limit on a query, so check parallel requests after a change to the driver or the pooler.
- **A connection that dies while Vercel suspends the server:** the next query on it would wait too. `attachDatabasePool` from
  `@vercel/functions`, together with `idle_timeout`, keeps the server awake until its idle connections are closed. This was reproduced only in
  a simulation, and never seen for certain on the live site. `idle_timeout` alone does not help, because timers stop during the suspension.
- **Per-deployment URLs are protected** by Vercel Authentication and return a login
  redirect. Only the production domains are public.

## Related documentation

- [architecture.md](architecture.md): the stack and the reasons.
- [implementation-plan.md](implementation-plan.md): milestones.
