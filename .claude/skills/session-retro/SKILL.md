---
name: session-retro
description: Looking back at a session to improve what the next one starts with. Use when the owner asks why the AI got something wrong, skipped a rule or took so long (ทบทวน, retro, ทำไมพลาด, ทำไมไม่ใช้).
---

# Session retro

The aim is a better starting point for the next session: its documents, checks and tools. Blame is not a finding. After `retro` in https://github.com/mattpocock/skills (MIT).

1. **Read `docs/WRITING.md`.** Every fix here is a document or a check, and its "A new rule" section decides whether a correction in `docs/FEEDBACK.md` becomes a rule, a check or neither.
2. **Read what happened.** The session the owner names, or this one. Past sessions are the `.jsonl` files under `~\.claude\projects\<folder>\`; search them, read the lines around a hit.
3. **Sort each problem into one kind, and take the fix that kind gets:**

   | What went wrong | The fix |
   |---|---|
   | A file or fact took long to find | A pointer: a row in `docs/INDEX.md`, or a line where the search began |
   | A mistake a machine could have caught | A check in `scripts\ci\checks.ps1` or a test, before any written rule |
   | A rule was there and was not followed | Its pointer: is it in the session-start text, or behind a description that did not fire? Count the calls in the session files |
   | An instruction changed nothing | Cut it |
   | A tool call cost far more than it gave | A narrower command, or a note in the skill that sent the session there |
   | A fact the session could not reach | Give read access, or write the fact where the session looks first |

4. **Show the owner the list, worst first,** one line each: what happened, the kind, the fix. Make the fixes they choose.

Done when each finding names one file or one check to change, and none says "be more careful".
