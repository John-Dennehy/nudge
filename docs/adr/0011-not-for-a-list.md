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
- **Those words aren't saved, logged or sent.** They're gone once the panel closes. Everything else in the same entry is kept as normal.
- **Next to a danger to life, some ordinary words go too:** tablets, a knife, a letter. They could be part of it.
- **It's a list of phrases, so it gets things wrong both ways.** "That's not what I meant" gives the words back to put another way. When it can't tell whether someone is in danger, it shows the panel.
- **It also covers** a goal's name and other parts, notes on how something went, and lists brought over from the first version.
- **Goals saved before this** stay on the list with only "Remove". They're never offered, asked about or said to have failed.

## Consequences

- It misses new ways of saying things. On phrases it hadn't seen, it missed about half before they were added. It's a safety net, not a promise.
- Words it misses are treated like any others, so with the AI on they're sent to it.
- The phone numbers are in `NotForAList.tsx` and need checking now and then.
