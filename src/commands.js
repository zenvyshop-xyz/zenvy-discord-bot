const {
  SlashCommandBuilder, PermissionFlagsBits, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
} = require('discord.js')
const config = require('./config')
const { embed, ch, safeSend, isStaff } = require('./util')
const { runSetup, postPanels } = require('./setup')
const products = require('./products')

const definitions = [
  new SlashCommandBuilder().setName('setup').setDescription('สร้างห้อง/ยศ/แผงทั้งหมดของร้าน (แอดมิน)').setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('announce').setDescription('ประกาศร้าน (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('sync').setDescription('อัปเดตบอร์ดสินค้าทันที (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('panels').setDescription('โพสต์วิธีสั่งซื้อ/ปุ่ม ticket ใหม่ จาก content/howto.md (ทีมงาน)').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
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
