# Nudge

A gentle second brain for people with ADHD and autism. Dump whatever is on your mind, answer one small question at a time, pick one thing that fits your energy, and learn from how it went.

Nudge turns a messy brain dump into small SMART goals without ever showing a form, lets goals fail by themselves when their date passes, and treats every failure as feedback: it learns from the pattern and pitches the next goal so it's a stretch, but a doable one.

## How it works

1. **Dump it.** The box stays at the top of the screen. Type one thing and press Enter, or write anything, however messy. Nudge splits it into separate goals, strips the "I really need to", spots dates like "by Friday" and guesses sizes.
2. **Answer one question at a time.** Each goal needs five parts before it can start: the first physical action, what done looks like, a size, a due date and why it matters. Nudge asks for whatever it couldn't guess, one card at a time. Big goals get small first steps instead, and Nudge asks for the next step when each one is done.
3. **Pick one thing.** Say how much energy you have, and Nudge offers two to four options (due soon, a quick win, something weighing on you, a step towards something bigger), each with a reason.
4. **Learn from how it went.** Mark it done, or failed. Anything not done by its date fails by itself, recording whether it was never started or ran out of time. Reflecting is optional. Nudge aims for goals you usually manage but not always, and says in plain words whenever it adjusts.

The full design is in [CONTEXT.md](CONTEXT.md) (vocabulary and the plain-English rule) and the [design records](docs/adr).

## Architecture

```
src/
├── core/                 Pure TypeScript, no React or server code, fully unit tested
│   ├── events.ts         The journal's event types, as zod schemas
│   ├── journal.ts        apply() and replay(): the rules every change must follow
│   ├── decide.ts         Commands → events: ids, next questions, write-ins, deadlines
│   ├── cards.ts          Clarification Cards for each missing part, steps and next steps
│   ├── untangle.ts       The offline engine: brain dump → drafts
│   ├── templates.ts      Starter steps and answers for common kinds of task
│   ├── dates.ts          "by Friday", "in 3 days", "half an hour"
│   ├── calibration.ts    Learning from the pattern of results
│   ├── nudges.ts         Energy-led suggestions
│   ├── progress.ts       Quiet Progress, worked out from the journal
│   └── plainEnglish.ts   The banned-words list
├── server/               Server functions, Drizzle schema, storage, the optional AI engine
├── lib/                  Browser sync (useJournal), energy, untangling
├── components/           The card hand, agreed task, nudges, feedback and so on
└── routes/               The goals (/), Progress
```

Everything is stored as an append-only journal of events. The browser and the server run the same `apply()` function, so the server can check every change; the browser shows changes instantly, caches them, and catches up if another device saved first.

### The plain-English rule, enforced

`src/plainEnglishUi.test.ts` scans every screen's text, and `src/core/__tests__/learning.test.ts` checks every built-in suggestion, question and learning note, against the banned-words list. AI replies that use a banned word are thrown away.

## Development

Needs Node 22 and pnpm.

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

With no environment variables, journals are kept in server memory and brain dumps are untangled by the built-in rules. Copy `.env.example` to `.env` to add:
- `DATABASE_URL`: a Neon Postgres database. Run `pnpm db:migrate` once.
- `NUDGE_PASSWORD`: turns on the login (see Deploying).
- `GEMINI_API_KEY`: turns on the AI engine. The app tells users when it's on.

| Script                         | What it does                                     |
| ------------------------------ | ------------------------------------------------ |
| `pnpm test`                    | Unit tests (Vitest)                              |
| `pnpm test:e2e`                | Browser tests on desktop and mobile (Playwright) |
| `pnpm lint` / `pnpm typecheck` | Biome and TypeScript                             |
| `pnpm db:generate`             | New migration after a schema change              |
| `pnpm build` / `pnpm start`    | Production build and server                      |

## Deploying

The app deploys to Vercel as is. Add a Neon database through the Vercel integration so `DATABASE_URL` is set, and `vercel.json` runs the migrations before each build.

### The login

Nudge has one user, so it has one password and no accounts: `NUDGE_PASSWORD`, 12 characters or more. To turn it on for the first time, in this order:
1. On every device, go online, open Nudge and wait for "Saved". Then close or reload every open Nudge tab.
2. Merge #38 with **"Create a merge commit"**, not "Squash and merge". Wait until it's live.
3. On every device, reload Nudge and wait for "Saved" again. Then open Progress and press "Download everything", so you have a copy.
4. In Vercel, open Nudge, then Settings, then Environment Variables. Add `NUDGE_PASSWORD` for **Production and Preview**. Four random words is good. Do this **before** the next step, so the login is on from the moment it goes live.
5. Merge #39 with **"Create a merge commit"**. Wait until it's live.
6. In Vercel, open Settings, then Deployment Protection, and check it covers old and preview addresses. Old copies of the site have no password.
7. On every device, close or reload every Nudge tab, then log in once. Tabs left open from before this keep showing your goals until you do.
8. Open Nudge in a private window. You should see only the login page. If you see Nudge itself, the password isn't on: check step 4, then redeploy.

Good to know:
- **Until it's set**, the site has no login and works as it did before. The server log says so.
- **Once it's set**, every page and server call needs it. Each device asks once and remembers for 400 days. Saved goals aren't touched: the login sits in front of each browser's space and never changes it.
- **Forgotten it, or lost a device?** Set a new one and redeploy, as Vercel only gives new settings to new deployments. Every device is logged out and no goals are lost.

### On a phone, and offline

Nudge can be put on a home screen (`public/manifest.webmanifest`) and opens with no connection (`public/sw.js`, a service worker).
- **What's kept:** one copy of the page, before any goals are in it, and the code, styles and icon it needs. Server calls are never kept. The goals shown offline are this browser's own copy, which was already there (ADR 5).
- **The login still counts.** The kept page stops opening on the login's last day, and is thrown away as soon as the server asks for the password, when open tabs hide their goals too. Changing the password can't reach a device that stays offline: it finds out when it next connects.
- **New versions:** the server is always asked first, so opening Nudge online opens the newest. A page left open checks each time it goes out of sight, and reloads then if there's a newer one. It never reloads while it can be seen, or with anything typed, chosen or unsaved: it tries again next time.
- **If the server is broken**, the kept page opens instead, so the list can still be seen.
- **To switch it off:** change `const ON = true` to `false` in `public/sw.js` and put that live. Then open Nudge online on each device. If it's already open, reload the tab, or close the app fully and open it again. It then throws away what it kept.
- **Before undoing the release, switch it off** as above, on every device. Browsers go on using the last `sw.js` they got, and without this release's server the kept page would no longer stop opening on the login's last day.
- **Never clear a browser's site data** to fix it, as unsaved goals would go too.
