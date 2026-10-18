// /setup: สร้างยศ Staff, หมวดและห้องทั้งหมดให้อัตโนมัติ (รันซ้ำได้ ไม่สร้างซ้ำ) แล้ววางแผงต่าง ๆ
const fs = require('node:fs')
const path = require('node:path')
const { ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js')
const config = require('./config')
const { state, save } = require('./state')
const { embed, safeSend } = require('./util')
const products = require('./products')
const { panelButtons } = require('./tickets')

const READ_ONLY = { allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages, P.AddReactions, P.CreatePublicThreads] }

const LAYOUT = [
  {
    category: 'ZENVYSHOP',
    channels: [
      { key: 'announce', name: '📢-ประกาศร้าน', topic: 'ประกาศ สินค้าใหม่ ราคาอัปเดต', mode: 'readonly' },
      { key: 'catalog', name: '🛒-สินค้าและราคา', topic: 'บอร์ดสินค้า ราคา สต็อก อัปเดตอัตโนมัติ', mode: 'readonly' },
      { key: 'howto', name: '📖-วิธีสั่งซื้อ', topic: 'ขั้นตอนการสั่งซื้อ', mode: 'readonly' },
      { key: 'welcome', name: '👋-ยินดีต้อนรับ', topic: 'ต้อนรับสมาชิกใหม่', mode: 'readonly' },
      { key: 'chat', name: '💬-ถามบอท', topic: 'ถามเรื่องร้าน สินค้า ราคา วิธีสั่งซื้อ กับบอท', mode: 'open' },
      { key: 'ticketPanel', name: '🎫-แจ้งปัญหา', topic: 'กดปุ่มเพื่อเปิด ticket แจ้งปัญหา/เคลม', mode: 'readonly' },
    ],
  },
  { category: 'TICKETS', key: 'ticketCategory', private: true, channels: [] },
  {
    category: 'STAFF ONLY',
    private: true,
    channels: [
      { key: 'alerts', name: '🔔-แจ้งเตือน', topic: 'คนเข้า-ออกเซิร์ฟเวอร์ และเหตุการณ์สำคัญ' },
      { key: 'logs', name: '🧾-logs', topic: 'บันทึกข้อความ แก้ไข/ลบ ยศ แบน' },
      { key: 'ticketLogs', name: '📁-ticket-logs', topic: 'บันทึกการเปิด/ปิด ticket และไฟล์แชท' },
    ],
  },
]

function howtoText() {
  return fs.readFileSync(path.join(__dirname, '..', 'content', 'howto.md'), 'utf8')
}

async function ensureStaffRole(guild) {
  let role = state.staffRoleId && guild.roles.cache.get(state.staffRoleId)
  if (!role && config.staffRoleId) role = guild.roles.cache.get(config.staffRoleId)
  if (!role) role = guild.roles.cache.find((r) => r.name === 'Staff')
  if (!role) role = await guild.roles.create({ name: 'Staff', color: config.brand, mentionable: true, reason: 'ZenvyShop bot setup' })
  state.staffRoleId = role.id
  return role
}

async function ensureChannel(guild, def, parent, staff, isPrivate) {
  const existing = state.channels[def.key] && guild.channels.cache.get(state.channels[def.key])
  if (existing) return existing
  const everyone = guild.roles.everyone.id
  const overwrites = isPrivate
    ? [
        { id: everyone, deny: [P.ViewChannel] },
        { id: staff.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
      ]
    : def.mode === 'readonly'
      ? [{ id: everyone, ...READ_ONLY }]
      : []
  const c = await guild.channels.create({
    name: def.name,
    type: ChannelType.GuildText,
    topic: def.topic,
    parent: parent.id,
    permissionOverwrites: overwrites,
    reason: 'ZenvyShop bot setup',
  })
  state.channels[def.key] = c.id
  return c
}

async function postPanels(guild) {
  const howto = guild.channels.cache.get(state.channels.howto)
  const panel = guild.channels.cache.get(state.channels.ticketPanel)
  if (howto) {
    const old = await howto.messages.fetch({ limit: 10 }).catch(() => null)
    for (const m of old?.values() ?? []) if (m.author.id === guild.client.user.id) await m.delete().catch(() => {})
    await safeSend(howto, { embeds: [embed().setTitle('📖 วิธีสั่งซื้อ').setDescription(howtoText())] })
  }
  if (panel) {
    const old = await panel.messages.fetch({ limit: 10 }).catch(() => null)
    for (const m of old?.values() ?? []) if (m.author.id === guild.client.user.id) await m.delete().catch(() => {})
    await safeSend(panel, {
      embeds: [
        embed()
          .setTitle('🎫 ศูนย์ช่วยเหลือ ZenvyShop')
          .setDescription(
            'เลือกปุ่มให้ตรงกับเรื่องของคุณ ระบบจะสร้างห้องส่วนตัวให้คุยกับทีมงาน\n\n' +
              '🛠️ **แจ้งปัญหา** — ใช้งานเว็บ/ระบบไม่ได้ ติดขัดอื่น ๆ\n' +
              '🛡️ **เคลมสินค้า** — สินค้าที่ซื้อใช้ไม่ได้ (ต้องมีเลขคำสั่งซื้อ)\n' +
              '📦 **ติดตามออเดอร์** — ชำระแล้วยังไม่ได้รับของ/ถามสถานะ (ต้องมีเลขคำสั่งซื้อ)\n\n' +
              '⚠️ **ห้ามส่งรหัสผ่านบัญชีของคุณ** ทีมงานไม่เคยขอรหัสผ่าน',
          ),
      ],
      components: [panelButtons()],
    })
  }
}

async function runSetup(guild) {
  await guild.channels.fetch()
  await guild.roles.fetch()
  const staff = await ensureStaffRole(guild)
  for (const group of LAYOUT) {
    const catKey = group.key || `cat:${group.category}`
    let cat = state.channels[catKey] && guild.channels.cache.get(state.channels[catKey])
    if (!cat) {
      cat = await guild.channels.create({
        name: group.category,
        type: ChannelType.GuildCategory,
        permissionOverwrites: group.private
          ? [
              { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
              { id: staff.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageMessages] },
            ]
          : [],
        reason: 'ZenvyShop bot setup',
      })
      state.channels[catKey] = cat.id
    }
    for (const def of group.channels) await ensureChannel(guild, def, cat, staff, !!group.private)
  }
  save()
  await postPanels(guild)
  await products.sync(guild)
  return staff
}

module.exports = { runSetup, postPanels }
