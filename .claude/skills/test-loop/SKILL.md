---
name: test-loop
description: How tests are run while building, the way a working developer does it - what a change reaches while working, everything once at the end. Use before running the whole suite, the gates or the mutation lists a second time in one task, before writing a brief for a subagent or a workflow that will change code or tests, and when the owner says a run is too long or wasteful (ทำไปเทสไป, รันใหม่ทุกรอบ, เทสนาน, เปลือง, เสียเวลา).
---

# Test loop

A whole run of the checks is the dearest thing a session does here: the owner waits for it and pays its tokens. Twice in two days a session spent most of its time on whole runs: 64 runs on 2026-11-14, and on 2026-11-15 a builder subagent's 36 whole-suite runs, 52 of its 113 minutes, most of them ordered by the brief it was given. The owner: "เล่นทำไปเทสไปหรอ ไม่ควรนะ รันใหม่ทุกครั้งแทนที่จะทำทีเดียว", "ควรทำแบบ real use case", "ทำก่อนแล้วเทสทีเดียวก็ได้". Being thorough means a different kind of proof, not the same run again.

## The loop

1. **Know the prices before you start.** `docs/TESTING.md` has the seconds of the whole suite, of the gates and of the mutation lists on this PC.
   Done when you can say the three numbers.
2. **Build first.** Write the whole part before running anything, when the part is one you can hold in your head. Read the code a second time in place of a trial run.
3. **Then run what the change reaches.** `bun run quick`: the type check, the linter and the test files the changed files can affect, at the same time. `bun run quick --list` says which and why. For a mutation list, that one list (`bun run mutate <list>`); for a gate, that gate (`scripts\ci\checks.ps1 -Gate <id>`).
   Done when it is green. It takes 12 to 40 seconds here, not the minute of the whole suite, and it names the checks it does not run (a browser check, the guard's cases): run the one your change is about.
4. **When the part is finished, everything once.** `bun run test`. Before a commit or a deploy, `scripts\ci\checks.ps1` once. The pre-push hook runs the gates by itself and CI runs them after the push: read their result, do not run them by hand to see.
   Freeze first: nothing a test reads is edited while a whole run is under way, documents included (`tests/tools/docs.test.ts` reads every one of them).
   Done when one whole run is green on the tree you will commit.
5. **A whole run that fails.** Fix the cause, run the file or the gate that failed, then one more whole run. Not the whole set of runs again.
6. **Repeat only for chance.** Something that failed at random before, or work that now runs things at the same time, gets three runs in a row, not five. For a failure that comes and goes, call the Skill tool with "root-cause".
7. **Measure only for a decision.** A before and an after are run back to back, with nothing else running: the same code took 188 s and 232 s on one day here. When two settings differ by less than that, stop measuring and take the simpler one.
8. **Report the count.** The report says how many whole runs were made and what each one was for.

## A brief for a subagent or a workflow

It gets neither the start text nor this skill, so the brief carries the loop:

- the prices of step 1, and steps 2 to 7 in a few lines;
- who makes the final whole run. A builder runs what it touches and one whole run at the end of its part;
- a checker proves with a different kind of check before it repeats a run: each test by name and count of checks against the old run, a mutation list, reading what an assertion now asserts, breaking a throwaway copy and seeing red. It never takes a builder's saved result in place of its own run, and it does not repeat what another checker just ran on the same tree;
- each agent reports its count of whole runs.

Before you send the brief, read it once for every "N times" and every "run everything": each needs a reason step 6 would accept.

Two things at once in one checkout slow each other and spoil each other's times: one writer, and one run, at a time. A helper inside a workflow cannot be corrected mid-work: a message to its agent id starts a second copy of it in the same checkout (seen 2026-11-15). Stop the workflow, check the tree, and start again with the new brief. Before a team at all, ask whether one session building it through would be done sooner: each helper starts by reading everything again.
