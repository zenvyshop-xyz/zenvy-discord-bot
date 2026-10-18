const {
  ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder, MessageFlags,
} = require('discord.js')
const { state, save } = require('./state')
const { embed, ch, safeSend, isStaff } = require('./util')

const MAX_OPEN_PER_TYPE = 1 // เปิดได้ประเภทละ 1 ticket ต่อคน

// ประเภท ticket: ปุ่ม/ฟอร์ม/ชื่อห้องต่างกัน (order: 'req' บังคับ, 'opt' ไม่บังคับ)
const TYPES = {
  problem: { label: 'แจ้งปัญหา', emoji: '🛠️', style: ButtonStyle.Primary, order: 'opt', subject: true, detailLabel: 'รายละเอียดปัญหา (ห้ามใส่รหัสผ่าน)', hint: 'เช่น ล็อกอินไม่ได้ เว็บมีปัญหา' },
  claim: { label: 'เคลมสินค้า', emoji: '🛡️', style: ButtonStyle.Danger, order: 'req', subject: false, detailLabel: 'อาการที่พบ (ห้ามใส่รหัสผ่าน)', hint: 'เช่น บัญชีใช้ไม่ได้ ถูกเตะออก' },
  track: { label: 'ติดตามออเดอร์', emoji: '📦', style: ButtonStyle.Success, order: 'req', subject: false, detailLabel: 'สิ่งที่อยากทราบ (ไม่บังคับ)', hint: 'เช่น ชำระแล้วแต่ยังไม่ได้รับของ' },
}
const topicFor = (userId, type) => `ticket:${userId}:${type}`
const ownerOf = (channel) => (channel.topic?.startsWith('ticket:') ? channel.topic.split(':')[1] : null)

const controls = (claimed) =>
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:claim').setLabel(claimed ? 'รับเรื่องแล้ว' : 'รับเรื่อง').setEmoji('🙋').setStyle(ButtonStyle.Success).setDisabled(!!claimed),
    new ButtonBuilder().setCustomId('ticket:close').setLabel('ปิด Ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger),
  )

function openModal(interaction, type) {
  const t = TYPES[type]
  const modal = new ModalBuilder().setCustomId(`ticket:submit:${type}`).setTitle(t.label)
  const row = (id, label, style, required, max, ph) =>
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(max).setPlaceholder(ph || ''))
  const rows = []
  if (t.subject) rows.push(row('subject', 'หัวข้อปัญหา', TextInputStyle.Short, true, 80, t.hint))
  rows.push(row('order', t.order === 'req' ? 'เลขคำสั่งซื้อ' : 'เลขคำสั่งซื้อ (ถ้ามี)', TextInputStyle.Short, t.order === 'req', 40, 'เช่น 1234'))
  rows.push(row('detail', t.detailLabel, TextInputStyle.Paragraph, type !== 'track', 1000, type === 'track' ? t.hint : ''))
  return interaction.showModal(modal.addComponents(...rows))
}

async function submit(interaction, type) {
  const t = TYPES[type]
  const guild = interaction.guild
  const user = interaction.user
  const category = guild.channels.cache.get(state.channels.ticketCategory)
  if (!category) return interaction.reply({ content: 'ระบบ ticket ยังไม่พร้อม (ให้แอดมินรัน /setup)', flags: MessageFlags.Ephemeral })

  const dup = guild.channels.cache.filter((c) => c.parentId === category.id && c.topic === topicFor(user.id, type))
  if (dup.size >= MAX_OPEN_PER_TYPE)
    return interaction.reply({ content: `คุณมี ticket "${t.label}" ที่เปิดอยู่แล้ว: ${dup.first()}`, flags: MessageFlags.Ephemeral })

  await interaction.deferReply({ flags: MessageFlags.Ephemeral })
  const order = interaction.fields.getTextInputValue('order').trim() || '-'
  const detail = interaction.fields.getTextInputValue('detail').trim() || '-'
  const subject = t.subject ? interaction.fields.getTextInputValue('subject') : order !== '-' ? `ออเดอร์ ${order}` : t.label

  state.ticketCounter += 1
  save()
  const num = String(state.ticketCounter).padStart(4, '0')
  const name = `${type}-${num}-${user.username}`.toLowerCase().replace(/[^a-z0-9฀-๿-]/g, '').slice(0, 90)
  const channel = await guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: category.id,
    topic: topicFor(user.id, type),
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      { id: user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] },
      { id: state.staffRoleId, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageMessages] },
    ],
    reason: `ticket ${t.label} ของ ${user.tag}`,
  })

  await channel.send({
    content: `${user} <@&${state.staffRoleId}>`,
    allowedMentions: { users: [user.id], roles: [state.staffRoleId] },
    embeds: [
      embed()
        .setTitle(`${t.emoji} ${t.label} #${num}: ${subject}`)
        .addFields({ name: 'ผู้แจ้ง', value: `${user} (${user.id})`, inline: true }, { name: 'ประเภท', value: t.label, inline: true }, { name: 'เลขคำสั่งซื้อ', value: order, inline: true }, { name: 'รายละเอียด', value: detail })
        .setFooter({ text: 'ทีมงานจะตอบกลับโดยเร็ว · ห้ามส่งรหัสผ่านในห้องนี้' }),
    ],
    components: [controls(false)],
  })
  await safeSend(ch(guild, 'ticketLogs'), { embeds: [embed().setTitle(`📂 เปิด Ticket: ${t.label}`).setDescription(`#${num} ${channel} โดย ${user}\nออเดอร์: ${order}\nหัวข้อ: ${subject}`)] })
  await interaction.editReply({ content: `เปิด ticket แล้ว: ${channel}` })
}

