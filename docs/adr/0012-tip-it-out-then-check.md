# 12. Tip it out, then check one thing at a time

Status: proposed (1 January 2027, [#68](https://github.com/John-Dennehy/nudge/issues/68)).

## Context

The box for new thoughts sat between the notes and the list, and nobody was told what Nudge had made of their words. It has to listen without interrupting, then say what it understood, at the person's pace.

## Decision

- **Three screens: the box, checking, and home.** Each has one thing going on. An empty list opens on the box.
- **Nothing changes while someone types,** however long they pause. Words are only read once they press "I'm done".
- **Everything is on the list before checking starts.** Checking turns guesses into the person's own, so stopping at any point loses nothing, and what's left works as it is. Nothing brings it up again. A quiet link in the full list goes back to it.
- **A yes covers what was in view.** What done looks like and why it matters are one tap away, and stay guesses unless they were open. If something changed on another device while they looked, the yes waits until they've seen that.
- **Long lists stay short.** Up to three things get a screen each. With more, only the ones Nudge is least sure of do (five at most), and the rest share one last screen with one yes.
- **Questions from before ADR 9 are gone.** Nudge fills in what those goals were still being asked. "Is that all of it?" stays, as only the person knows.

### Words that are half typed

- They're kept in this browser only (`src/lib/keptHere.ts`), and go once they're added or dropped. Each open tab keeps its own, and the next tab takes over what a closed one left.
- **Words the help panel would hold back are never stored** ([ADR 11](0011-not-for-a-list.md)). The same rules decide it as for "I'm done". They stay on the screen, but a reload loses them. Losing a few words is better than leaving them where someone else could find them. Words the person says were taken the wrong way are kept like any others.
- They're looked at after a short pause. The start of such a phrase can be stored if someone stops in the middle of it, and goes as soon as the rest is typed.
- The box doesn't say that it keeps words, since it doesn't keep all of them.

### The first visit

- The box is in the page the server sends, so it shows before anything else loads. What's typed, and a press of "I'm done", both wait for the rest.
- If this browser has a list, a line says that it's opening instead.

## Consequences

- A yes to a guessed day makes it the person's own, so it can come up as due or missed.
- On a browser without Web Locks, what a closed tab left isn't taken over.
