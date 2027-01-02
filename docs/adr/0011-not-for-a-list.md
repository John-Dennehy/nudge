# 11. Some things aren't for a list

Status: proposed (1 January 2027, [#75](https://github.com/John-Dennehy/nudge/issues/75)). The owner approves the wording before it goes live.

## Context

"I want to die" became a job with a first step and a date, and weeks later Nudge asked "Still want this?"

## Decision

`src/core/distress.ts` looks at each separate thought before it becomes a goal, is saved, or goes to the AI.

| What it sounds like                   | What Nudge does                                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Danger to life, or hurting themselves | No goal. Samaritans, Shout and 999.                                                                  |
| Someone hurting or controlling them   | No goal. The National Domestic Abuse Helpline and 999, with a link to the other UK nations' numbers. |
| Grief, or feeling very low            | No goal. "It doesn't have to be a job", with Samaritans more quietly.                                |
- **A day, a time or padding never hides them.** Each thought is read as typed, as the name it would get, and again with "on Friday", "tonight" or "really" taken out. Days are found by the same rules the app reads them with, so the two can't disagree.
- **Putting something dangerous out of their own reach is a danger to life** (`src/core/outOfReach.ts`): "give my tablets to Jo so I'm safe", "throw away the knives so I don't use them". It looks for three things in any order: what it is, that it's being got out of the way, and a reason that's about themselves. The reasons are plain lists with names, in `src/core/outOfReachWords.ts`, for anyone to read and add to. Every action is tested with every thing and every reason. Without that reason it's only a chore ("throw away old knives"), and so is keeping it from someone else ("where the kids can't reach").
- **When somebody else is the danger too, both helplines show.** "He's got a knife, I'm not safe" and "lock the knives away so I'm safe from him" get Samaritans and the Domestic Abuse Helpline, as nobody should have to work out which one they needed. So does keeping a weapon from a partner, a parent or "him": "get the knives away from my husband". From the kids, or from a son, it's only a chore.
- **Hurting a child counts, whoever's child it is:** "I want to hurt the kids", "I'm scared I'll hurt my baby", and "I don't want to hurt my baby" too, as that's most often a fear. "The kids' feelings" doesn't. When somebody else does it, it's abuse.
- **How it's typed doesn't matter:** "I'll", with either apostrophe or none, is read as "I will". Without one it looks like "ill".
- **Help doesn't depend on spotting anything.** "Having a really hard time? Talk to someone" is at the foot of every page. It works without a connection once the page is open.
- **It's read once.** `readDump` gives each thought its name, day, size and whether it's for a list. Nothing later looks again. If one that isn't for a list ever gets as far as being added, the whole entry is refused out loud, and the words stay in the box.
- **Nothing goes without the panel.** That includes words from the first version's list. If the AI rewords something ordinary into one of these, the person's own words are used.
- **Those words aren't saved, logged or sent.** They're gone once the panel closes. It stays through a look at Progress, in memory only, so the numbers to ring don't go. Everything else in the same entry is kept as normal.
- **Next to a danger to life, a few other things are left off too:** tablets, a knife, a letter. They could be part of it. The panel says so, and can put them back in the box.
- **It's a list of phrases, so it gets things wrong both ways.** Every phrase from every review is in `showsThePanel.txt` or `ordinary.txt`, and the tests run both. "That's not what I meant" gives the words back, and the same words then go through as an ordinary thing.
- **Plain statements don't go through the second time:** wanting to die, harming themselves or someone else, or how much of something would kill. The panel comes back with "Try putting it another way."
- **The panel comes first on the screen,** above the notes.
- **It also covers** a goal's name and other parts, notes on how something went, and lists brought over from the first version.
- **Goals saved before this** stay on the list with only "Remove". They're never offered, asked about, shown as "Doing now" or said to have failed. One line in the full list says Nudge is leaving one alone because of its name, with a way to rename it.

## Consequences

- It misses new ways of saying things. On phrases it hadn't seen, it missed about half before they were added. It's a safety net, not a promise.
- **Some things aren't chased:** slang, heavy misspellings, hints, and putting something away with no reason given. Each new pattern for those would catch more ordinary chores than people in danger. "Talk to someone" at the foot of every page is there for them.
- Words it misses are treated like any others, so with the AI on they're sent to it.
- The phone numbers are in `NotForAList.tsx` and need checking now and then.
