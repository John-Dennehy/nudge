# 13. One screen to do it on, and one undo

**Status:** accepted

## Context

A picked note grew into a panel at the top of a busy page, with six facts about it and three buttons of much the same weight. Starting is the hard part, and none of that helped. A slip, such as Done for the wrong thing, couldn't be undone, and "All done", "Remove" and a change into a quick task also took open steps with them without a word.

## Decision

- **What's being done fills the screen,** in the colour of its note: how to begin, when to stop, and little else. There's no clock, and no minutes, day or reason either, as by then they've chosen.
- **Help to begin only comes from what Nudge knows** (`src/core/begin.ts`): the smallest first movement or, for a call, something to say, in their own words where those read well. A number, address or link is only ever one they typed.
- **"Not this time" isn't a failure.** It goes back with the rest in one tap. Saying it failed is a smaller button, until that has a screen of its own ([#70](https://github.com/John-Dennehy/nudge/issues/70)).
- **Nothing fails while it's being done.** If its day passes meanwhile, it carries on. Put back after that, it gets a fresh guessed day, as it would otherwise fail a minute later.
- **Nudge opens where they left off,** even days later, and "Not this time" is the way out. Something that's started elsewhere while this is open never takes the screen: the notes say what they're in the middle of. If another device finishes or swaps it, this one goes back to the notes and says what happened.
- **Questions wait to be asked.** "Is that all of it?" and "How did it go?" are quiet links. "Is that all" also shows after a job's step that they'd done before, as Nudge then has nothing new to suggest. Only a miss brings its questions up by itself, until #70.
- **Back is always the notes,** from doing and from everything after it, and what's being done stays as it was.

### Undo

- **One undo, for the last slip:** done, failed, all done, taken off, or made into a quick task. It gives back what was there, with its steps, day, guesses and place, and anything half typed about it.
- **It lasts until they do something else, and for an hour at most.** A slip is noticed at once, so there's no timer to race. An offer from this morning would only be a puzzle, and the longer it stays, the more could have changed since. It survives a reload or a close.
- **Nothing newer is ever undone with it.** If the thing itself has changed since on another device or tab, it stays as it is, and they're told. That holds for an undo made offline too, once there's a connection. If only the next step that Nudge brought up has changed, that step stays as well.
- **What comes back is a copy.** The version before ADR 10 can't reopen anything, and a tab may still be open on it. An `undone` event says which copy carries on from what, and that what was undone never counted. Older versions take no notice of it.
- It's worked out from the journal (`src/core/undo.ts`): what was there before those changes, compared with after. So the same rules cover every kind of slip.

## Consequences

- This changes [ADR 1](0001-failure-is-feedback.md) for the one thing being done, and replaces the "Forget this one" undo in [ADR 12](0012-tip-it-out-then-check.md).
- Something can stay started for a long time. It's the first thing they see, so it isn't lost.
- Only the last slip can be undone, not the one before it.
- If an older version is open elsewhere, it shows what was undone as taken off, beside the copy.
