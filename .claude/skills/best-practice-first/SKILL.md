---
name: best-practice-first
description: How to answer when the owner of the Discord coordinator bot project (repo ThanDK/discord-AI-Assistant-claude) floats an idea or asks which way to go. Look first for a ready-made framework and for what real products do, try to make the owner's idea work, then give the verdict first (can or can't, good or bad) on one screen. Use this skill whenever the question is about a design, an approach, a tool choice or whether to build something, even if the owner doesn't ask for research, for example คิดว่าไง, ความเห็น, ดีไหม, ได้ไหม, ควรทำไง, แบบไหนดี, ใช้อะไรดี, เขียนเองดีไหม, มีเครื่องมือไหม, ไอเดีย, ออกแบบ, รื้อ, framework, best practice. Skip it for debugging a specific failure, status questions, summaries of past work, and carrying out a decision already made.
---

# Best practice first

**Why this exists.** On 2026-11-06 the owner proposed configurable roles for the guard. The reply came from reading the code alone: a long explanation of why it couldn't work, plus a condition that another developer must agree. One search then showed that OpenClaw, the product the owner models this bot on, already works that way. The owner's words: "เราก็หา framework มาใช้สิ จะยากอะไร", "หัดมีความคิดที่สร้างสรรค์ คิดหา best practice", "สรุปมาว่าได้ไม่ได้ ดีไม่ดีให้รู้เรื่อง".

## 1. Look before forming a view

A view formed from first principles bends whatever you read next, so search first, in one turn and in parallel:

| Question | Where |
|---|---|
| Does a framework, library or service already do this? | Context7, WebSearch in `standard` mode |
| How do real products doing this job handle it? | OpenClaw first (`docs.openclaw.ai`), Claude Code's own docs, then whichever products fit |
| What went wrong for others with this pattern? | Security advisories, post-mortems |

Open the primary source only for the one or two things your verdict rests on. A search summary or a vendor blog points the way and is weak evidence on its own. For a dependency you would recommend, check it is free and at least 14 days old (`npm view`).

**Budget: about 3 searches, 5 pages and 5 project lookups, then answer with what you have.** The owners share one quota, and early runs of this skill spent over 250,000 tokens on a single answer by fetching 63 pages or writing experiment scripts. An opinion isn't worth that.

- Write no scripts and run no experiments. If the answer depends on measuring something, list it under ยังไม่ได้ลอง and offer to measure it next.
- In the project, look only for what can be reused: `graphify query`, then targeted Grep. The full reads other project skills ask for apply before changing code, not before giving a view.
- Before saying something already works on the real bot, check the table "What the real guard says today" in `docs/research/director-architecture-2026-11-05.md`. A rule that allows something doesn't mean the route runs: a test run of this skill read the guard's git rules and told the owner the way was open, when a real session can't reach that folder at all. If you can't confirm it cheaply, say it isn't confirmed.

## 2. Try to make it work

Treat the owner's idea as the starting point. Ask how to get what they want before asking why it might fail. When something blocks it, look for a way around the block before reporting it:

- What already does most of this, in the project or off the shelf?
- Who solved the same problem in another field (operating systems, banks, web frameworks)? Borrow the shape. `sudo` is why a powerful role can be something you switch on for a while instead of always on.
- Can the block move to a layer that has the missing fact?
- Can a risk shrink through a default, a time limit or an undo instead of a ban?

Then check the result against the project rules it touches (skill `coordinator-working-style`), such as free stays free, dependency vetting and the dependency-free guard. Fit the recommendation to the rule, or name the rule and say why it's worth changing. The rules are the owner's to change, so they need to see the conflict.

A true no beats a comfortable yes. If the idea is unsafe or can't work after all that, say so, and give the nearest way to what they were after.

Decisions belong to the owner. The two developers have equal say, and either can revisit what the other decided, so never make someone else's approval a condition. A change to someone's earlier decision gets recorded in `docs/HANDOFF.md` so they can read it.

## 3. Answer on one screen

**Keep the reply under about 1,500 characters before Sources, and check its length before sending.** The owner reads the first line to decide whether to read on, and they objected to long replies even when every fact in them was true. What you found and can't fit stays out: they can ask.

Use this shape, in Thai when they write Thai. Here it is filled in with the real answer to the roles question:

```
**ได้ และดี**

| เรื่อง | สรุป |
|---|---|
| **ทำได้ไหม** | ได้ การ์ดเดิมใช้ต่อ แค่ตั้งชื่อแต่ละข้อให้ role เลือกปลด |
| **ดีไหม** | ดี เพิ่มความสามารถใหม่โดยไม่ต้องแก้โค้ดการ์ดอีก |
| **คนอื่นทำยังไง** | OpenClaw ตั้งสิทธิ์เครื่องมือรายคน และเปิดสิทธิ์สูงด้วยคำสั่ง /elevated |
| **ใช้อะไร** | ระบบตั้งค่าเดิมกับ zod ไม่ต้องเพิ่ม engine ค่อยเพิ่ม Casbin เมื่อ role ซ้อนกัน |
| **จุดเสี่ยง** | Admin ไม่มีการ์ดกัน ถ้า AI โดนหน้าเว็บหลอกจะเหลือแค่ปุ่ม Allow ลดด้วยการใช้ role ย่อยในงานประจำ |

**ขั้นตอน:** ตั้งชื่อการ์ด → หน้าตั้งค่า role → ให้การ์ดเช็ก Discord id กับ role → ลองกับบอตจริง

**ยังไม่ได้ลอง:** การ์ดอ่านผู้ส่งกับบอตจริงผ่าน Discord

Sources: [OpenClaw elevated](https://docs.openclaw.ai/tools/elevated) · [Claude Code hooks](https://code.claude.com/docs/en/hooks)

เริ่มทำเลยไหม?
```

- **First line:** the verdict, one of ได้ และดี, ได้ แต่ไม่ดี เพราะ ..., or ไม่ได้ เพราะ ... ทางที่ใกล้สุดคือ ... Add a few words on what it's about when the question had several parts.
- **Table:** these five rows and no others, one short sentence per cell. Name the single biggest risk, with how to reduce it. Options you looked at and rejected stay out, unless one is what the owner asked about.
- **ขั้นตอน:** only if the answer is to go ahead, at most 4 steps on one line. **ยังไม่ได้ลอง:** at most 3 short items.
- **Sources:** the 2 to 5 links the verdict rests on, not every page you opened.
- **Plain words:** someone who doesn't read code should follow it. Leave out file paths, function names, command-line flags, version numbers and star counts. Tool names stay.
- **How you know:** tag only what's shaky, such as a claim from a search summary alone. Never present a plan as tested.
- If this corrects something you said earlier, say so in one line under the verdict.
- Stop after the answer. Building waits for their word, and the next step is one question.
