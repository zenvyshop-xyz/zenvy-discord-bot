const { EmbedBuilder } = require('discord.js')
const config = require('./config')
const { state } = require('./state')

const baht = (n) => `฿${Number(n).toLocaleString('th-TH')}`
const planText = (p) => `${p.days} วัน${p.label ? ` (${p.label})` : ''}`
const embed = () => new EmbedBuilder().setColor(config.brand).setTimestamp()
const ch = (guild, key) => (state.channels[key] ? guild.channels.cache.get(state.channels[key]) : null)

// ส่งข้อความโดยไม่ให้บอทล้มถ้าห้องหายหรือไม่มีสิทธิ์
async function safeSend(channel, payload) {
  if (!channel) return null
  try {
    return await channel.send(payload)
  } catch (e) {
    console.error(`ส่งข้อความไป #${channel.name} ไม่ได้:`, e.message)
    return null
  }
}

const isStaff = (member) =>
  !!member && (member.permissions.has('Administrator') || (state.staffRoleId && member.roles.cache.has(state.staffRoleId)))

module.exports = { baht, planText, embed, ch, safeSend, isStaff }
