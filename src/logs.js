// บันทึกเหตุการณ์ + แจ้งเตือนคนเข้า/ออก
const { AuditLogEvent } = require('discord.js')
const { embed, ch, safeSend } = require('./util')
const { state } = require('./state')

const clip = (s, n = 1000) => (s && s.length > n ? s.slice(0, n) + '…' : s || '(ไม่มีข้อความ)')
const inTicket = (msg) => msg.channel?.parentId && msg.channel.parentId === state.channels.ticketCategory

function register(client) {
  client.on('guildMemberAdd', async (m) => {
    const ageDays = Math.floor((Date.now() - m.user.createdTimestamp) / 86400000)
    const e = embed()
      .setTitle('📥 มีคนเข้าเซิร์ฟเวอร์')
      .setThumbnail(m.user.displayAvatarURL())
      .setDescription(`${m} (${m.user.tag})`)
      .addFields(
        { name: 'อายุบัญชี', value: `<t:${Math.floor(m.user.createdTimestamp / 1000)}:R>${ageDays < 7 ? ' ⚠️ บัญชีใหม่' : ''}`, inline: true },
        { name: 'สมาชิกทั้งหมด', value: String(m.guild.memberCount), inline: true },
      )
      .setFooter({ text: `ID ${m.id}` })
    await safeSend(ch(m.guild, 'alerts'), { embeds: [e] })
    await safeSend(ch(m.guild, 'welcome'), {
      content: `ยินดีต้อนรับ ${m} 🎉 อ่านวิธีสั่งซื้อที่ <#${state.channels.howto}> ถามบอทได้ที่ <#${state.channels.chat}> มีปัญหาเปิด ticket ที่ <#${state.channels.ticketPanel}>`,
      allowedMentions: { users: [m.id] },
    })
  })

  client.on('guildMemberRemove', (m) =>
    safeSend(ch(m.guild, 'alerts'), { embeds: [embed().setTitle('📤 มีคนออกจากเซิร์ฟเวอร์').setDescription(`${m.user?.tag ?? m.id}`).setFooter({ text: `ID ${m.id} · เหลือ ${m.guild.memberCount} คน` })] }),
  )

  client.on('messageDelete', (msg) => {
    if (!msg.guild || msg.author?.bot || inTicket(msg)) return
    safeSend(ch(msg.guild, 'logs'), {
      embeds: [embed().setTitle('🗑️ ข้อความถูกลบ').setDescription(`ห้อง ${msg.channel} · ผู้ส่ง ${msg.author ?? '(ไม่ทราบ)'}\n${clip(msg.content)}`)],
    })
  })

  client.on('messageUpdate', (oldMsg, newMsg) => {
    if (!newMsg.guild || newMsg.author?.bot || inTicket(newMsg) || oldMsg.content === newMsg.content) return
    safeSend(ch(newMsg.guild, 'logs'), {
      embeds: [embed().setTitle('✏️ แก้ไขข้อความ').setDescription(`ห้อง ${newMsg.channel} · ${newMsg.author} · [ไปที่ข้อความ](${newMsg.url})`).addFields({ name: 'ก่อน', value: clip(oldMsg.content, 500) }, { name: 'หลัง', value: clip(newMsg.content, 500) })],
    })
  })

  client.on('guildMemberUpdate', (a, b) => {
    const added = b.roles.cache.filter((r) => !a.roles.cache.has(r.id))
    const removed = a.roles.cache.filter((r) => !b.roles.cache.has(r.id))
    if (!added.size && !removed.size) return
    safeSend(ch(b.guild, 'logs'), {
      embeds: [embed().setTitle('🎭 เปลี่ยนยศ').setDescription(`${b}${added.size ? `\n➕ ${added.map((r) => r.name).join(', ')}` : ''}${removed.size ? `\n➖ ${removed.map((r) => r.name).join(', ')}` : ''}`)],
    })
  })

  const banLog = (title) => async (ban) => {
    const entry = await ban.guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 1 }).then((l) => l.entries.first()).catch(() => null)
    safeSend(ch(ban.guild, 'logs'), { embeds: [embed().setTitle(title).setDescription(`${ban.user.tag} (${ban.user.id})${ban.reason ? `\nเหตุผล: ${ban.reason}` : ''}${entry && title.includes('แบน') && !title.includes('ปลด') ? `\nโดย ${entry.executor}` : ''}`)] })
  }
  client.on('guildBanAdd', banLog('🔨 แบนสมาชิก'))
  client.on('guildBanRemove', banLog('🕊️ ปลดแบน'))
}

module.exports = { register }
