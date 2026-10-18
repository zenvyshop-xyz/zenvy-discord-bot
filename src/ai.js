// ผู้ให้บริการ AI หลายค่าย + สำรองอัตโนมัติ (ล้มค่ายแรกจะลองค่ายถัดไป)
const config = require('./config')
const { state } = require('./state')

const MAX_TOKENS = 500
const TIMEOUT = 25000

async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

const openaiShape = (url, key, model, system, user) =>
  post(url, { authorization: `Bearer ${key}` }, {
    model,
    max_completion_tokens: MAX_TOKENS,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  }).then((d) => d.choices?.[0]?.message?.content)

const PROVIDERS = {
  anthropic: {
    label: 'Anthropic (Claude)',
    ready: (c) => !!c.key,
    ask: (c, system, user) =>
      post('https://api.anthropic.com/v1/messages', { 'x-api-key': c.key, 'anthropic-version': '2023-06-01' }, {
        model: c.model, max_tokens: MAX_TOKENS, system, messages: [{ role: 'user', content: user }],
      }).then((d) => d.content?.map((x) => x.text).join('')),
  },
  openai: {
    label: 'OpenAI (GPT)',
    ready: (c) => !!c.key,
    ask: (c, system, user) => openaiShape('https://api.openai.com/v1/chat/completions', c.key, c.model, system, user),
  },
  gemini: {
    label: 'Google (Gemini)',
    ready: (c) => !!c.key,
    ask: (c, system, user) =>
      post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent`, { 'x-goog-api-key': c.key }, {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: MAX_TOKENS },
      }).then((d) => d.candidates?.[0]?.content?.parts?.map((x) => x.text).join('')),
  },
  custom: {
    label: 'Custom (OpenAI-compatible)',
    ready: (c) => !!(c.key && c.baseUrl && c.model),
    ask: (c, system, user) => openaiShape(`${c.baseUrl}/chat/completions`, c.key, c.model, system, user),
  },
}

const configured = () => config.aiOrder.filter((n) => PROVIDERS[n] && PROVIDERS[n].ready(config.ai[n]))

// ลำดับที่จะลอง: ตัวหลักที่ staff เลือก (/ai use) ก่อน ตามด้วยตัวที่เหลือ
function order() {
  const list = configured()
  const first = state.aiPrimary
  return first && list.includes(first) ? [first, ...list.filter((n) => n !== first)] : list
}

async function ask(system, user) {
  const errors = []
  for (const name of order()) {
    try {
      const text = (await PROVIDERS[name].ask(config.ai[name], system, user))?.trim()
      if (text) return { text, provider: name }
      errors.push(`${name}: ตอบว่าง`)
    } catch (e) {
      errors.push(`${name}: ${e.message}`)
    }
  }
  if (errors.length) console.error('AI ล้มทุกค่าย:', errors.join(' | '))
  return null
}

const status = () =>
  config.aiOrder
    .filter((n) => PROVIDERS[n])
    .map((n) => ({ name: n, label: PROVIDERS[n].label, model: config.ai[n].model, ready: PROVIDERS[n].ready(config.ai[n]), primary: order()[0] === n }))

module.exports = { ask, status, configured, PROVIDERS }
