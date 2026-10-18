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
  // ผู้ให้บริการ AI หลายค่าย: ใส่ key เฉพาะค่ายที่ใช้ ลำดับสำรองตาม AI_PROVIDERS
  aiOrder: (env.AI_PROVIDERS || 'anthropic,openai,gemini,custom').split(',').map((s) => s.trim()).filter(Boolean),
  ai: {
    anthropic: { key: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL || env.CHAT_MODEL || 'claude-haiku-5-5' },
    openai: { key: env.OPENAI_API_KEY, model: env.OPENAI_MODEL || 'gpt-4o-mini' },
    gemini: { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || 'gemini-2.0-flash' },
    // ค่ายที่เข้ากันได้กับ OpenAI เช่น DeepSeek, Groq, OpenRouter, Ollama
    custom: { key: env.CUSTOM_API_KEY, model: env.CUSTOM_MODEL, baseUrl: (env.CUSTOM_BASE_URL || '').replace(/\/$/, '') },
  },
  brand: 0xf59e0b,
}

const missing = ['token', 'clientId', 'guildId'].filter((k) => !config[k])
if (missing.length) {
  console.error(`ขาดค่าใน .env: ${missing.map((k) => ({ token: 'DISCORD_TOKEN', clientId: 'DISCORD_CLIENT_ID', guildId: 'DISCORD_GUILD_ID' })[k]).join(', ')}`)
  process.exit(1)
}

module.exports = config
