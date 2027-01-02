# 10. Quick tasks, bigger jobs and long-term goals

Status: accepted (1 January 2027, [#75](https://github.com/John-Dennehy/nudge/issues/75))
Builds on: [ADR 2](0002-smart-goals-and-calibration.md), [ADR 5](0005-event-journal.md) and [ADR 9](0009-guess-dont-ask.md)

## Context

Everything was kept as the same kind of goal. "Get fit" became a 15-minute task that failed at midnight, its end was "It's done", and no one could tell which parts Nudge had made up.

## Decision

**Three kinds.** Nudge guesses which, and the person can change it.

|            | Quick task (`task`)        | Bigger job (`job`)               | Long-term goal (`goal`)                          |
| ---------- | -------------------------- | -------------------------------- | ------------------------------------------------ |
| What it is | One thing to do now        | Ends, but takes several steps    | Somewhere to get to                              |
| Done when  | What you'd see             | What you'd see                   | A sign of getting there                          |
| How much   | Minutes                    | Small steps                      | A pace, such as "10 minutes, three times a week" |
| When       | Today or the next few days | Their date, or a look in 2 weeks | Their date, or "still want this?" in 4 weeks     |
| On a note  | Yes                        | Only its step                    | Only its step                                    |
- A step is a quick task with a `parentId`.
- Where the rules can't tell, a bigger job starting with "Jot down what needs doing" is the modest guess, marked unsure.
- First steps for something bigger go by the whole phrase (`src/core/playbooks.ts`), as they do for quick tasks ([ADR 13](0013-doing-it-and-undo.md)). One word of it isn't enough: "Write off the car" isn't writing. A phrase Nudge doesn't know gets the modest guess above, and so does anything sad.

**What was guessed is recorded.** `guesses` lists each guessed part as `fair` or `unsure`. A part that isn't listed came from the person. A guessed date is never urgent, never counted as "more due today", and never hurries a step.

**A next step comes by itself** after one is done, missed or removed. After a miss it's a different and smaller one, with a little more room. If the last step Nudge knows of could have finished a job, it checks: "Is that all of it?" (a quiet link since [ADR 13](0013-doing-it-and-undo.md))

**Ignored things go quiet.** After two steps in a row that were never started, no more come until the "still want this?" day, until the last few days before a date the person gave, or until the person asks for one.

**Missed things are offered back.** Only the latest is brought up. One line names the others, or counts them if there are more than three, and stays until they're put back or let go.

**A day Nudge can't read is flagged.** "By 31 Feb" stays in the name and shows as "day not clear". It gets a week, so it can't fail over a day nobody gave.

**Two devices can change the same thing at once.** Nothing typed, and no result, goes missing without a word. `src/core/crossed.ts` puts back what still fits. The rest is shown in a box, with a way to add it again. A form that's open when a change arrives keeps what's typed in it, and saves only the boxes the person typed in. If the thing itself goes, the form stays, with "Add it again" and "Leave it out". Adding it again keeps everything the person ever gave it. If they leave the page first, the words go in that box.

**Only the person ends a bigger job or a long-term goal.** A missed step never fails it, and neither does its date: Nudge asks "Still want this?" instead.

## How it's saved

No database change. Everything new is an optional addition to the journal:
- a goal's `kind`, `guesses`, `pace` and `ideas` (later steps from the AI)
- `auto` on `asked` and `answered`: Nudge answered its own question to bring up a next step
- `replaces` on `dumped`: something became another kind of thing, and keeps its place
- `ifKindGuessed` on `dumped`: that kind was guessed from a new name, so it doesn't count if they'd said the kind on another device. Only the new name does
- `ifOpen` and `replacedBy` on `removed`: Nudge tidied it away itself, so a result from another device stays, and nothing goes unless what replaces it is there
- `isOrdinary` on a goal or a change to its name: the person said those words meant something ordinary ([ADR 11](0011-not-for-a-list.md))
- two new events, which the older version skips:
  - `reshaped`: a change to a bigger job or goal, as the older version refuses `edited` for those
  - `kept`: a result whose goal had gone by the time it was saved

**Every journal this version writes must also replay on the version before.** A tab still open on that version shows an empty list if one event doesn't fit. `src/core/__tests__/before75/` keeps a copy of its rules, and every journey in the tests is replayed on them too. That copy can go once no such tab can be open.

A tab still on the older version drops its own change when it doesn't fit, without saying so. Only its own code could stop that, so it lasts until the tab is reloaded.

An older tab doesn't see what it doesn't know: a changed kind, pace or name of something bigger shows there once it's reloaded.

Goals already saved have no `kind` or `guesses`:
- One with steps is a job, or a long-term goal if its name sounds like one. Anything else stays a task until the person changes it.
- Its dates are taken as the person's own, as nobody knows which were guessed.

## Consequences

- If this release is undone, the saved list still opens. The version before ignores the additions, but can't take changes that are still waiting to be saved and use `reshaped`.
- The most one save can hold went up from 1.5 MB to 2 MB, as each goal says more about itself.
- What's sent to the AI hasn't changed. Its answers are checked against the person's words before anything counts as theirs.
