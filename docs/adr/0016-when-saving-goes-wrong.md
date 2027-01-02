# 16. When saving goes wrong

**Status:** accepted

## Context

Nothing someone typed may be lost, and Nudge should sort itself out without bothering them. Both mostly held ([ADR 5](0005-event-journal.md)), but not always. Opened while the server was failing, it waited for a reload. Anything refused said only that it "couldn't be saved". A goal the server would never take was sent at every visit, even after it was taken off the list. Two tabs could add the same thing back twice.

## Decision

- **It tries again by itself,** for loading as well as saving (`src/lib/tryingAgain.ts`). First after 10 seconds, then less and less often, up to every two minutes, and not every browser at the same moment. A new connection, another tab getting through or someone looking at Nudge again are signs that the server may be back, so it then asks within three seconds, or as soon as a try that's still hanging has failed.
- **The server says which change it refused, and why,** in the four ways that make a difference to the person (`src/core/refusals.ts`): the clock was ahead, the list is full, it's too big, or it doesn't fit. Each has its own words and something they can do. A later change to the same goal waits behind a refused one, and shares its reason. If one reason isn't true of everything refused, none is given. A server or tab from before this has no reasons, and both still work with the new ones.
- **What only has a date that's still to come saves by itself then.** There's nothing to press, so no "Try again".
- **The order of the notes never waits for a date** (`withRealDates` in `src/core/arranging.ts`). A move from a clock that was ahead gets a real date before it's saved. Nobody can tell when it was really made, only which order it changed. If that's still the newest one saved, the move counts as made now. If another has been saved since, that one stays the newer. So nothing has a date to come, and no device overrules another for days.
- **Other changes from a fast clock keep their dates.** The days in them were worked out from that clock, so a new date alone would make them wrong in a less obvious way.
- **A goal that never saved is let go once it's off the list** (`src/core/neverSaved.ts`), in every tab, after the hour in which that can be undone. Only if nothing else would change with it. Anything that was done stays, as that's a result.
- **Adding something back has the same ids wherever it's pressed** (`src/core/addedAgain.ts`), made from what's added. Two tabs then make the very same change, and the second finds it there. It also remembers what it was before, so that steps done for that are never suggested again. It never writes onto something else that only has the same name, as that could take newer words, or be another thing altogether. It's added as a second one, and the box says so first. Two are easy to see and put right; lost words aren't.
- **Nothing is replaced unseen.** If the thing itself is still on the list, the box shows what it says now next to what would replace it, and anything another kind of thing would have no place for.
- **Only what came after this browser's last saved change can have crossed with it** (`mend` in `src/lib/unsaved.ts`). The server takes a save only from someone who has all of the list so far, so whoever made that one has put right everything before it. This holds for a browser with no saved list yet. A tab that takes the copy another one stored leaves it as it is, unless it has a change of its own that there was no room to store. So no tab undoes what another has changed since.
- **With storage full, what couldn't be stored is kept on the page,** and stored within a minute of there being room.

## Consequences

- After a long time away, the server can be back for up to two minutes before Nudge knows, if nobody is looking.
- New parts of events (`againOf`, `after`) are left out by older versions, which then work as they did.
- While a clock is days ahead, things on that device can run out of time early. They still show as that there, and it isn't saved until that day comes.
- Something typed while storage is full and the server can't be reached is only on that page. If it's closed before either comes back, it's gone. There's nowhere else to put it.
- `addingBack.test.tsx` tries random changes on two devices, with the box's buttons pressed, and with storage filling up, and counts what goes missing. `serverTrouble.test.ts` tries two tabs with a server that fails, loses its answers and refuses things at random, and `renamedDevices.test.ts` two devices that change the same things.
