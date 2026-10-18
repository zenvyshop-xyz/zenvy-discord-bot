require('dotenv').config()
const { Client, Events, GatewayIntentBits: I, Partials, REST, Routes, MessageFlags, ActivityType } = require('discord.js')
const config = require('./config')
const commands = require('./commands')
const tickets = require('./tickets')
const logs = require('./logs')
const chat = require('./chat')
const products = require('./products')

const client = new Client({
  intents: [I.Guilds, I.GuildMembers, I.GuildMessages, I.MessageContent, I.GuildModeration],
  partials: [Partials.Message, Partials.Channel],
})

client.once(Events.ClientReady, async () => {
  console.log(`พร้อมใช้งาน: ${client.user.tag}`)
  client.user.setActivity('ZenvyShop · /setup', { type: ActivityType.Watching })
  try {
    await new REST().setToken(config.token).put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands.definitions })
  } catch (e) {
    console.error('ลงทะเบียนคำสั่งไม่สำเร็จ:', e.message)
  }
  products.start(client)
})

client.on('interactionCreate', async (interaction) => {
  try {
    if (interaction.customId?.startsWith('ticket:')) return await tickets.handle(interaction)
    await commands.handle(interaction)
  } catch (e) {
    console.error('interaction ผิดพลาด:', e)
    const msg = { content: 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง', flags: MessageFlags.Ephemeral }
    if (interaction.replied || interaction.deferred) await interaction.followUp(msg).catch(() => {})
    else await interaction.reply(msg).catch(() => {})
  }
})

logs.register(client)
chat.register(client)

process.on('unhandledRejection', (e) => console.error('unhandledRejection:', e))
client.login(config.token)
