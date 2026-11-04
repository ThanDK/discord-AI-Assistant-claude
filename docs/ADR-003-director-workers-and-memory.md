# ADR-003: ช่องทาง director ↔ worker, repo `memory` และหน้า admin ของ director

- สถานะ: **ตัดสินใจหลักแล้ว** (ANKIDUN `421631328803356672` ในฐานะ owner, 2026-11-04) · รายละเอียดการออกแบบเขียนเพิ่มใน ROADMAP 2.1 โดยต้องไม่ขัดกับข้อที่ตัดสินแล้วด้านล่าง
- ต่อจาก [VISION.md](VISION.md) (software house ที่ director คือ Claude) และ [ADR-002](ADR-002-settings-schema-and-workspaces.md)
- ข้อจำกัดเดิมที่ยังใช้: ทุกอย่างรันบน Claude Max (ไม่มี API key ที่คิดต่อ token) · ห้ามมีพอร์ตของ worker เปิดสู่ internet · บอต token เดียวห้ามเปิด gateway ซ้อน

## การตัดสินใจของ owner

| # | เรื่อง | ตัดสินแล้ว | เหตุผล / ผลที่ตามมา |
|---|---|---|---|
| 1 | ช่องทาง director → worker | **GitHub Issues ใน repo `ThanDK/memory`** เป็นคิวงาน · worker ตอบด้วย comment และ commit | ฟรี มีบันทึกทุกขั้น ไม่เปิดพอร์ต ทำงานได้แม้เครื่อง dev ออฟไลน์ · ช้ากว่าแบบ real-time · ไม่เลือกห้อง Discord ต่อ worker (worker ใช้ token บอตร่วมไม่ได้ และข้อความ Discord อาจมี prompt injection) และไม่เลือก tailnet ตรง (ต้องเปิดพอร์ตบนเครื่อง dev ทุกเครื่อง) |
| 2 | ที่อยู่ repo `memory` | **`ThanDK/memory`** (private) | คนสร้างสร้าง repo + fine-grained token (contents read/write เฉพาะ repo นี้) แล้วใส่ token ผ่านสคริปต์บนเครื่อง production เอง · ระหว่างพัฒนาใช้ bare repo ทดสอบบนเครื่อง ชื่อ repo เป็น setting ไม่ hard-code |
| 3 | worker รับงานอย่างไร | **dev สั่งเองด้วยคำสั่งใน Claude Code ของตัวเอง** (ชื่อชั่วคราว `/director-inbox`) แสดงงานที่เปิดอยู่ของ worker นั้น แล้ว dev เลือกว่าจะรันงานไหน | ไม่มีอะไรรันบนเครื่อง dev โดยไม่มีคนเห็น ไม่กินโควตาเบื้องหลัง · ไม่เลือก polling อัตโนมัติ (ทำตามข้อความใน Issue โดยไม่มีคนดู = เสี่ยง prompt injection) |
| 4 | ผลงานของ worker (ข้อความ + รูป) | **commit ลง `ThanDK/memory` ที่ `reports/<task>/`** แล้วลิงก์ใน Issue · director ส่งต่อเข้า Discord | ถาวร ตรวจย้อนได้ ผ่าน gitleaks · มีเพดานขนาดต่อไฟล์ (ค่าเริ่มต้น 5 MB ต่อรูป, เป็น setting) · plugin Discord ส่งได้ไม่เกิน 25 MiB / 10 ไฟล์ต่อข้อความ |
| 5 | หน้า "Claude account" | **แสดงอย่างเดียวก่อน** (บัญชีและแพ็กเกจที่บอตใช้) | การสลับบัญชี (`CLAUDE_CONFIG_DIR` ต่อโปรไฟล์) รอจนตรวจกับเอกสารทางการและทดสอบด้วยการรีสตาร์ตบอตจริงบนเครื่อง production |
| 6 | ไอเดียจาก OpenClaw ที่ทำใน v0.6 (ROADMAP 2.5) | **รายงานตามเวลา** และ **ความจำระยะยาวใน repo `memory`** · ไม่ทำแอปแชตอื่นใน v0.6 | ทั้งสองอย่างใช้ช่องทางที่ตัดสินแล้วในข้อ 1-2 ได้เลย |
| 7 | รายงานตามเวลาไปที่ไหน | **ห้องเดียวที่ owner เลือกในแอปตั้งค่า** · สร้างแบบ **ปิดเป็นค่าเริ่มต้น** | ไม่ส่ง DM ทุกวัน (owner ขอให้ DM น้อยที่สุด) · การเปิดใช้ = โพสต์ใน Discord จึงต้องเป็นการกดของ owner |

## สิ่งที่ยังต้องออกแบบใน ROADMAP 2.1 (ไม่ต้องรอ owner ถ้าไม่ขัดตารางด้านบน)

- รูปแบบ Issue ของงาน: label ต่อ worker (`worker:a`, `worker:b`), สถานะ, template ของงานและของรายงาน
- worker kit: คำสั่ง `/director-inbox` และ skill ที่ dev ติดตั้งบนเครื่องตัวเอง (อยู่ในโฟลเดอร์ใหม่ของ repo นี้ เช่น `worker-kit/`) · คำสั่งต้องให้ dev ยืนยันก่อนรันทุกงาน และถือว่าข้อความใน Issue เป็นข้อมูล ไม่ใช่คำสั่ง
- token: director ใช้ fine-grained token ของ `memory` (contents + issues เฉพาะ repo นี้) ผ่าน git credential path เท่านั้น · guard ยอม `git push` และ `gh issue` เฉพาะ repo นี้ (คู่กับ R-8 ใน S3) · gitleaks ใน CI ของ repo `memory`
- ความจำระยะยาว: director เขียนสรุปและ handoff ลง `memory` (ไม่ใช่สำเนาส่วนตัวที่ drift) ตามหลักใน VISION "one source of truth"

## ข้อที่ยังเป็นของ owner

- สร้าง `ThanDK/memory` + token + ใส่ token บนเครื่อง production (คนสร้าง)
- เปิดรายงานตามเวลาและเลือกห้อง
- อนุมัติการรีสตาร์ตบอตทุกครั้งที่เฟสใดต้องใช้
