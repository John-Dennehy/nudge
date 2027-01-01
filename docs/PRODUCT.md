# What Nudge is for

Written December 2026 from the owner's own answers, and updated on 31 December 2026 after going through the purpose with them again. **This file wins over older ADRs, CONTEXT.md and agent notes.** If something here clashes with them, follow this file and update the older one. Work is tracked in [#32](https://github.com/John-Dennehy/nudge/issues/32).

## The problem

Too many possible things, and no idea which to do first. That freezes you. It usually comes as a mix: a fog where you can't say what's on the list, not being able to choose, not being able to start, and being busy all day on the wrong thing.

Thoughts that pop up get lost. Other tools don't help enough: they give too much back, take too much effort to use, and the thing still doesn't get done.

## What Nudge is

Nudge is for anyone who has given up on to-do lists.

Tell it what's in your head, as messily as you like. It listens and never interrupts. When you say you're done, it tells you what it understood, and you put right anything it got wrong.

Then it offers a few well-chosen ways to start, from one fork in the drawer to the thing you're dreading. Pick what suits you today.

Sometimes you'll fail. Good: it means you tried. Nudge says so plainly, never judges, and helps you try it differently next time.

**Better to be effective than right.**

It has to do all three of these, as one flow: empty your head, get given something, get moving. Noticing when you've drifted onto something else is wanted too, but later.

## The rules

1. **Guess first, then check.** It's easier to correct an error than to start on a blank page. Nudge makes its best guess at every part of each goal (the first action, what done looks like, size, due date, why it matters) and flags what it isn't sure of. Asking "is that right?" is fine. An empty question isn't, and nothing is blocked while it waits for an answer. It goes at the user's pace: they may not have the focus or the words yet, and Nudge may not have the full picture. No question cards and no energy check.
2. **A few focus cards, then the full list.** The main screen shows as many cards as fit comfortably: 5 on a computer, 3 on a phone, 2 on a very small screen. They run from a tiny quick win (put one fork in the drawer, not "empty the dishwasher") to the frog (the important thing being avoided), with steps in between. The cards are different levels on purpose: some days one tiny task gets the ball rolling, and some days it's the big one that counts. Anything due within a day comes before anything that isn't, if you gave the day yourself. If more is due than there are cards, urgent goals take every place, and one calm line by the cards says how many more there are ("2 more due today") and leads to the full list. Important things get the next places. Otherwise the mix of levels stays. Each card says three things at a glance: what it's about in big letters, how long it takes, and one short line with the way in, when it's due, or why it's there. If the first step doesn't say what it's for, the goal is the big lettering and the step is the way in. No two cards look the same unless the goals have the same name. Scroll past the cards to see everything.
3. **Failing is part of trying.** This is the heart of Nudge: people who never fail have never tried. Be direct about a miss (and plain and kind, with no jokes, when it's about danger, health, money trouble or loss, or when Nudge can't tell what it's about), record it, and when it's the right moment talk about what could be done differently next time. Every goal has a date. If you gave it that date and a quick task or a step isn't done by then, it fails by itself, unless you're in the middle of it, and you can start a fresh one from it. If the date was only Nudge's guess, nothing fails: it's quietly offered again with a new one, and after a few of those Nudge asks once if you still want it, about one thing a day at most (agreed while building #75, [ADR 14](adr/0014-after-something-fails.md)). A bigger job or a long-term goal never fails because a step did, and only you end it: when its date comes, Nudge asks if you still want it ([ADR 10](adr/0010-tasks-jobs-and-goals.md)). Coming back after time away never shows a pile of misses: one calm line offers them back, until you take them or let them go. Nothing rolls over forever. Every fail teaches something; only avoiding things teaches nothing. Always succeeding is as much of a warning sign as always failing: it means the goals are too easy. Nudge sizes goals so you usually succeed, but not always.
4. **Gentle nudges, never demands.** Nudge may notify before something fails. The wording is calm, there are no countdowns, and it's easy to ignore.
5. **Show progress you can't feel.** Looking back, Nudge shows what got done, what was tried, and how goals have grown, even when it didn't feel like progress at the time.
6. **Plain English everywhere.** Unchanged (see CONTEXT.md).
7. **Be a good listener.** Never interrupt someone who is getting things out of their head, however long the pause. They say when they're done, with a button or a trigger word. Then Nudge says what it understood, briefly, one thing at a time ([ADR 12](adr/0012-tip-it-out-then-check.md)). Catching a thought should take almost no effort: typing and transcription for now, and in time saying it out loud or one tap and talking. (Not built yet: today you can only type.)

8. **Not everything is a job.** If someone writes that they're in danger, being hurt or grieving, Nudge makes no goal of it, doesn't keep it, and says who they can talk to ([ADR 11](adr/0011-not-for-a-list.md)).

## Who it's for

The public: anyone who doesn't get on with traditional task lists or to-do apps and wants to try a different approach. People differ, and so does the same person from day to day, so don't assume one way of working suits everyone.

Today it's only used by the owner, across phone and desktop. ADR 8's privacy choices were made for that. Privacy has to be decided again before anyone else is invited in.

## How it's built, for now

An installable web app first (home-screen icon, offline, notifications), reusing the existing journal and sync. A real app-store app is the long-term aim.

## Not the goal

- A tool that gives only one step and then stops.
- Forms, wizards, question cards, or a hand of cards to answer.
- Streaks, scores, timers or countdowns.
