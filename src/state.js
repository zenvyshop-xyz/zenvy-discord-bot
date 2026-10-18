// เก็บสถานะที่ต้องจำข้ามการรีสตาร์ท (id ห้อง/ข้อความ, snapshot สินค้า, เลข ticket)
const fs = require('node:fs')
const path = require('node:path')

const FILE = path.join(__dirname, '..', 'data', 'state.json')
const DEFAULT = { staffRoleId: null, channels: {}, catalogMessages: [], snapshot: null, ticketCounter: 0, aiPrimary: null, aiRules: '', knowledge: [], knowledgeId: 0 }

let state = { ...DEFAULT }
try {
  state = { ...DEFAULT, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }
} catch {}

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
  const tmp = FILE + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2))
  fs.renameSync(tmp, FILE)
}

module.exports = { state, save }
