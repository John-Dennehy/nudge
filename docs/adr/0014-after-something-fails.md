# 14. After something fails

**Status:** accepted

## Context

Saying something failed led to a form: was it a reasonable goal, did you feel overwhelmed. It asked someone to explain themselves at the worst moment, and did little with the answers. What failed while they were away, a step that didn't work, something half done and a lost connection could each put a box above the notes, up to six at once. And a day that Nudge had only guessed could fail something nobody had promised to do by then.

## Decision

### What Nudge says

- **It fills the screen, and is plain:** "That one failed.", which go it was, and one different way to try. Three ways on: try that, it was something else, or let it go. Nobody has to answer: Back leaves it for later.
- **Which go it was is a true count** of the results of the same thing, and "You tried" is only said if it was started. What was undone never counts.
- **A guess only goes by what Nudge knows** (`src/core/afterFailing.ts`): what they said got in the way last time, whether it was started, that it's a call, how often it was put back, and its size against what they've finished here. With none of those it says "I can't tell why, and that's fine." It's always called a guess.
- **Not knowing is the usual case, and it's safe.** There are four ways to speak about it (`src/core/tone.ts`), and anything Nudge can't place gets the middle one:
  - **Everyday:** Nudge knows how it's put and every word of it, and nothing else they typed is worrying. Only this gets "Good. You tried.", the torn note and a guess.
  - **Not sure, which is most things:** "That one failed.", which go it was, and "It happens." The note is whole and a little tilted. It has to be right for both "quit the gym" and "take my sertraline", so it's never jokey and never grave. Its only guess is what they said last time.
  - **Urgent:** clear words for danger, health or money trouble. "Try again now" is the main button.
  - **Loss and illness:** clear words, pets included. Gentle, with "Keep it for another day", and it beats everything else.
