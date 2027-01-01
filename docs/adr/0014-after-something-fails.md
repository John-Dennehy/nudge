# 14. After something fails

**Status:** accepted

## Context

Saying something failed led to a form: was it a reasonable goal, did you feel overwhelmed. It asked someone to explain themselves at the worst moment, and did little with the answers. What failed while they were away, a step that didn't work, something half done and a lost connection could each put a box above the notes, up to six at once. And a day that Nudge had only guessed could fail something nobody had promised to do by then.

## Decision

### What Nudge says

- **It fills the screen, and is plain:** "That one failed.", which go it was, and one different way to try. Three ways on: try that, it was something else, or let it go. Nobody has to answer: Back leaves it for later.
- **Which go it was is a true count** of the results of the same thing, and "You tried" is only said if it was started. What was undone never counts.
- **A guess only goes by what Nudge knows** (`src/core/afterFailing.ts`): what they said got in the way last time, whether it was started, that it's a call, how often it was put back, and its size against what they've finished here. With none of those it says "I can't tell why, and that's fine." It's always called a guess.
- **Another way has to suit the whole name** (`src/core/otherWays.ts`), by the rule in [ADR 13](0013-doing-it-and-undo.md). "Ring the garage" can be a message. "Drop the kids at school" can't be "just a few minutes of it". It's never one that has failed before. Without a good idea, they choose: smaller, or the same again. `src/core/__tests__/failPhrases.ts` lists what's offered for each kind of phrase, and what isn't.
- **Hard things get gentler words,** no guess, and no torn note.
- **"What got in the way?" is one tap, and does something.** Too big makes it smaller. Too tired and Got distracted put it back for another day. Don't want to lets it go. Their own words are there for whoever wants them.
- **Letting go of a step never ends what it was for.** That gets another step.
- **One undo takes back all of it,** the failure and what was said about it, as they're one slip.

### Days that were only a guess

- **They never fail anything.** When one goes by, the thing quietly gets a new guessed day, with more room each time. After three of those Nudge asks "Still want this?" once. Until it's answered, nothing else happens to it.
- **A day the person gave, picked or changed still fails.** So does a day saved before [ADR 10](0010-tasks-jobs-and-goals.md), as nobody noted which of those were guesses.
- **A new day is an ordinary change in the journal,** dated by the device that noticed. Two devices that both notice end up with one, and a count of how many have gone is worked out from the journal.

### One thing above the notes

There's only ever one, so that the question and the first note are on a phone's first screen. In this order (`src/core/aboveNotes.ts`):

1. Words that couldn't be saved. Nothing ever hides this.
2. Words that lost their place when two devices crossed.
3. News of what happened elsewhere.
4. What came of what they just said about a failure, with its undo.
5. Something they're in the middle of.
6. No connection. The header says so too.
7. What failed while they were away: one line, however many there are.
8. "Still want this?"

Something they're in the middle of, and the undo, move below the notes when something else comes first. The rest wait their turn.

## Consequences

- This replaces the questions after a failure in [ADR 1](0001-failure-is-feedback.md). Answers saved before still open, and still count.
- The reason and the way tried are extra, optional parts of the saved answer. Versions before this skip them.
- An older version still fails things on a guessed day, if it's the one that's open when the day goes by. Nobody can tell that from a real one afterwards, so it's treated as one.
- The lists of phrases are short. Plenty of things get "I can't tell why", which is better than a silly idea.
- "Not now" on the line about what failed lasts for the day, on that device.
