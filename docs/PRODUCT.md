# What Nudge is for

Written December 2026 from the owner's own answers. **This file wins over older ADRs, CONTEXT.md and agent notes.** If something here clashes with them, follow this file and update the older one. Work is tracked in [#32](https://github.com/John-Dennehy/nudge/issues/32).

## The problem

Too many possible things, and no idea which to do first. That freezes you.

## What Nudge is

A calm replacement for the to-do list on your phone. It holds everything you need to do as small SMART goals, and when you open it, it quietly offers a few things to focus on. You never have to fill anything in.

## The rules

1. **Never quiz the user.** Nudge guesses every part of each goal (the first action, what done looks like, size, due date, why it matters). The user can tap to change any part but never has to. No question cards and no energy check.
2. **A few focus cards, then the full list.** The main screen shows 3 to 5 cards, from a tiny quick win (put one fork in the drawer, not "empty the dishwasher") to the frog (the important thing being avoided), with steps in between. Anything urgent or important is always shown. Each card shows the key details at a glance: urgency, how much it matters, whether other things are waiting on it, and why it's there. Scroll past the cards to see everything.
3. **Failing is part of trying.** Every goal has a date. If it isn't done by then, it fails by itself, and you can start a fresh goal from it. Nothing rolls over forever. Every fail teaches something; only avoiding things teaches nothing. Always succeeding is as much of a warning sign as always failing: it means the goals are too easy. Nudge sizes goals so you usually succeed, but not always.
4. **Gentle nudges, never demands.** Nudge may notify before something fails. The wording is calm, there are no countdowns, and it's easy to ignore.
5. **Show progress you can't feel.** Looking back, Nudge shows what got done, what was tried, and how goals have grown, even when it didn't feel like progress at the time.
6. **Plain English everywhere.** Unchanged (see CONTEXT.md).

## Who it's for

The owner first, as a personal tool, across phone and desktop. No marketing pages, public sign-up or pricing until the owner decides to share it; privacy gets decided again at that point (ADR 8).

## How it's built, for now

An installable web app first (home-screen icon, offline, notifications), reusing the existing journal and sync. A real app-store app is the long-term aim.

## Not the goal

- A tool that gives only one step and then stops.
- A product pitched at strangers, with interviews or market tests.
- Forms, wizards, question cards, or a hand of cards to answer.
- Streaks, scores, timers or countdowns.
