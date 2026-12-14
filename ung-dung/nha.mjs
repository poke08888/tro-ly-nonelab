// Chỗ để dữ liệu trên máy người dùng: ~/.tro-ly, ngoài repo, chỉ tài khoản máy này đọc được.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const BO = fileURLToPath(new URL('..', import.meta.url))
// --nha=… chỉ dùng cho lịch tự chạy trên Windows, vì lịch ở đó không đặt được biến môi trường.
export const NHA = process.argv.find((x) => x.startsWith('--nha='))?.slice(6) || process.env.TRO_LY_NHA || join(homedir(), '.tro-ly')
const CH = join(NHA, 'cau-hinh.json')
export const DUONG_KHO = join(NHA, 'tro-ly.db')

export function docCauHinh() {
  if (!existsSync(CH)) throw new Error('Máy này chưa cài trợ lý. Chạy: node cai-dat.mjs <file gói>')
  return JSON.parse(readFileSync(CH, 'utf8'))
}
export function ghiCauHinh(o) {
  mkdirSync(NHA, { recursive: true, mode: 0o700 }); chmodSync(NHA, 0o700)
  const tam = `${CH}.moi`; writeFileSync(tam, JSON.stringify(o, null, 2), { mode: 0o600 }); renameSync(tam, CH)
}
export function urlHopLe(u) {
  const x = new URL(u)
  if (x.username || x.password || !(x.protocol === 'https:' || (x.protocol === 'http:' && x.hostname === '127.0.0.1'))) throw new Error('Địa chỉ hệ thống số liệu trong gói không hợp lệ.')
  return x.href
}
