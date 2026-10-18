// ซิงก์สินค้า/ราคา/สต็อกจาก API ของร้าน → อัปเดตบอร์ดในห้อง และประกาศเมื่อมีสินค้าใหม่/ราคาเปลี่ยน/กลับมามีของ
const config = require('./config')
const { state, save } = require('./state')
const { baht, planText, embed, ch, safeSend } = require('./util')

const PER_MESSAGE = 5 // 5 embed ต่อข้อความ ไม่ชนลิมิต 6000 ตัวอักษร

async function fetchProducts() {
  const out = []
  for (let offset = 0; offset < 500; offset += 100) {
    const res = await fetch(`${config.apiBase}/products?limit=100&offset=${offset}`, { signal: AbortSignal.timeout(15000) })
    if (!res.ok) throw new Error(`API ${res.status}`)
    const data = await res.json()
    out.push(...data.products)
    if (out.length >= data.total || !data.products.length) break
  }
  return out
}

const imageUrl = (p) => {
  const img = p.images?.[0]
  if (!img) return null
  return img.startsWith('http') ? img : `${config.siteUrl}${img}`
}

function productEmbed(p) {
  const lines = p.plans.map((pl) => {
    const old = pl.originalPrice && pl.originalPrice > pl.price ? ` ~~${baht(pl.originalPrice)}~~` : ''
    return `${pl.inStock ? '✅' : '❌'} ${planText(pl)} — **${baht(pl.price)}**${old}`
  })
  const e = embed()
    .setTitle(`${p.inStock ? '🟢' : '🔴'} ${p.name}`)
    .setURL(`${config.siteUrl}/products/${p.slug}`)
    .setDescription(lines.join('\n') || 'ยังไม่มีแพ็กเกจ')
    .setFooter({ text: p.inStock ? 'พร้อมขาย' : 'สินค้าหมดชั่วคราว' })
  const img = imageUrl(p)
  if (img) e.setThumbnail(img)
  return e
}

// ข้อความ "ประกาศ" รูปแบบเดียวกันทุกเหตุการณ์
const snapshotOf = (products) =>
  Object.fromEntries(
    products.map((p) => [p.slug, { name: p.name, plans: Object.fromEntries(p.plans.map((pl) => [pl.id, { t: planText(pl), price: pl.price, inStock: pl.inStock }])) }]),
  )

function diff(prev, next) {
  const events = []
  for (const [slug, p] of Object.entries(next)) {
    const old = prev[slug]
    if (!old) {
      events.push({ type: 'new', slug, name: p.name })
      continue
    }
    for (const [id, pl] of Object.entries(p.plans)) {
      const o = old.plans[id]
      if (!o) events.push({ type: 'plan', slug, name: p.name, text: `เพิ่มแพ็กเกจ ${pl.t} — ${baht(pl.price)}` })
      else if (o.price !== pl.price) {
        const down = pl.price < o.price
        events.push({ type: 'price', slug, name: p.name, text: `${down ? '📉' : '📈'} ${pl.t}: ${baht(o.price)} → **${baht(pl.price)}**` })
      } else if (!o.inStock && pl.inStock) events.push({ type: 'restock', slug, name: p.name, text: `✅ ${pl.t} กลับมามีของแล้ว` })
    }
  }
  return events
}

async function announceEvents(guild, events, byslug) {
  const channel = ch(guild, 'announce')
  if (!channel || !events.length) return
  const ping = config.pingEveryone ? '@everyone' : undefined
  for (const ev of events.slice(0, 10)) {
    const p = byslug.get(ev.slug)
    const e = embed().setURL(`${config.siteUrl}/products/${ev.slug}`)
    if (ev.type === 'new') {
      e.setTitle(`🆕 สินค้าใหม่: ${ev.name}`).setDescription(productEmbed(p).data.description)
    } else {
      const title = { price: '💸 ราคาอัปเดต', restock: '📦 กลับมามีของ', plan: '➕ แพ็กเกจใหม่' }[ev.type]
      e.setTitle(`${title}: ${ev.name}`).setDescription(ev.text)
    }
    const img = p && imageUrl(p)
    if (img) e.setThumbnail(img)
    await safeSend(channel, { content: ping, embeds: [e], allowedMentions: { parse: config.pingEveryone ? ['everyone'] : [] } })
  }
}

// อัปเดตบอร์ดสินค้า: แก้ข้อความเดิมแทนการโพสต์ใหม่ ไม่รก
async function renderBoard(guild, products) {
  const channel = ch(guild, 'catalog')
  if (!channel) return
  const chunks = []
  for (let i = 0; i < products.length; i += PER_MESSAGE) chunks.push(products.slice(i, i + PER_MESSAGE).map(productEmbed))
  const header = embed().setTitle('🛒 สินค้าและราคา').setDescription(`อัปเดตอัตโนมัติทุก ${config.syncMinutes} นาที · สั่งซื้อที่ ${config.siteUrl}`)
  chunks[0] = [header, ...(chunks[0] || [])].slice(0, 10)

  const ids = []
  for (let i = 0; i < chunks.length; i++) {
    const id = state.catalogMessages[i]
    let msg = null
    if (id) msg = await channel.messages.fetch(id).catch(() => null)
    if (msg) await msg.edit({ embeds: chunks[i] }).catch((e) => console.error('แก้บอร์ดไม่ได้:', e.message))
    else msg = await safeSend(channel, { embeds: chunks[i] })
    if (msg) ids.push(msg.id)
  }
  for (const id of state.catalogMessages.slice(chunks.length)) {
    const m = await channel.messages.fetch(id).catch(() => null)
    await m?.delete().catch(() => {})
  }
  state.catalogMessages = ids
}

let running = false
async function sync(guild) {
  if (running) return
  running = true
  try {
    const products = await fetchProducts()
    const next = snapshotOf(products)
    const prev = state.snapshot
    await renderBoard(guild, products)
    if (prev) await announceEvents(guild, diff(prev, next), new Map(products.map((p) => [p.slug, p])))
    state.snapshot = next // รอบแรก (ไม่มี snapshot) ตั้งค่าเงียบ ๆ ไม่ประกาศท่วมห้อง
    save()
  } catch (e) {
    console.error('ซิงก์สินค้าไม่สำเร็จ (จะลองใหม่รอบหน้า):', e.message)
  } finally {
    running = false
  }
}

function start(client) {
  const run = () => {
    const guild = client.guilds.cache.get(config.guildId)
    if (guild) sync(guild)
  }
  setTimeout(run, 5000)
  setInterval(run, config.syncMinutes * 60 * 1000)
}

module.exports = { start, sync, fetchProducts, diff, snapshotOf }
