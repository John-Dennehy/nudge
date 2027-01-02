# 15. Putting the notes in order

**Status:** accepted

## Context

Nudge picks a few notes and the order they're in. Someone who can see that another order suits them better had no way to say so, and Nudge had no way to learn from it. Asking them to rank a list, or to choose between pairs, would be one more chore. Moving a paper note isn't.

## Decision

### Moving one

- **The notes themselves move.** There are no handles, and no mode to turn on first. The note follows the hand, the others make room as it passes, and it settles where it's dropped. With reduced motion it still follows the hand, and everything else is simply there.
- **A tap still starts it at once.** With a mouse, less than 8 pixels is a wobble and still a click. Once a note has been moved, letting go never starts it, even back in its own place.
- **A finger rests on a note for a quarter of a second to pick it up.** One that moves straight away is scrolling. On a phone the notes fill the screen and are stacked in the direction it scrolls, so a note that moved at the first touch would trap the page. Handles would avoid the wait, but they add something to every note, to aim at and to wonder about. A slow tap that never moves is still a tap.
- **Near the top or bottom of the screen the page comes along,** so every place can be reached with big text or a small screen.
- **Anything unexpected puts it back:** Escape, a second finger, the phone taking the touch away, turning the screen, or going to another app. If the note is done or removed on another device meanwhile, it goes, and the rest settle.
- **A note in hand is never cut off** while there's screen left, and never makes the page scroll sideways.
- **Only the look changes while one is in hand.** The real order follows as it's dropped. Moving the real one sooner would make the browser let go of it. So what's read out always matches what's seen once it's still.

### Without dragging

- **"Change the order"** is a quiet link under the notes. It gives each note two arrows, "Move earlier" and "Move later", so single taps do everything a drag can. It's for anyone who can't drag, and for a phone's screen reader, which keeps swipes for itself. At an end the arrow is faint but still there, or the keyboard would lose its place.
- **The arrow keys** move a note too, but only in "Change the order", where the screen says so. Anywhere else they scroll the page, as they do everywhere on the web, even just after a drag. The keyboard stays on whatever moved it.
- **A second tap within half a second only counts for the same note,** as another note has just slid under the finger. Slower than that, tapping the same spot swaps the two back and forth. That's what was asked for each time, so it's left alone.
- **Each move is read out politely,** such as "“Buy milk” is now 2 of 3."

### Keeping the order

- **A move is an event in the journal** ([ADR 5](0005-event-journal.md)), `arranged`: the note, the place it was in, and the order of all those on the screen. It works offline and syncs like anything else.
- **The newer order wins,** by when it was made and not by when it arrived. A phone that has been offline for days can't undo today's, and the same move twice changes nothing. Notes that only the older one had go after, even if that order turns up late. It's harmless, and dropping them would lose a choice. A move is always dated after the last one known, as a slow clock would otherwise make the note jump back.
- **Notes they've put in order keep their places on the screen until 5 the next morning.** Only something due within a day can take one. 5 and not midnight, so that nothing moves in front of someone who's up late. After that they can be swapped for others, and any two that do show together still keep their order.
- **New notes go after theirs.**
- **Anything due within a day goes first,** unless they've put it where it is since this morning. An older order was made before it was pressing.
- **"Not these" still swaps them all.** They asked for it.
- **A note keeps its colour when it's moved.** It's the same bit of paper.
- **There's no undo for a move.** Moving it back is the same thing, and just as quick, and a move that's been put back teaches nothing. A move also leaves the undo for something else alone, as it would be a shame to lose that by tidying.
- **A move the server won't take is dropped without a word.** Nothing they typed or did is missing, and it never holds up what comes after it.
- **A clock that was days ahead is a known gap.** A move made then is dated ahead. Once the clock is right, later moves on that device are dated just after it, so the server won't take those until that day comes. They still show on that device. Nothing else is held up.

### Learning from it

`src/core/leanings.ts` works it out from the journal each time. Nothing about the person is stored.
- **Every choice is "this rather than that":** the note they started out of those on the screen, or one they moved past another.
- **It counts three plain things:** shorter or longer, a phone call or not, a step of something bigger or a one-off.
- **It says nothing until there's enough:** six choices that differ in that one thing, about three different things or more. It looks at the last 40 at most, and one from a month ago counts half as much as one from today. So one drag changes only what was dragged.
- **The notes are dealt first as if nothing had been learned.** All learning can do then is swap an everyday note for another, in the same place (`src/core/suiting.ts`). So what it mustn't touch is safe because it's never swapped, with nowhere else to check.
- **It never swaps:** anything due within a day, anything with a day they gave, the frog, a second try or something they've come back to, a note they've put in order today, or anything that isn't `usual` after it fails ([ADR 14](0014-after-something-fails.md)). So there's one meaning of "everyday" in the app. It needs Nudge to know the whole phrase and not only each word, as "take my last one" and "order my repeat" are made of nothing but everyday words. Medicine, loss, and a name Nudge doesn't know are all left alone. So is "ring the bank", which could be about anything. Doing less is safe. Learning that someone avoids things would be a bad reason to help them avoid one. Nor does it swap if that would shift any of the others.
- **It's small.** The two change places in the line of what's offered next, at most four places apart, and each only once. How far depends on how much better it suits them, so a weak leaning changes nothing. The quick win is only swapped for one just as small. Nothing is taken out, so "Not these" still gets to everything.
- **Often it changes nothing,** and that's fine. Small things come first already, and only calls to everyday people and places, such as the garage or Mum, count as everyday. On 60 made-up lists of about ten things, a middling lean towards calls changed 22% of hands of three notes and 3% of hands of five.
- **It only learns from those same everyday things,** and not from starting or moving something due within a day, which had to be done then.
- **Moves count from the next morning,** and only where the note ended up that day. So the notes never shuffle because of what they've just done to them, and trying a few places isn't several choices.
- **"Not these" isn't a dislike,** and a start that was put back isn't a choice.
- **The only thing it says** is one line on their progress page, such as "Going by what you’ve picked lately, phone calls come up a bit sooner." It's only there while learning is changing the notes on that screen, in the way the line says. It's about the notes, never about them.

### Keeping it quick

- **What a name means is remembered by its words** (`src/core/remember.ts`), and never by goal. Every change makes the goals afresh, so reading each name for danger or for its tone would otherwise happen again with every tap. It keeps the latest thousand, and the answer is always the one reading it again would give.
- **The notes are only worked out while they're on the screen,** and the saved list is only read again once it has changed.

## What we didn't do

- **The time of day or energy.** The journal doesn't keep where in the world someone is, and Nudge no longer asks about energy. A guess from those would be made up.
- **Starts from before this.** Nobody noted what else was on the screen, so there's nothing to compare.
- **A drag library.** The browser's own pointer events do all of this. Ours adds under 3 kB to download, so it isn't loaded separately either: the first press would come before it was there.
- **A line showing where it would land.** The others making room shows that.

## Consequences

- Versions before this skip `arranged` and the extra list on a start, and everything else in the journal reads the same to them.
- What's offered can differ between two people with the same list, and for one person from one month to the next. The line on the progress page says so while it does.
- Chromium gives tests real touches. WebKit doesn't, so holding and scrolling on an iPhone needs trying on a real one.
