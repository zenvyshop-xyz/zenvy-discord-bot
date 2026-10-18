// "สอน" แชทบอท: ทีมงานเพิ่มคำถาม-คำตอบ/กฎ แล้วบอทใช้ตอบทันที (ไม่ใช่การ fine-tune โมเดล)
const { state, save } = require('./state')

const MAX_ENTRIES = 200
const PROMPT_BUDGET = 8000 // ตัวอักษรที่ใส่เข้า prompt ต่อคำถาม

function add(q, a, by) {
  if (state.knowledge.length >= MAX_ENTRIES) throw new Error(`ความรู้เต็ม (${MAX_ENTRIES} รายการ) ลบอันเก่าด้วย /forget ก่อน`)
  state.knowledgeId += 1
  const entry = { id: state.knowledgeId, q: q.trim(), a: a.trim(), by, at: Date.now() }
  state.knowledge.push(entry)
  save()
  return entry
}

function remove(id) {
  const i = state.knowledge.findIndex((k) => k.id === id)
  if (i < 0) return null
  const [gone] = state.knowledge.splice(i, 1)
  save()
  return gone
}

const tokens = (s) => s.toLowerCase().split(/[\s,.?!/()]+/).filter((w) => w.length > 1)

// ให้คะแนนความเกี่ยวข้อง: คำที่ตรง + ถ้าคำถามอยู่ในประโยคเลย (ภาษาไทยไม่มีเว้นวรรค)
function score(entry, question) {
  const q = question.toLowerCase()
  const eq = entry.q.toLowerCase()
  let s = q.includes(eq) || eq.includes(q) ? 5 : 0
  for (const w of tokens(entry.q)) if (q.includes(w)) s += 1
  return s
}

function relevant(question) {
  return state.knowledge.map((k) => ({ k, s: score(k, question) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.k)
}

// เลือกรายการที่ใส่ใน prompt: ที่เกี่ยวข้องก่อน แล้วเติมที่ใหม่สุดจนเต็มงบ
function forPrompt(question) {
  const picked = []
  const seen = new Set()
  let used = 0
  const push = (k) => {
    const line = `Q: ${k.q}\nA: ${k.a}`
    if (seen.has(k.id) || used + line.length > PROMPT_BUDGET) return
    seen.add(k.id)
    used += line.length
    picked.push(line)
  }
  relevant(question).forEach(push)
  ;[...state.knowledge].reverse().forEach(push)
  return picked.join('\n\n')
}

// คำตอบตรงตัวสำหรับโหมดไม่มี AI: ต้องตรงชัด (คะแนนสูง) ถึงจะตอบ
function bestAnswer(question) {
  const [top] = relevant(question)
  return top && score(top, question) >= 3 ? top.a : null
}

module.exports = { add, remove, forPrompt, bestAnswer }
