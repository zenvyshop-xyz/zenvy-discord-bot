const {
  SlashCommandBuilder, PermissionFlagsBits, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
} = require('discord.js')
const config = require('./config')
const { embed, ch, safeSend, isStaff } = require('./util')
const { runSetup, postPanels } = require('./setup')
const products = require('./products')
const ai = require('./ai')
const knowledge = require('./knowledge')
const { state, save } = require('./state')

const definitions = [
  new SlashCommandBuilder().setName('setup').setDescription('สร้างห้อง/ยศ/แผงทั้งหมดของร้าน (แอดมิน)').setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('announce').setDescription('ประกาศร้าน (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('sync').setDescription('อัปเดตบอร์ดสินค้าทันที (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('panels').setDescription('โพสต์วิธีสั่งซื้อ/ปุ่ม ticket ใหม่ จาก content/howto.md (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('teach').setDescription('สอนแชทบอท: เพิ่มคำถาม-คำตอบ (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('knowledge').setDescription('ดูรายการที่สอนบอทไว้ (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('forget').setDescription('ลบความรู้ที่สอนไว้ (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) => o.setName('id').setDescription('เลขจาก /knowledge').setRequired(true)),
  new SlashCommandBuilder().setName('ai').setDescription('ตั้งค่า AI ของแชทบอท (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((c) => c.setName('status').setDescription('ดูค่ายที่ใช้งานได้และลำดับ'))
    .addSubcommand((c) => c.setName('use').setDescription('เลือกค่ายหลัก (ตัวอื่นเป็นสำรอง)')
      .addStringOption((o) => o.setName('provider').setDescription('ค่าย').setRequired(true).addChoices(
        { name: 'Anthropic (Claude)', value: 'anthropic' }, { name: 'OpenAI (GPT)', value: 'openai' },
        { name: 'Google (Gemini)', value: 'gemini' }, { name: 'Custom (OpenAI-compatible)', value: 'custom' })))
    .addSubcommand((c) => c.setName('rules').setDescription('ตั้งกฎ/บุคลิกเพิ่มเติมของบอท (ฟอร์ม)'))
    .addSubcommand((c) => c.setName('clear-rules').setDescription('ลบกฎเพิ่มเติมทั้งหมด')),
].map((c) => c.toJSON())

const ephemeral = { flags: MessageFlags.Ephemeral }

async function handle(interaction) {
  if (interaction.isChatInputCommand()) {
    const { commandName: name, guild } = interaction
    if (name === 'setup') {
      if (!interaction.memberPermissions.has('Administrator')) return interaction.reply({ content: 'เฉพาะแอดมิน', ...ephemeral })
      await interaction.deferReply(ephemeral)
      try {
        const staff = await runSetup(guild)
        return interaction.editReply(`ตั้งค่าเสร็จแล้ว ✅ ยศทีมงาน: ${staff}\nให้ยศนี้กับแอดมินที่ต้องดู ticket/logs`)
      } catch (e) {
        console.error('setup ผิดพลาด:', e)
        return interaction.editReply(`ตั้งค่าไม่สำเร็จ: ${e.message}\nตรวจว่าบอทมีสิทธิ์ Manage Channels และ Manage Roles และยศบอทอยู่สูงกว่ายศ Staff`)
      }
    }
    if (!isStaff(interaction.member)) return interaction.reply({ content: 'เฉพาะทีมงาน', ...ephemeral })
    if (name === 'sync') {
      await interaction.deferReply(ephemeral)
      await products.sync(guild)
      return interaction.editReply('อัปเดตบอร์ดสินค้าแล้ว')
    }
    if (name === 'panels') {
      await interaction.deferReply(ephemeral)
      await postPanels(guild)
      return interaction.editReply('โพสต์แผงใหม่แล้ว')
    }
    if (name === 'teach') {
      const input = (id, label, style, max) =>
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(true))
      return interaction.showModal(
        new ModalBuilder().setCustomId('teach:submit').setTitle('สอนแชทบอท').addComponents(
          input('q', 'คำถาม/คีย์เวิร์ด (เช่น "เติมเงินยังไง")', TextInputStyle.Short, 150),
          input('a', 'คำตอบที่ถูกต้อง', TextInputStyle.Paragraph, 1500),
        ),
      )
    }
    if (name === 'knowledge') {
      const list = state.knowledge
      if (!list.length) return interaction.reply({ content: 'ยังไม่มีความรู้ที่สอนไว้ ใช้ `/teach`', ...ephemeral })
      const text = list.map((k) => `**#${k.id}** ${k.q}\n└ ${k.a.slice(0, 120).replace(/\n/g, ' ')}${k.a.length > 120 ? '…' : ''}`).join('\n')
      return interaction.reply({ embeds: [embed().setTitle(`🧠 ความรู้ของบอท (${list.length})`).setDescription(text.slice(0, 4000))], ...ephemeral })
    }
    if (name === 'forget') {
      const gone = knowledge.remove(interaction.options.getInteger('id'))
      return interaction.reply({ content: gone ? `ลบ #${gone.id} "${gone.q}" แล้ว` : 'ไม่พบเลขนี้', ...ephemeral })
    }
    if (name === 'ai') {
      const sub = interaction.options.getSubcommand()
      if (sub === 'status') {
        const lines = ai.status().map((p) => `${p.primary ? '⭐' : p.ready ? '✅' : '⚪'} **${p.label}** — ${p.ready ? `\`${p.model}\`${p.primary ? ' (หลัก)' : ' (สำรอง)'}` : 'ยังไม่ได้ใส่ key'}`)
        return interaction.reply({ embeds: [embed().setTitle('🤖 AI ของแชทบอท').setDescription(lines.join('\n') + (ai.configured().length ? '' : '\n\nยังไม่มีค่ายพร้อมใช้ — บอทตอบแบบคีย์เวิร์ด'))
          .addFields({ name: 'กฎเพิ่มเติม', value: state.aiRules ? state.aiRules.slice(0, 900) : '(ไม่มี)' }, { name: 'ความรู้ที่สอน', value: `${state.knowledge.length} รายการ` })], ...ephemeral })
      }
      if (sub === 'use') {
        const p = interaction.options.getString('provider')
        if (!ai.configured().includes(p)) return interaction.reply({ content: 'ค่ายนี้ยังไม่ได้ใส่ key ใน .env', ...ephemeral })
        state.aiPrimary = p
        save()
        return interaction.reply({ content: `ตั้ง ${ai.PROVIDERS[p].label} เป็นค่ายหลักแล้ว`, ...ephemeral })
      }
      if (sub === 'clear-rules') {
        state.aiRules = ''
        save()
        return interaction.reply({ content: 'ลบกฎเพิ่มเติมแล้ว', ...ephemeral })
      }
      if (sub === 'rules') {
        const field = new TextInputBuilder().setCustomId('rules').setLabel('กฎ/บุคลิก (เช่น ลงท้าย "ครับ", ห้ามพูดถึงคู่แข่ง)').setStyle(TextInputStyle.Paragraph).setMaxLength(1500).setRequired(true).setValue(state.aiRules || '')
        return interaction.showModal(new ModalBuilder().setCustomId('ai:rules').setTitle('กฎเพิ่มเติมของบอท').addComponents(new ActionRowBuilder().addComponents(field)))
      }
    }
    if (name === 'announce') {
      const input = (id, label, style, max) =>
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(id !== 'image'))
      return interaction.showModal(
        new ModalBuilder()
          .setCustomId('announce:submit')
          .setTitle('ประกาศร้าน')
          .addComponents(
            input('title', 'หัวข้อ', TextInputStyle.Short, 100),
            input('body', 'เนื้อหา', TextInputStyle.Paragraph, 3500),
            input('image', 'ลิงก์รูป (ไม่บังคับ)', TextInputStyle.Short, 300),
          ),
      )
    }
  }
  if (interaction.isModalSubmit() && interaction.customId === 'teach:submit') {
    if (!isStaff(interaction.member)) return interaction.reply({ content: 'เฉพาะทีมงาน', ...ephemeral })
    try {
      const k = knowledge.add(interaction.fields.getTextInputValue('q'), interaction.fields.getTextInputValue('a'), interaction.user.id)
      return interaction.reply({ content: `สอนบอทแล้ว ✅ #${k.id} — บอทจะใช้ตอบทันที`, ...ephemeral })
    } catch (e) {
      return interaction.reply({ content: e.message, ...ephemeral })
    }
  }
  if (interaction.isModalSubmit() && interaction.customId === 'ai:rules') {
    if (!isStaff(interaction.member)) return interaction.reply({ content: 'เฉพาะทีมงาน', ...ephemeral })
    state.aiRules = interaction.fields.getTextInputValue('rules').trim()
    save()
    return interaction.reply({ content: 'บันทึกกฎเพิ่มเติมแล้ว ✅', ...ephemeral })
  }
  if (interaction.isModalSubmit() && interaction.customId === 'announce:submit') {
    if (!isStaff(interaction.member)) return interaction.reply({ content: 'เฉพาะทีมงาน', ...ephemeral })
    const e = embed().setTitle(`📢 ${interaction.fields.getTextInputValue('title')}`).setDescription(interaction.fields.getTextInputValue('body'))
    const image = interaction.fields.getTextInputValue('image')
    if (/^https:\/\//.test(image)) e.setImage(image)
    const sent = await safeSend(ch(interaction.guild, 'announce'), {
      content: config.pingEveryone ? '@everyone' : undefined,
      embeds: [e],
      allowedMentions: { parse: config.pingEveryone ? ['everyone'] : [] },
    })
    return interaction.reply({ content: sent ? `ประกาศแล้ว: ${sent.url}` : 'ส่งไม่สำเร็จ (ยังไม่ได้รัน /setup?)', ...ephemeral })
  }
}

module.exports = { definitions, handle }
