# 9. Guess, don't ask: focus cards instead of question cards

Status: accepted (12 December 2026)
Supersedes: [ADR 3](0003-one-question-at-a-time.md), and the energy question and rules for choosing nudges in [ADR 4](0004-energy-led-nudges.md)

## Context

The owner reviewed the app in December 2026. The question cards and the energy check quizzed the user before they got anything, which is the very friction Nudge exists to remove. The rules for choosing nudges left out "eating the frog" and anything ranked by importance. See [docs/PRODUCT.md](../PRODUCT.md).

## Decision

- Nudge guesses every part of a goal. The rule that a goal needs all five parts before it can start stays (ADR 2), but Nudge fills them itself and the user can tap to change any of them.
- The main screen shows 3 to 5 focus cards, from a quick win to the frog, plus anything urgent or important, then the full list below. ([#22](https://github.com/John-Dennehy/nudge/issues/22), [#23](https://github.com/John-Dennehy/nudge/issues/23), [#24](https://github.com/John-Dennehy/nudge/issues/24))
- No energy question in the normal flow.

## Consequences

- The card hand, its keyboard controls and the energy picker are removed or kept only as optional extras.
- The quality of guessing matters much more. The offline rules need sensible defaults for every part.
- [ADR 10](0010-tasks-jobs-and-goals.md) adds which parts were guessed, and three kinds of thing.
- ADRs 1, 2, 5 and 7 stand. ADR 6's open anonymous spaces give way to the single-user login planned in ADR 8 ([#30](https://github.com/John-Dennehy/nudge/issues/30)).
