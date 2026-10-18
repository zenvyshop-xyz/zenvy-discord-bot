const env = process.env

const config = {
  token: env.DISCORD_TOKEN,
  clientId: env.DISCORD_CLIENT_ID,
  guildId: env.DISCORD_GUILD_ID,
  staffRoleId: env.STAFF_ROLE_ID || null,
  apiBase: (env.API_BASE || 'https://api.zenvyshop.xyz/api').replace(/\/$/, ''),
  siteUrl: (env.SITE_URL || 'https://zenvyshop.xyz').replace(/\/$/, ''),
  syncMinutes: Math.max(1, Number(env.SYNC_MINUTES) || 5),
  pingEveryone: env.PING_EVERYONE === 'true',
  anthropicKey: env.ANTHROPIC_API_KEY || null,
  chatModel: env.CHAT_MODEL || 'claude-haiku-5-5',
  brand: 0xf59e0b,
}

const missing = ['token', 'clientId', 'guildId'].filter((k) => !config[k])
if (missing.length) {
  console.error(`ขาดค่าใน .env: ${missing.map((k) => ({ token: 'DISCORD_TOKEN', clientId: 'DISCORD_CLIENT_ID', guildId: 'DISCORD_GUILD_ID' })[k]).join(', ')}`)
  process.exit(1)
}

module.exports = config
