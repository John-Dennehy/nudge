# Nudge

An executive-function second brain for people with ADHD and autism (AuDHD). It turns raw brain dumps into small SMART goals, offers a few focus cards from a quick win to the frog, and learns from every success and failure to pitch the next goal well.

What Nudge is for lives in [docs/PRODUCT.md](docs/PRODUCT.md), which wins over this file. This is the shared vocabulary for the code, the docs and conversations about Nudge. The words on the left are for us. Most of them never appear in the app (see the plain-English rule below).

## Language

**Brain Dump**:
Unstructured text from the user. Nudge splits it into separate goals and guesses what it can about each one.
_Avoid_: Task creation form, ticket submission

**Checking**:
Going through what Nudge understood, one thing at a time: "Is that right?" A yes makes the guesses the person's own, apart from the day, which stays a guess until they pick one. It can stop at any point (ADR 12).
_Avoid_: Review queue, triage, onboarding, confirmation step

**SMART Goal**:
A goal with all five parts in place: **Specific** (the first physical action), **Measurable** (what done looks like), **Achievable** (a size in minutes that fits the user's track record), **Relevant** (why it matters, or the bigger goal it serves) and **Time-bound** (a due date). A goal can't be started until all five are there. Something too big to start is a Bigger Job or a Long-term Goal instead.
_Avoid_: Epic, project, composite task, backlog item

**Quick Task**:
One thing to do in one go, in minutes. Steps are quick tasks too. Only these go on notes (ADR 10).
_Avoid_: To-do item, ticket

**Bigger Job**:
Something with an end that takes several steps, such as sorting the garage. It has a sign that it's finished, but no size anyone could trust.
_Avoid_: Project, epic

**Long-term Goal**:
Somewhere to get to over weeks or months, such as getting fit. It has a sign of getting there, a pace instead of minutes, and a date to get there by or to look at it again. Only the person ends one. It never fails because a step did.
_Avoid_: Objective, OKR, milestone

**Guess**:
A part of a goal that Nudge filled in, kept as **fair** or **unsure**. Anything else came from the person. A guessed date is never urgent.
_Avoid_: Confidence score, default value

**Step**:
A small goal (about 2 to 15 minutes) under a bigger job or a long-term goal. When one is done, missed or removed, Nudge brings up the next by itself, so the user never manages a tree.
_Avoid_: Subtask, child ticket

**Clarification Card** (retired, ADR 9):
Nudge used to ask one question per missing part. It now guesses every part, and the user checks or changes them. Asking "is that right?" about a guess is fine; don't build blank questions for the user to answer.
_Avoid_: Form wizard, setup questionnaire, planning modal, question cards

**Ready**:
A goal whose five parts are all in place. Replaces the old idea of a confidence score: readiness is a fact about the goal, not a number.
_Avoid_: Confidence score, completion percentage

**Agreed Task**:
The one goal being worked on now. It fills the screen with how to begin and when to stop, and nothing about its day, size or reason. It never fails while it's being done (ADR 13).
_Avoid_: In progress list, active sprint, WIP column, a clock

**Not This Time**:
Putting back what they'd started, in one tap. It isn't a failure and nothing is recorded against them.
_Avoid_: Give up, cancel, abandon

**Undo**:
Gives back the last thing done, failed, taken off or changed by mistake, just as it was. It lasts until they do something else, for an hour at most, and never undoes anything newer (ADR 13).
_Avoid_: History, restore, bin

**Not for a List**:
Words about danger, abuse or grief. They never become a goal and are never kept. Nudge says who the person can talk to instead (ADR 11).
_Avoid_: crisis mode, risk, detection, trigger

**Focus Cards**:
The few goals on the main screen (5 on a computer, 3 on a phone, 2 on a very small screen), from a tiny quick win to the frog (the important thing being avoided). Anything due within a day comes first. Each says what it's about, how long it takes, and in one short line the way in, when it's due, or why it's there. The full list sits below them (ADR 9).
_Avoid_: Kanban columns, backlog ranking, an energy check before showing anything

**Their Order**:
The order someone has put their notes in, by hand, with the arrow keys or with single taps. Those notes keep their places until the next morning, on every device (ADR 15).
_Avoid_: Priority, ranking, sort order, reordering

**Leaning**:
What someone tends to pick first, such as shorter things. Worked out from the journal each time and never stored. It can swap an everyday note for another a few places away, and never touches anything else (ADR 15).
_Avoid_: Preference profile, score, personality, recommendation

**Failed**:
A goal that wasn't done by its due date, or that the user says didn't happen. Quick tasks and steps fail by themselves when a date the user gave passes, unless they're being done right then, so nobody marks failures by hand, and nothing rolls over forever: a fresh try is a new goal. Failure is feedback, not a verdict: practice is repeated failure until you succeed. Nudge records whether the goal was **never started** (getting started was the hard part) or **ran out of time** (it was sized wrong).
One calm line above the notes brings up whatever failed while they were away, however many there are (ADR 14).
_Avoid_: Shelved, dropped, abandoned, softened labels that hide it

**Reflection**:
Optional answers after a goal finishes. After a success they wait behind a link, and are never pushed. After a failure: what got in the way, in one tap (too big, too tired, got distracted, don't want to) or their own words. After a success: did it stretch me, how long did it really take? Nudge learns from the pattern whether or not the user reflects.
_Avoid_: Retrospective, review form

**Guessed Day**:
A date that was only Nudge's guess. It never fails anything: when it goes by, Nudge guesses another, and after a few asks "Still want this?" once (ADR 14).
_Avoid_: Soft deadline, snooze, rollover

**Another Way**:
One different way to do something that failed, such as a message in place of a call. Only offered when Nudge knows the whole name, apart from who it's for, and it hasn't failed before. Never for anything urgent or sad, and never the next step on a list (ADR 14).
_Avoid_: Workaround, alternative strategy

**Calibration**:
How Nudge adjusts the size and timing of future goals from the pattern of successes and failures. The aim is goals the user usually manages, but not always: achievable without being too achievable. Every adjustment is explained in plain words.
_Avoid_: Algorithm, score, personalisation engine

**Quiet Progress**:
Gentle counts of work that's easy to miss: thoughts untangled, things done, lessons learned (failures), reflections saved, comfort zones stretched.
_Avoid_: Streaks, productivity score, leaderboard, gamification badges

**Space**:
The private, anonymous place a user's journal lives, linked to their browser. There are no accounts; a short code links another device.
_Avoid_: Account, profile, workspace

## Communication rule: pure plain English

Everything the user sees must be free of technical and productivity jargon. A test scans every screen and every built-in suggestion for a list of banned words (`src/core/plainEnglish.ts`), and AI suggestions that use one are thrown away.
- Never show terms like "SMART", "criteria", "confidence score", "dependency", "state machine", "atomic", "scope" or "leverage".
- Use warm, direct, everyday language:
  - Instead of _"Specific criterion unmet"_, ask _"What's the very first thing you'd physically do?"_
  - Instead of _"Time-bound: missing"_, ask _"When should this be done by?"_
  - Instead of _"Deconstructing parent entity"_, say _"This sounds like a big one. What's a small first step?"_
  - Instead of _"Task transitioned to Failed"_, say _"Failed: its date passed. That's feedback, not a verdict."_
