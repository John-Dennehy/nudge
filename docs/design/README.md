# The new journey and look

`new-journey.html` is a click-through version with made-up tasks, approved by the owner on 31 December 2026. Open it in a browser. It shows what to build; its code is a sketch, so don't copy its structure. Follow the app's own.
- **Tone:** a straight-talking mate who nudges. It offers; it never orders, nags or guilts. "Fancy one of these?", not "Pick one."
- **Look:** yellow `#ffd23f`, blue `#1f4fff`, near-black `#161616` and white, in Bricolage Grotesque. Tilted, scattered notes.
- **How many notes:** 3 on a phone, 5 on a computer, 2 on a very small screen.
- **Movement:** springy and quick. Anything that catches the eye happens once, never on repeat. With reduced motion on, nothing moves.
- **Moving notes:** the notes are picked up and moved like paper, and the others make room. A finger rests on one first, so the page still scrolls. "Change the order" does the same with single taps or the arrow keys ([ADR 15](../adr/0015-putting-the-notes-in-order.md)).
- **Failing:** say it plainly, guess why only from what Nudge knows, offer another way, and let it be dropped. At most one thing ever sits above the notes ([ADR 14](../adr/0014-after-something-fails.md)).

## Components

Screens are built from small shared parts, so the same thing looks and behaves the same everywhere.
- **Foundation:** the shadcn/ui approach on Radix primitives. The component code lives in this repo; Radix supplies keyboard, focus and screen reader behaviour. Use native HTML where it already does the job. Material Design 3 is a reference for interaction states and 48px touch targets, not a dependency.
- **Layers in `src/components`:** `atoms/` (a button), `molecules/` (one task note), `organisms/` (the scattered board). Routes are the pages: they fetch data and put organisms together. Imports only go down a layer.
- **Tokens:** colours, font, radius, spacing, shadow and motion are named once in `src/styles.css` and used by name. No raw colour values in components.
- **Every interactive part has:** visible focus, pressed and disabled states, keyboard use, a name for screen readers, and reduced-motion behaviour, tested by role and name.
- **The look above wins.** Nothing should look like an unstyled library.
- **Reuse first:** extend an existing part before adding a new one. Older screens move over when their piece of the new journey replaces them.

## Code

Modular, clean and self-documenting: someone new should follow it by reading it.
- **One job each:** per file, component and function. Rules, such as which notes to offer, are plain functions in `src/core`, apart from display and storage.
- **Names do the explaining:** use the product's own words from `CONTEXT.md`. Typed props document a component. No unexplained numbers or abbreviations.
- **Comments say why, not what:** shared components and non-obvious functions get a line or two on their purpose and any catch. If a comment only explains confusing code, rewrite the code.
- **Tests describe the behaviour** in plain sentences.
- **Nothing spare:** no dead code, and no abstractions for needs we don't have yet.

## Ready to show

The owner sees a screen only once it meets all of this. If it doesn't, keep working on it.
- **Effortless:** the next step is obvious without instructions, and one tap does it. A fresh reviewer who hasn't seen the code uses it as a tired, overwhelmed person would, and finds nothing confusing, naggy or fiddly.
- **Fast:** on a production build with a mid-range phone profile (4x CPU slowdown, slow 4G), largest paint is under 2.5s, layout shift under 0.1, and a tap shows a response within 100ms. Animation stays smooth.
- **Lazy loading where it helps:** split by route, and load heavy or rarely used parts just before they're needed. Never lazy-load what the first screen needs, and never cause a flash, a jump or a wait on a tap.
- **Every state designed:** first visit, empty, loading, one task, very long text, offline, save failed, coming back later. Nothing typed is ever lost. Errors say what happened and what to do next.
- **Works for everyone:** WCAG 2.2 AA, no automated accessibility violations, keyboard only, 200% text size, reduced motion.
- **Really used, not just tested:** Chromium and WebKit at 320, 390, 768 and 1366 wide, with someone looking at every screen. WebKit in a test isn't a real iPhone, so say what hasn't been tried on a real device.

All of it is built on the `new-nudge` branch. `main` is the live site, so nothing merges there until the owner has seen the real thing and said yes.
