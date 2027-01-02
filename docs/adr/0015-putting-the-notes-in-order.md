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
- **Only the look changes while one is in hand.** The real order follows as it's dropped. Moving the real one sooner would make the browser let go of it. So what's read out always matches what's seen once it's still.

### Without dragging

- **The arrow keys** move the note the keyboard is on, and the keyboard stays on it.
- **"Change the order"** is a quiet link under the notes. It gives each note two arrows, so single taps do everything a drag can. It's for anyone who can't drag, and for a phone's screen reader, which keeps swipes for itself. At an end the arrow is faint but still there, or the keyboard would lose its place.
- **A second tap within half a second only counts for the same note,** as another note has just slid under the finger.
- **Each move is read out politely,** such as "“Buy milk” is now 2 of 3."

### Keeping the order

- **A move is an event in the journal** ([ADR 5](0005-event-journal.md)), `arranged`: the note, the place it was in, and the order of all those on the screen. It works offline and syncs like anything else.
- **The newer order wins,** by when it was made and not by when it arrived. A phone that has been offline for days can't undo today's, and the same move twice changes nothing. Notes that only the older one had go after. A move is always dated after the last one known, as a slow clock would otherwise make the note jump back.
- **Notes they've put in order keep their places on the screen until 5 the next morning.** Only something due within a day can take one. 5 and not midnight, so that nothing moves in front of someone who's up late. After that they can be swapped for others, and any two that do show together still keep their order.
- **New notes go after theirs,** unless one is due within a day, which goes first. That never undoes a choice, as they hadn't seen it.
- **"Not these" still swaps them all.** They asked for it.
- **A note keeps its colour when it's moved.** It's the same bit of paper.
- **There's no undo for a move.** Moving it back is the same thing, and just as quick, and a move that's been put back teaches nothing. A move also leaves the undo for something else alone, as it would be a shame to lose that by tidying.
- **A move the server won't take is dropped without a word.** Nothing they typed or did is missing, and it never holds up what comes after it.

### Learning from it

`src/core/leanings.ts` works it out from the journal each time. Nothing about the person is stored.

- **Every choice is "this rather than that":** the note they started out of those on the screen, or one they moved past another.
- **It counts three plain things:** shorter or longer, a phone call or not, a step of something bigger or a one-off.
- **It says nothing until there's enough:** six choices that differ in that one thing, about three different things or more. It looks at the last 40 at most, and one from a month ago counts half as much as one from today. So one drag changes only what was dragged.
- **It's small.** Among what would be offered next it can move something four places at most, and it can pick another quick win of the same size. It looks no further than 12 down, and never takes anything out, so "Not these" still gets to everything.
- **It never touches:** anything with a day they gave, anything due within a day, or the frog. Learning that someone avoids things would be a bad reason to help them avoid one.
- **It only learns from, and only moves, everyday things,** where Nudge knows every word ([ADR 14](0014-after-something-fails.md)). Anything about danger, loss or illness, or that Nudge can't be sure of, keeps exactly the place it had.
- **Moves count from the next morning,** and only where the note ended up that day. So the notes never shuffle because of what they've just done to them, and trying a few places isn't several choices.
- **"Not these" isn't a dislike,** and a start that was put back isn't a choice.
- **The only thing it says** is one line with what they've learned, on their progress page: "Going by what you’ve picked lately, shorter things come up a bit sooner." It's about the notes and what changes, never about them.

## What we didn't do

- **The time of day or energy.** The journal doesn't keep where in the world someone is, and Nudge no longer asks about energy. A guess from those would be made up.
- **Starts from before this.** Nobody noted what else was on the screen, so there's nothing to compare.
- **A drag library.** The browser's own pointer events do all of this. Ours adds under 3 kB to download, so it isn't loaded separately either: the first press would come before it was there.
- **A line showing where it would land.** The others making room shows that.

## Consequences

- Versions before this skip `arranged` and the extra list on a start, and everything else in the journal reads the same to them.
- What's offered can differ between two people with the same list, and for one person from one month to the next. The line on the progress page says so when it does.
- Chromium gives tests real touches. WebKit doesn't, so holding and scrolling on an iPhone needs trying on a real one.
