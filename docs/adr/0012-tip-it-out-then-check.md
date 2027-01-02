# 12. Tip it out, then check one thing at a time

Status: proposed (1 January 2027, [#68](https://github.com/John-Dennehy/nudge/issues/68)).

## Context

The box for new thoughts sat between the notes and the list, and nobody was told what Nudge had made of their words. It has to listen without interrupting, then say what it understood, at the person's pace.

## Decision

- **Three screens: the box, checking, and home.** Each has one thing going on. An empty list opens on the box.
- **Nothing changes while someone types,** however long they pause. Words are only read once they press "I'm done".
- **Everything is on the list before checking starts.** Checking turns guesses into the person's own, so stopping at any point loses nothing, and what's left works as it is. Nothing brings it up again. A quiet link in the full list goes back to it.
- **A yes covers what was in view, apart from the day.** What kind of thing it is, what done looks like and why it matters are one tap away, and stay guesses unless they were open. If something changed on another device while they looked, the yes waits until they've seen that.
- **Long lists stay short.** Up to three things get a screen each. With more, only the ones Nudge is least sure of do (five at most), and the rest share one last screen with one yes.
- **A guessed day stays a guess after any yes.** It becomes theirs only if they pick it, or tap "Yes, that day" beside it. Otherwise checking would be what makes things due today, and would leave someone worse off than if they hadn't bothered.
- **It says "not sure" once,** in the heading, with a dashed card. A doubtful part is worded as a guess ("maybe Friday?"). Nothing counts how many are left.
- **The browser's Back goes one step back:** from putting something right to its card, from a card to the one before, and from the first one home. From "Add something" it's home too. Nothing typed is lost.
- **What's typed about something is on its card before it's saved,** so a yes agrees to what they see, and saves it. If it can't be saved, the form opens again and says why. Words that aren't for a list never go on a card.
- **A new name has its first step guessed again,** as the old one was about something else. A step they gave, or have started, is never touched. After the last card those steps are gone, so Back leaves as usual.
- **"Forget this one" can be undone,** along with what they'd typed about it, like any other slip ([ADR 13](0013-doing-it-and-undo.md)).
- **Progress only counts what the person put in,** so not Nudge's own steps, nor a thing that changed kind or came back.
- **Questions from before ADR 9 are gone.** Nudge fills in what those goals were still being asked. "Is that all of it?" stays, as only the person knows.

### Words that are half typed

- They're kept in this browser only (`src/lib/keptHere.ts`), and go once they're added or dropped. Each open tab keeps its own, and the next tab takes over what a closed one left.
- **Words the help panel would hold back are never stored** ([ADR 11](0011-not-for-a-list.md)). The same rules decide it as for "I'm done". They stay on the screen, but a reload loses them. Losing a few words is better than leaving them where someone else could find them. Words the person says were taken the wrong way are kept like any others.
- **They're only stored when the page is hidden or closed,** never while someone types. By the time the help panel says that nothing was saved, whatever was stored earlier has gone.
- If the last thought is unfinished and could be the start of such a phrase, it isn't stored either. The same rules decide, by trying a few likely endings. That catches about half of such starts, and holds back about one ordinary thought in twenty.
- The box doesn't say that it keeps words, since it doesn't keep all of them.

### Any length, and a slow line

- Any amount can go in at once. It's saved in pieces of up to 4,000 letters, split between thoughts. A single thought longer than that stays in the box, and the page says so.
- Reading carries on if they look at another page meanwhile, and what it found waits for them to come back. It's never read twice.

### The first visit

- The box is in the page the server sends, so it shows before anything else loads. What's typed, and a press of "I'm done", both wait for the rest.
- If part of Nudge can't load, or it takes 15 seconds, the page says so and that the words are still in the box. It never reloads by itself.
- Home comes in the main file rather than one of its own, as that was another trip before the list could show.
- If this browser has a list, a line says that it's opening instead.

## Consequences

- A guessed day that was never picked can go by without anyone having agreed to it, just as before checking.
- If a browser closes without saying so, as when a phone's battery dies, what was typed since the page was last hidden is lost.
- On a browser without Web Locks, a tab is only known to have closed if it said so. One that a phone closed without a word is taken over after a week, as it could still be open until then.