- **It goes by what Nudge knows, not by a list of worrying words.** `src/core/ordinary.ts` has the everyday words. One that isn't there, such as a medicine, a helpline or a name, can never be taken for an everyday thing. So a word missing from any list costs little. Some everyday words are also something to take, or a health check: "take my tablet", "order my iron", "check my sugar". `src/core/medicine.ts` has those, and none of them is `usual` unless it's said in a way that only fits the everyday meaning, such as "charge my tablet" or "iron the shirts". Others are everyday words for what can be one of the hardest things there is: "sign the papers", "pack a bag", "tell my wife". `src/core/couldBeHeavy.ts` has the rules for those, and none of them is `usual` unless something else in it says that it's light ("pack a bag for the gym"). Learning goes by `usual` too ([ADR 15](0015-putting-the-notes-in-order.md)). `src/core/clearWords.ts` only has words that are sad or urgent by themselves.
- **Around other people's things, being light has to be earned** (`src/core/theirThings.ts`). When what's handled is somebody else's, or a baby's, a wedding's or a pet's, it's never `usual`, and has no first step, no "Done when" and no other way. "Take out one thing you don't need" is a dreadful thing to say about Dad's wardrobe. It doesn't matter what the verb is, so one nobody thought of can't be the one that hurts. Only something clearly everyday makes it light: school, a birthday, a party, the litter tray, or a verb such as "buy", "feed" or "wrap". Anything for "the service", and one person's anniversary, never is. This costs some help with "water Mum's plants", and that's the right way round. `theirThings.test.ts` tries every way to handle something with every kind of thing, with either apostrophe and with none ("mums clothes"). Deleting "our photos" has nothing suggested either.
- **Looking after someone who's here is the exception, for the way in only.** "Feed the baby", "make the kids' tea" and "clean the hamster cage" have a plain first step, as whole phrases in `taskHelp.ts`. Each has to be all right to read on the worst day too. The failing screen doesn't know them, so it stays plain.
- **Nudge never coaches anyone off a medicine** (`src/core/medicine.ts`). Stopping, starting or changing one is a quick task with nothing suggested, by Nudge or the AI. Stopping or changing how much is `unsure` even for one that can't wait, as "Try again now" is right for taking insulin and wrong for stopping it. The list of names can never be complete, so "stop taking" or "come off" anything Nudge doesn't know is treated as a medicine. Smoking and drinking keep their NHS help, however the sentence goes on. Drinking less tea or cola doesn't get it, as it's the help for alcohol.
- **It goes by the words as they were typed.** "Book the vet to come and put Bella to sleep" is called "Book the vet to come" on the list, and the rest still counts, until they give it a name of their own. So do the reasons they gave and the bigger thing it's for.
- **Anything Nudge isn't sure of** has "Try again now", unless it has a better idea, as it could be a medicine that shouldn't wait. "Same again, another day" is under it. A call or message always has it, and the number they typed one tap away. A message in place of a call is only for everyday people and places, when every word of it is an everyday one.
- **Another way has to suit the whole name** (`src/core/otherWays.ts`), by the rule in [ADR 13](0013-doing-it-and-undo.md): less of it, another time or place, company, music, or another route (`src/core/waysOn.ts`). "Ring the garage" can be a message. "Drop the kids at school" can't be "just a few minutes of it". Every word has to be known, apart from someone's name where only a name could go ("pay Jo back"). It's never one that has failed before. An honest "I can't tell why" beats a silly idea, so there's no target for how many get one.
- **For a step, it's another way to do what the step is for.** The next step on the list is never offered as one, as those can be far too general. "Same again" brings back the same step.
- **Phrases are looked up by their first word** (`src/core/phrases.ts`), and lists of names by the whole name. One pattern with every phrase and every name in it means the same, but a phone needs seconds to get it ready, so someone's first go froze. A pattern is only made once its plain words are found (`src/core/writeOut.ts`), and `phrases.test.ts` limits how big the patterns for one phrase can get.
- **The tables are permanent:** `tonePhrases.ts`, `everydayTasks.ts`, and `hundredPhrases.ts`, a hundred phrases written after the rules were finished, and `freshPhrases.ts`, about 300 more for the way in, all in `src/core/__tests__`.
- **A step is shown with what it's for,** as its own name says little.
- **"Make it smaller" is only offered for what's known to come in parts.** Not the school run, tablets, or a call.
- **"What got in the way?" is one tap, and does something.** Too big makes it smaller, or offers another way if it doesn't come in parts. Too tired and Got distracted put it back for another day. Don't want to lets it go. Their own words are there for whoever wants them.
- **Letting go of a step never ends what it was for.** That gets another step.
- **One undo takes back all of it,** the failure and what was said about it, as they're one slip. Words they'd typed about why go back in the box, in case it fails again.
- **The new try counts as part of that slip.** If it's been done, started, changed or removed anywhere since, the undo is refused, and says so. It's checked again when the undo is saved, so one made offline behaves the same. This is the rule in [ADR 13](0013-doing-it-and-undo.md).
- **What an undo says is what happened:** whether the day is a new guess, and how many of several came back.

### Days that were only a guess

- **They never fail anything.** When one goes by, the thing quietly gets a new guessed day, with more room each time. After three of those Nudge asks "Still want this?" once. Until it's answered, nothing else happens to it. It asks about one thing a day at most, and "Not now" is an answer.
- **A day the person gave, picked or changed still fails,** unless they've started it and it's on the screen when the day goes by. "Not this time" then puts it back with a new day that Nudge guesses, as the one they picked has gone. A day saved before [ADR 10](0010-tasks-jobs-and-goals.md) counts as theirs, as nobody noted which were guesses.
- **Nudge never moves a day they picked while it's still ahead, or while nothing has been started.** The change says so (`ifGuess`), and is refused if the person has picked a day meanwhile, whatever order the two arrive in.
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
- Plenty of everyday things get the middle screen with no other way, because there's a name or a word in them that Nudge doesn't know. That's the safe way round.
- Everything in a sentence joined by "and" counts together, so "ring the garage and order the funeral flowers" is gentle about both.
- "Not now" on the line about what failed lasts for the day, on that device.
