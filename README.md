# Nudge

A gentle second brain for people with ADHD and autism. Dump whatever is on your mind, check what Nudge made of it, pick one thing, and learn from how it went.

Nudge turns a messy brain dump into small SMART goals without ever showing a form, lets goals fail by themselves when a date you gave passes, and treats every failure as feedback: it learns from the pattern and pitches the next goal so it's a stretch, but a doable one.

## How it works

1. **Dump it.** Write anything, however messy. Nudge splits it into separate goals, strips the "I really need to", spots dates like "by Friday" and guesses sizes.
2. **Nudge guesses the rest.** It never makes you answer questions first. Quick tasks get a first action, what done looks like, a size, a due date and why it matters. Bigger jobs and long-term goals get one small step at a time, and the next comes by itself. Tap anything to change it.
3. **Check it, if you like.** Nudge says what it understood, one thing at a time, least sure first. Say yes, put it right, or leave it for later: it's all on your list already ([ADR 12](docs/adr/0012-tip-it-out-then-check.md)).
4. **Pick one thing.** Nudge offers a few notes, as many as fit your screen (5 on a computer, 3 on a phone), from a tiny quick win to something you may be putting off. Anything you said is due within a day comes first. Everything else is in the list below.
5. **Do it.** What you picked fills the screen with a way to begin and when to stop. "Not this time" puts it back, and a slip can be undone ([ADR 13](docs/adr/0013-doing-it-and-undo.md)).
6. **Learn from how it went.** Mark it done, or failed. Anything not done by its date fails by itself, recording whether it was never started or ran out of time. Reflecting is optional. Nudge aims for goals you usually manage but not always, and says in plain words whenever it adjusts.

Some things people write aren't for a list. If it sounds as if someone is in danger, being hurt or grieving, Nudge makes no goal of it, doesn't save or send it, and says who they can talk to ([ADR 11](docs/adr/0011-not-for-a-list.md)).

The full design is in [CONTEXT.md](CONTEXT.md) (vocabulary and the plain-English rule) and the [design records](docs/adr).

## Architecture

```
src/
├── core/                 Pure TypeScript, no React or server code, fully unit tested
│   ├── events.ts         The journal's event types, as zod schemas
│   ├── journal.ts        apply() and replay(): the rules every change must follow
│   ├── decide.ts         Commands → events: ids, next steps, changes of kind, deadlines
│   ├── crossed.ts        Puts back, or shows, what two devices changed at the same time
│   ├── addedAgain.ts     Something that had gone, added back: once, and not from a step that's done
│   ├── refusals.ts       Why the server wouldn't take a change
│   ├── neverSaved.ts     Lets go of goals that never saved and are off the list again
│   ├── distress.ts       Finds words that aren't for a list, before anything else sees them
│   ├── distressWords.ts  The phrases it looks for, one on each line
│   ├── outOfReach.ts     Tablets, knives and the like being kept from themselves, in any words
│   ├── outOfReachWords.ts  The things, the ways and the reasons it looks for, as plain lists
│   ├── actions.ts        The one list of words that start something to do
│   ├── ideas.ts          Hears each separate thing in a brain dump, with its day and reason
│   ├── untangle.ts       The offline engine: brain dump → drafts, and what kind of thing each is
│   ├── guess.ts          Fills in every part of a draft, and says which are guesses
│   ├── playbooks.ts      Finds the sign and first steps for something bigger, by its whole phrase
│   ├── biggerJobs.ts     The bigger jobs it knows
│   ├── longTermGoals.ts  The long-term goals it knows
│   ├── playbook.ts       What each of those is made of
│   ├── phraseParts.ts    The small parts that whole phrases are put together from
│   ├── smallTasks.ts     Sizes for everyday quick tasks
│   ├── taskHelp.ts       How to begin and end them, for whole phrases Nudge knows
│   ├── steps.ts          Each next step of something bigger
│   ├── cards.ts          "Is that all of it?"
│   ├── begin.ts          Help to begin: the first movement, or something to say on a call
│   ├── firstNames.ts     Names known in small letters, as in "text jo"
│   ├── reaching.ts       Who's being called or messaged, and what could be said, if it's clear
│   ├── onScreen.ts       What there is to show from starting something to stopping for now
│   ├── contacts.ts       Numbers, addresses and links they typed, one tap to use
│   ├── doneLine.ts       What to say when something's done, always true
│   ├── undo.ts           Gives back what a slip took, never undoing anything newer
│   ├── checking.ts       What to check, on which screen, and how each thing is put
│   ├── goalForm.ts       What's in the form for changing a goal, and what it would change
│   ├── dates.ts          "by Friday", "in 3 days", "half an hour"
│   ├── calibration.ts    Learning from the pattern of results
│   ├── nudges.ts         Which few things to offer, and why each one
│   ├── afterFailing.ts   What to say once something failed, and each way on
│   ├── otherWays.ts      A different way to do it, for whole phrases Nudge knows
│   ├── waysOn.ts         The other ways there are, such as with music on or less of it
│   ├── tone.ts           How to speak of what failed: everyday, not sure, urgent or sad
│   ├── couldBeHeavy.ts   Everyday words for what could be very hard: "sign the papers"
│   ├── theirThings.ts    What belongs to someone else, a baby, a wedding or a pet: never light unless it's clear
│   ├── ordinary.ts       The everyday words Nudge knows, as a word it doesn't could matter
│   ├── clearWords.ts     Words that are sad or urgent by themselves
│   ├── typedWords.ts     What they typed, before it got its shorter name
│   ├── phrases.ts        Finds which phrase fits, quickly enough for a first go on a phone
│   ├── writeOut.ts       Reads what a pattern could be, so most never have to be made
│   ├── failedLine.ts     The line above the notes about what failed
│   ├── guessedDays.ts    New days for what only had a guessed one, and when to ask
│   ├── aboveNotes.ts     The one thing that can sit above the notes, in order
│   ├── doneToAskAbout.ts What could be looked back on, once it's done
│   ├── progress.ts       Quiet Progress, worked out from the journal
│   └── plainEnglish.ts   The banned-words list
├── server/               Server functions, Drizzle schema, storage, the optional AI engine
├── lib/                  Browser sync (useJournal), half-typed words (keptHere), untangling
├── components/           The notes, the task being done, the full list, feedback and so on
└── routes/               The goals (/), Progress
```

Everything is stored as an append-only journal of events. The browser and the server run the same `apply()` function, so the server can check every change; the browser shows changes instantly, caches them, and catches up if another device saved first. If two devices changed the same thing, nothing typed and no result goes missing without a word (ADR 10).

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
