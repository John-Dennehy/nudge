# 13. One screen to do it on, and one undo

**Status:** accepted

## Context

A picked note grew into a panel at the top of a busy page, with six facts about it and three buttons of much the same weight. Starting is the hard part, and none of that helped. A slip, such as Done for the wrong thing, couldn't be undone, and "All done", "Remove" and a change into a quick task also took open steps with them without a word.

## Decision

- **What's being done fills the screen,** in the colour of its note: how to begin, when to stop, and little else. There's no clock, and no minutes, day or reason either, as by then they've chosen.
- **Help to begin only comes from what Nudge knows** (`src/core/begin.ts`): the smallest first movement or, for a call, something to say, in their own words where those read well. It shows only when it's clearly right, as no help is better than a wrong line to read out. So there's nothing to say for hard news, for someone Nudge can't place, or for a helpline, and a number that isn't clearly a UK one gets no button. A number, address or link is only ever one they typed. The guesses at how to start and when it's done follow the same rule, wherever they show: they only come from a whole phrase in `src/core/taskHelp.ts`, what to do and what to do it to. "Drop the parcel off" and "Drop the kids at school" begin alike, and it once said "Put it in a bag by the door" for both. How long something takes can still go by its first word, as a rough size does no harm. A wrong guess that was saved before this stays as it was saved, and isn't shown here. What they wrote themselves always is. `src/core/__tests__/helpPhrases.ts` lists what shows for each kind of phrase, and what doesn't.
- **"Not this time" isn't a failure.** It goes back with the rest in one tap, and one small line says no harm's done. Saying it failed is a smaller button, and leads to a screen of its own ([ADR 14](0014-after-something-fails.md)).
- **Nothing fails while it's being done.** If its day passes meanwhile, it carries on. Put back after that, it gets a fresh guessed day, as it would otherwise fail a minute later.
- **Nudge opens where they left off,** even days later, and "Not this time" is the way out. Something that's started elsewhere while this is open never takes the screen: the notes say what they're in the middle of. If another device finishes or swaps it, this one goes back to the notes and says what happened, as things are now: news of something done goes if that's undone there.
- **Questions wait to be asked.** "Is that all of it?" and "How did it go?" are quiet links. "Is that all" also shows after a job's step that they'd done before, as Nudge then has nothing new to suggest. What failed has its own screens ([ADR 14](0014-after-something-fails.md)).
- **Back is always the notes,** from doing and from everything after it, and what's being done stays as it was.

### Undo

- **One undo, for the last slip:** done, failed, all done, taken off, or made into a quick task. It gives back what was there, with its steps, day, guesses and place, and anything half typed about it.
- **It lasts until they do something else, and for an hour at most.** A slip is noticed at once, so there's no timer to race. An offer from this morning would only be a puzzle, and the longer it stays, the more could have changed since. It survives a reload or a close, and still goes back to where they were if that was checking.
- **Nothing newer is ever undone with it.** If the thing itself has changed since on another device or tab, or the bigger thing it was for is finished, it stays as it is, and they're told. That holds for an undo made offline too, once there's a connection. If only the next step that Nudge brought up has changed, that step stays as well.
- **What comes back is a copy.** The version before ADR 10 can't reopen anything, and a tab may still be open on it. It arrives in an ordinary `dumped` event, which also says what it gives back and what has to be unchanged for that.
- **It goes in whole or not at all.** That one event decides all of it, the same way on every device and in whatever order changes arrive. The events after it only bring older versions along. `undoDevices.test.ts` tries it with two devices doing things at random.
- **An undo that can't go in never loses what they typed.** If the thing is still off the list, it's offered in the box for words that lost their place ([ADR 10](0010-tasks-jobs-and-goals.md)): "can go back on your list, with this". One tap adds it again with everything they'd said about it and the step they'd named. A step that's been done since stays a result and isn't in there, so nothing counts twice. It's still offered after a reload, and worrying words are never part of it.
- It's worked out from the journal (`src/core/undo.ts`): what was there before those changes, compared with after. So the same rules cover every kind of slip.

## Consequences

- This changes [ADR 1](0001-failure-is-feedback.md) for the one thing being done, and replaces the "Forget this one" undo in [ADR 12](0012-tip-it-out-then-check.md).
- Something can stay started for a long time. It's the first thing they see, so it isn't lost.
- Only the last slip can be undone, not the one before it.
- If an older version is open elsewhere, it shows what was undone as taken off, beside the copy.
