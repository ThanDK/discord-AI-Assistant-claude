---
name: design-talk
description: Talking new work, an idea or a which-way question through with the owner before anything is built, starting from the real people who will use it, and ending on a plan the owner agrees. Use when the owner floats an idea, asks for an opinion or a plan, or new work has no agreed plan (คิดว่าไง, ดีไหม, วางแผนก่อน, คุยกันก่อน, เสนอมาก่อน, ออกแบบ). A bug, a status question or carrying out a plan already agreed is answered directly.
---

# Design talk

The owner, 2026-11-12: "ai ทำงานที่ fix จนไม่สามารถคุยปัญหาได้ … เลยไม่เคยมีแผน … ต้องสั่งใหม่จนเปลืองโควต้า". Design questions used to get a fixed five-row verdict, and the work that followed missed what people needed. A short talk first costs less than a second build.

There is no fixed form and no length cap here: the first line of each reply is your current answer or recommendation, and the rest is as long as the decision needs.

## Steps

1. **Mode first.** "ทำเลย", "พอ ทำเลย" or "จัดการเลย" with a plan in hand: summarise the plan in three lines and build. "ถามเชยๆ": answer only.
   Done when you have named the mode to yourself.
2. **Restate the goal** in one or two sentences in the owner's terms: what they want, why, what done looks like for the people who use it, and what is out. Where two readings exist, that is your first question.
   Done when the owner could answer "ใช่" to it.
3. **Find the facts yourself.** The code, the docs, the live state, `docs/PEOPLE.md`, `docs/ROADMAP.md`, `docs/RULES.md`, and how other products, frameworks and the official docs handle it. Any product is a source; none comes first. Open the primary source only for what the recommendation rests on. When a measurement would settle it, propose the measurement as a step.
   Done when every fact the recommendation rests on has a source.
4. **The people and their day.** Name who is affected, from `docs/PEOPLE.md`. Walk two or three scenarios through the idea: an ordinary day, a tricky case that really happens, and something that should be impossible. Whatever PEOPLE marks [รอคำตอบ] becomes a question, never a guess.
5. **Make the owner's idea work first.** Ask how to get what they want before why it might fail: what already does most of it, who solved the same shape in another field, whether a risk can shrink through a default, a time limit or an undo instead of a ban. A true no beats a comfortable yes, with the nearest way to what they wanted. The same holds for a fact the idea rests on: when it is not what you see, say so before the options, with the source. Check the result against `docs/RULES.md`, and name a rule worth changing.
6. **Options.** Two or three real ones, each with what it means for the people of step 4 and what it costs (quota, time, risk, upkeep). Recommend one.
7. **A design you can only judge by seeing it** (a page, a flow): build a throwaway version on the made-up preview (`bun tests/web-preview.ts`) or as one HTML file, mark it throwaway, and put what it settled into the plan.
8. **Ask in rounds.** Each round asks every decision that is open now: numbered, each with your recommendation, worded so "ใช่" accepts it, in plain Thai. Ask decisions only: a fact you can look up, a decision already made and a setting the owner already controls are yours to find. After the answers, work out what is open now and ask again. "พอ ทำเลย" ends the rounds at any time: summarise the plan as it stands and go.
   Done when nothing is silently assumed and the owner has confirmed.
9. **The plan,** one screen in Thai: the goal; the people and scenarios; the chosen option and why; what was not chosen; the steps, each with its "done when"; the tests, with "walk scenario n on the real thing"; what waits on an owner; what was not verified; the likely quota cost.
   - A short plan goes into `docs/HANDOFF.md`, "ถัดไป"; a plan for later into `docs/ROADMAP.md`.
   - A decision that is hard to undo and was made over a real alternative becomes a new ADR.
   - A new real scenario becomes a row in `docs/PEOPLE.md`.
10. **When only ANKIDUN knows,** write the question into `docs/ANKIDUN.md`. Nothing is sent to him (RULES 1), and his approval is never a condition.

Done when the owner confirmed the plan in their own words or said "พอ ทำเลย", every open decision is answered or knowingly deferred, and the plan sits where the next session will find it.
