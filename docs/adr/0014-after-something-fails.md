# 14. After something fails

**Status:** accepted

## Context

Saying something failed led to a form: was it a reasonable goal, did you feel overwhelmed. It asked someone to explain themselves at the worst moment, and did little with the answers. What failed while they were away, a step that didn't work, something half done and a lost connection could each put a box above the notes, up to six at once. And a day that Nudge had only guessed could fail something nobody had promised to do by then.

## Decision

### What Nudge says

- **It fills the screen, and is plain:** "That one failed.", which go it was, and one different way to try. Three ways on: try that, it was something else, or let it go. Nobody has to answer: Back leaves it for later.
- **Which go it was is a true count** of the results of the same thing, and "You tried" is only said if it was started. What was undone never counts.
- **A guess only goes by what Nudge knows** (`src/core/afterFailing.ts`): what they said got in the way last time, whether it was started, that it's a call, how often it was put back, and its size against what they've finished here. With none of those it says "I can't tell why, and that's fine." It's always called a guess.
- **Another way has to suit the whole name** (`src/core/otherWays.ts`), by the rule in [ADR 13](0013-doing-it-and-undo.md). "Ring the garage" can be a message. "Drop the kids at school" can't be "just a few minutes of it". It's never one that has failed before, counting every go since it had its first name. The ways come from the phrases in `src/core/taskHelp.ts`, so what gets help to begin nearly always gets another way too: less of it, another time or place, company, music, or another route (`src/core/waysOn.ts`). Without a good idea, they choose. `src/core/__tests__/everydayTasks.ts` is a permanent table of everyday tasks that should get one, and of things that never may.
- **A message in place of a call is only for a short list** of people and everyday places (`canBeMessaged` in `src/core/reaching.ts`).
- **Anything about danger, health or money trouble is urgent** (`src/core/tone.ts`), and so is a call to anyone Nudge doesn't know, as it could be a helpline. It's said plainly, with no guess, no other way, no count and no torn note. Any number they typed is one tap away, and "Try again now" is the main button.
- **Loss and illness are gentle,** pets included, with no guess and no torn note, and "Keep it for another day" is the main button. The name, what they said about it, and the bigger thing it's for all count. When unsure it's a plain screen: that's never wrong. `src/core/__tests__/tonePhrases.ts` is the table.
- **A step is shown with what it's for,** as its own name says little.
- **"Make it smaller" is only offered for what's known to come in parts.** Not the school run, tablets, or a call.
- **"What got in the way?" is one tap, and does something.** Too big makes it smaller, or offers another way if it doesn't come in parts. Too tired and Got distracted put it back for another day. Don't want to lets it go. Their own words are there for whoever wants them.
- **Letting go of a step never ends what it was for.** That gets another step.
- **One undo takes back all of it,** the failure and what was said about it, as they're one slip. Words they'd typed about why go back in the box, in case it fails again.
- **The new try counts as part of that slip.** If it's been done, started, changed or removed anywhere since, the undo is refused, and says so. It's checked again when the undo is saved, so one made offline behaves the same. This is the rule in [ADR 13](0013-doing-it-and-undo.md).
- **What an undo says is what happened:** whether the day is a new guess, and how many of several came back.

### Days that were only a guess

- **They never fail anything.** When one goes by, the thing quietly gets a new guessed day, with more room each time. After three of those Nudge asks "Still want this?" once. Until it's answered, nothing else happens to it. It asks about one thing a day at most, and "Not now" is an answer.
- **A day the person gave, picked or changed still fails.** So does a day saved before [ADR 10](0010-tasks-jobs-and-goals.md), as nobody noted which of those were guesses.
- **Nudge only moves a day of its own.** The change says so (`ifGuess`), and is refused if the person has picked a day meanwhile, whatever order the two arrive in.
- **A new day is an ordinary change in the journal,** dated by the device that noticed. Two devices that both notice end up with one, and a count of how many have gone is worked out from the journal.

### One thing above the notes

There's only ever one, so that the question and the first note are on a phone's first screen. In this order (`src/core/aboveNotes.ts`):
1. Words that couldn't be saved. Nothing ever hides this. Once they've said "OK, got it" it's one quiet line, and number 2 shows with it, as those words are nowhere else. It's the only time there are two.
2. Words that lost their place when two devices crossed.
3. News of what happened elsewhere.
4. What came of what they just said about a failure, with its undo.
5. Something they're in the middle of.
6. No connection. The header says so too.
7. What failed while they were away: one line, however many there are. Words about it that they never finished come first, and say that's what they are.
8. "Still want this?"

Something they're in the middle of, and the undo, move below the notes when something else comes first. The rest wait their turn. When only a few words fit across the screen, as with text at 200% on a small phone, 7 and 8 come after the notes.

## Consequences

- This replaces the questions after a failure in [ADR 1](0001-failure-is-feedback.md). Answers saved before still open, and still count.
- The reason and the way tried are extra, optional parts of the saved answer. Versions before this skip them.
- An older version still fails things on a guessed day, if it's the one that's open when the day goes by. Nobody can tell that from a real one afterwards, so it's treated as one.
- Anything Nudge doesn't know gets no other way, which is better than a silly idea. Some everyday things get the plain screen because a word in them could be serious. That's the safe way round.
- "Not now" on the line about what failed lasts for the day, on that device.
