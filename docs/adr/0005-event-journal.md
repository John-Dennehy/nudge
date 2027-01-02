# 5. An event journal as the only stored data

Status: accepted

## Context

Nudge needs to sync between devices, let the server check every change, count Quiet Progress accurately and learn from history.

## Decision

- Every change is an event (`dumped`, `answered`, `agreed`, `finished`, `reflected` and so on) in an append-only journal. The current state is rebuilt by replaying it (`src/core/journal.ts`).
- Commands go through `decide()`, which works out everything that needs judgement (ids, the next question, reading a write-in) and puts it in the events. Replay is then exact anywhere.
- The browser and the server run the same `apply()` function. The server refuses any batch that doesn't replay cleanly.
- Saving is optimistic: changes show at once, are cached locally, and are sent in order. A save names the position it expects; if another device got there first, the browser catches up and replays its unsaved changes on top, dropping any that no longer fit.
- A save or load the server goes quiet on is given up on and tried again (`src/lib/askServer.ts`). The first try may still have landed, or land later. That's safe because of the position it names: whichever comes second is refused, and the browser then finds its changes already saved, by id. [ADR 16](0016-when-saving-goes-wrong.md) says when it tries again, and what happens to changes the server won't take.
- Tabs of one browser share its local copy (`src/lib/browserCopy.ts`). It lives where tabs still on the first version never write. From the first version's key (`nudge_journal_v2`) it only takes in events it doesn't have, and it leaves the whole list there in case the release is undone. Each unsaved event is stored under its own key, so a tab can't overwrite another's, and one tab talks to the server at a time. Deleting or swapping the list marks the copy as cleared, so other open tabs let go of theirs. Unsaved changes to what was on the old list go with it, in every tab, and something new is only thrown away if it was there when the list was deleted ([ADR 16](0016-when-saving-goes-wrong.md)).
- Storage is Postgres on Neon, with `(owner_id, seq)` as the primary key so two conflicting saves can't both land. Without `DATABASE_URL` the server keeps journals in memory for local work.

## Consequences

- Quiet Progress, calibration and "what happened today" are all worked out from the journal, so they can't drift.
- Every new kind of change has to leave older open tabs working. [ADR 10](0010-tasks-jobs-and-goals.md) says how that's checked.
- Journals grow forever; a space is capped at 20,000 events, which is years of normal use.
- The roadmap's original choice of SQLite was dropped, because serverless hosting doesn't keep local files.
