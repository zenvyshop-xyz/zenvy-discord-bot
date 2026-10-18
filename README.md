# Zenvy Discord Bot

บอทดิสคอร์ดของ ZenvyShop

| ฟีเจอร์ | ทำอะไร |
|---|---|
| **Ticket** | ปุ่มเปิด ticket → ฟอร์ม → ห้องส่วนตัวกับทีมงาน, รับเรื่อง, ปิด + บันทึกแชทเป็นไฟล์ลง ticket-logs (1 คนเปิดได้ 1 ticket) |
| **Logs** | ลบ/แก้ข้อความ, เปลี่ยนยศ, แบน/ปลดแบน (ห้ามบันทึกเนื้อหาใน ticket) |
| **แจ้งเตือนคนเข้า/ออก** | ห้อง 🔔-แจ้งเตือน (อายุบัญชี ⚠️ ถ้าใหม่ <7 วัน) + ข้อความต้อนรับ |
| **สินค้า/ราคา อัตโนมัติ** | ดึงจาก `API_BASE/products` ทุก `SYNC_MINUTES` นาที แก้บอร์ดเดิม และประกาศ: สินค้าใหม่ / ราคาเปลี่ยน / กลับมามีของ / แพ็กเกจใหม่ |
| **ประกาศร้าน** | `/announce` (ฟอร์ม) |
| **วิธีสั่งซื้อ** | แก้ `content/howto.md` แล้ว `/panels` |
| **แชทบอท** | ห้อง 💬-ถามบอท หรือ @บอท ตอบเรื่องร้าน/ราคา/สั่งซื้อ ใช้ Claude ถ้าใส่ `ANTHROPIC_API_KEY` ไม่งั้นตอบจากข้อมูลร้าน+สินค้าแบบคีย์เวิร์ด; จำกัดการถาม 1 ครั้ง/6 วินาที และ 20 ครั้ง/ชม./คน |

ไม่ต้องแก้ backend — ใช้ API สาธารณะ (`/products`) เท่านั้น

## ตั้งค่าครั้งแรก
1. https://discord.com/developers/applications → **New Application** → แท็บ **Bot** → Reset Token (เก็บเป็นความลับ)
2. แท็บ Bot เปิด **Privileged Gateway Intents**: ✅ Server Members Intent, ✅ Message Content Intent
3. คัดลอก Application ID (`DISCORD_CLIENT_ID`) และ Server ID (`DISCORD_GUILD_ID`: เปิด Developer Mode ในดิสคอร์ด → คลิกขวาชื่อเซิร์ฟเวอร์ → Copy Server ID)
4. เชิญบอท: OAuth2 → URL Generator → scopes `bot` + `applications.commands` → permissions: **Manage Channels, Manage Roles, View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Manage Messages, View Audit Log**
   - ยศของบอทต้องอยู่ **สูงกว่า** ยศ Staff ที่จะถูกสร้าง (ลากในตั้งค่าเซิร์ฟเวอร์ → ยศ)
5. `cp .env.example .env` แล้วกรอกค่า
6. รัน (เลือกอย่างใดอย่างหนึ่ง)
   - `npm install && npm start`
   - `sudo docker compose up -d --build`
7. ในดิสคอร์ดพิมพ์ **`/setup`** (แอดมินเท่านั้น) → บอทสร้างยศ `Staff`, หมวด/ห้องทั้งหมด, แผง ticket, วิธีสั่งซื้อ, บอร์ดสินค้า → ให้ยศ `Staff` กับทีมงาน

รัน `/setup` ซ้ำได้ ไม่สร้างซ้ำ (จำ id ใน `data/state.json`)

## ใช้งาน
- `/announce` ประกาศ · `/sync` อัปเดตบอร์ดทันที · `/panels` โพสต์วิธีสั่งซื้อ/ปุ่ม ticket ใหม่
- สินค้าใหม่ในเว็บ → ภายใน `SYNC_MINUTES` นาที บอร์ดอัปเดต + ประกาศอัตโนมัติ (การรันครั้งแรกไม่ประกาศท่วมห้อง)
- แก้ความรู้ของแชทบอทที่ `content/faq.md` (อ่านใหม่ทุกคำถาม ไม่ต้องรีสตาร์ท)

## ข้อควรระวัง
- `.env` และ `data/` ไม่ขึ้น git · ห้ามส่ง token ในแชท ถ้ารั่วให้ Reset Token ทันที
- ห้อง ticket/logs/แจ้งเตือนเป็นของ Staff เท่านั้น ถ้าเปลี่ยนสิทธิ์เอง ระวังเปิดให้คนทั่วไปเห็น
- `PING_EVERYONE=true` ถึงจะ @everyone ตอนประกาศ (ค่าเริ่มต้นปิด)
- บอทไม่ขอ/ไม่รับรหัสผ่าน และไม่เข้าถึงข้อมูลคำสั่งซื้อของลูกค้า