async function claim(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: 'เฉพาะทีมงาน', flags: MessageFlags.Ephemeral })
  await interaction.update({ components: [controls(true)] })
  await interaction.channel.send({ embeds: [embed().setDescription(`🙋 ${interaction.user} รับเรื่องนี้แล้ว`)] })
}

async function buildTranscript(channel) {
  const all = []
  let before
  for (let i = 0; i < 10; i++) {
    const batch = await channel.messages.fetch({ limit: 100, before })
    if (!batch.size) break
    all.push(...batch.values())
    before = batch.last().id
  }
  all.reverse()
  return all
    .map((m) => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}${m.attachments.size ? ' ' + [...m.attachments.values()].map((a) => a.url).join(' ') : ''}${m.embeds.length && !m.content ? ' [embed]' : ''}`)
    .join('\n')
}

async function close(interaction) {
  const channel = interaction.channel
  const ownerId = ownerOf(channel)
  if (!isStaff(interaction.member) && interaction.user.id !== ownerId)
    return interaction.reply({ content: 'เฉพาะทีมงานหรือเจ้าของ ticket', flags: MessageFlags.Ephemeral })
  await interaction.reply({ content: '🔒 กำลังบันทึกแชทและปิด ticket ใน 5 วินาที...' })

  const text = await buildTranscript(channel).catch((e) => `ดึงแชทไม่สำเร็จ: ${e.message}`)
  const file = new AttachmentBuilder(Buffer.from(text || '(ไม่มีข้อความ)', 'utf8'), { name: `${channel.name}.txt` })
  await safeSend(ch(interaction.guild, 'ticketLogs'), {
    embeds: [embed().setTitle('🔒 ปิด Ticket').setDescription(`${channel.name}\nปิดโดย ${interaction.user}${ownerId ? ` · เจ้าของ <@${ownerId}>` : ''}`)],
    files: [file],
  })
  if (ownerId) {
    const user = await interaction.client.users.fetch(ownerId).catch(() => null)
    await user?.send(`ticket **${channel.name}** ของคุณถูกปิดแล้ว หากยังมีปัญหาเปิดใหม่ได้ที่ห้องแจ้งปัญหา`).catch(() => {})
  }
  setTimeout(() => channel.delete('ปิด ticket').catch(() => {}), 5000)
}

async function handle(interaction) {
  const id = interaction.customId
  if (interaction.isButton()) {
    if (id.startsWith('ticket:open:') && TYPES[id.split(':')[2]]) return openModal(interaction, id.split(':')[2])
    if (id === 'ticket:claim') return claim(interaction)
    if (id === 'ticket:close') return close(interaction)
  }
  if (interaction.isModalSubmit() && id.startsWith('ticket:submit:') && TYPES[id.split(':')[2]]) return submit(interaction, id.split(':')[2])
}

// แผงปุ่มสำหรับห้อง 🎫 (ใช้ใน setup)
const panelButtons = () =>
  new ActionRowBuilder().addComponents(
    ...Object.entries(TYPES).map(([k, t]) => new ButtonBuilder().setCustomId(`ticket:open:${k}`).setLabel(t.label).setEmoji(t.emoji).setStyle(t.style)),
  )

module.exports = { handle, panelButtons }
