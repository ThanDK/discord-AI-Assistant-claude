# What was done about each finding of the use audit (USE-AUDIT.md)

The creator, 2026-11-14, after the audit: fix everything without asking again, commit and push; local tests are allowed. A finding marked "needs the owner" in the audit was decided by the recommendation the skeptic gave, and is listed under "Decided for the owner" so that it can be overturned.

Numbers are the audit's. Several findings are one fault seen from two areas and share a row. The skeptic's full fix for each is in USE-AUDIT.md under the same number.

## Done

| # | Finding | Where |
|---|---|---|
| 1, 10, 24 | The ledger was started empty at every preparation: a repository that could not be read once lost its history | `lib/asset-ledger.ts` (the app's own ledger beside its clones), `lib/game-prepare.ts` (a listed repository that could not be read keeps its entry; the memory's copy seeds a PC that has none) |
| 8 | One asset over a million bytes made the ledger unreadable to its own writer; "cannot read" was taken for "none" | `lib/progress.ts` (`Bytes`, `LedgerEntry`), entry-by-entry reading; the report checks "done" against the app's own ledger, never the copy in the memory, which the bot can write |
| low | The ledger was rewritten and staged at every timer pull | the time of a version is when it was first prepared: nothing new, the same file |
| 3, 4, 9, 23 | A pull stood for an order, a push retry and an order sent again; a stopped round held the next order for 45 minutes | `lib/progress-hooks.ts` (what is known of a round: wrote, built; the table in its header), `lib/git-head.ts` (`pushedOf`, `headFull`), the tick's `onData` and `onCommit` in `lib/progress-files.ts`. The old test "a second pull while the round runs reads nothing again" held the fault and was replaced, with the reason in the test |

## To do, in this order (the plan, so that work can go on after a break)

| # | Finding | Intended fix |
|---|---|---|
| 15 | After three tries a refused round still goes out with the refused numbers (Discord summary by hand, `/status`) | The report file of a round that is not built carries, under `---`, a notice the app wrote with no number of the round; the steps send that text and never hand-write a summary while the app is running; `/status` shows "not checked" for a round the app refused (`viewOf` takes the report). The refused data files are still committed (the reading and the cursor moved and must not be lost): recorded, not published. |
| 21 | A round written but never committed, pushed or announced is taken as finished by the next order | The app works out `unfinished` for the last built round with read-only git in the memory clone (uncommitted paths under `notes/`, the last `progress-NNNN` commit, pushed or not) and writes it into the settings file; step 1 of the steps finishes that round first (add the named paths, commit, push, send the summary under `---`) and stops, costing no new round; the Director page says it in one line. |
| 22 | Chat written between the bot's question and the answer is never read; commit `57ab421` wrote the wrong rule in ("the order and the answers count") | `cursor.json` `lastMessage` of a room the bot fetched is the newest message the fetch of step 3 returned; an answer turn never moves it; answers are not chat read and do not count in `read.byRoom`. `qa[]` gains `source: answer:<id>`; the app refuses a cursor at or after the round's first answer. The dry run's count check changes with it. |
| 17 | The time of a round is the model's own, and the daily limit is counted from it | The settings file gains `now`; `recordedAt` and this round's history `at` are that text; the app refuses a row whose `at` differs from `recordedAt`, is not later than the row before, or is later than the app's clock. |
| 20 | Old rows of `history.json` can be rewritten to make a check pass | Rows of rounds before this one must equal the version the round's pull brought (`git show FETCH_HEAD:notes/progress/history.json`), every field; duplicate round numbers refused. The dry run compares the first row before and after. |
| 28, 29, 30, 31 | Forum reading: a post that failed inherits the forum's point; the size cut drops messages already counted as read; a post's opening message is the part most likely not read; over 100 posts the forum is "not fully read" for ever | `lib/progress-rooms.ts`: a try/catch per post with its own point; the size fitting moved out of `roomsText` to before the points are saved, dropping from the newest end after a point; posts read oldest first; a point for each post over the limit and the cut raised only when something new was not read. |
| 11, 12 | The copy's limits are spent in path order, so documents can be left out behind assets; a document that was not copied is still listed to read; only the first 50 skipped are shown | Documents and data first, then assets, each within its share; skipped documents named in the summary under their own heading and in the steps; the count of all skipped kept. |
| 13, 14 | A pull has 60 to 300 seconds; the test named for the private-repository hint asserts nothing about it | A pull limit that fits a large push; a test that holds the hint text for a refused token. |
| 2, 6 | "Ready" covers only the clone and its config; setup never asks the remote | The memory card keeps its last two steps visible until done; setup asks the remote once (`git ls-remote`) and says an empty repository, a refused token or a missing repository in plain words. |
| 34 | The pages show a listed room as told or not told and nothing else | The rooms card says why a notice failed and whether the last reading of each room worked. |

## Decided for the owner (each can be overturned)

| # | Decision taken | Why |
|---|---|---|
| 15 | A refused round is recorded but not published | Throwing its files away would lose what it read; publishing them is what the finding is about |
| 7, 26 | Open: who may answer the bot's questions (the steps say anyone, the guard stops a round whose answerer has no git group) | Needs the guard or the roles; listed for the owner, not changed |
| 16, 27 | Open: an answer to only some of the questions | The steps keep the round waiting for the rest; what a person is told is listed for the owner |
| 5, 18, 19, 25, 32, 33 | Open product points: a round recorded and not pushed with no way back but a new round (partly closed by 21); a decision the director must make missing from the summary; a failed pull reaching the report only if the model writes it; rooms outside the owner's list beyond the latest 100 messages; forum tags and edited posts; attachments as names only | Each is a product decision with a cost; none is changed silently |
