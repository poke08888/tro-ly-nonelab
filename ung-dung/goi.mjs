// Gói cá nhân và gói tri thức: nén rồi mã hoá AES-256-GCM. Không có khoá thì không đọc được, sửa một byte thì không mở được.
import crypto from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'

const DAU = Buffer.from('TLNL2')
const TRAN = 200 * 1024 * 1024
const SCRYPT = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }
const khoaTu = (bi, muoi) => crypto.scryptSync(String(bi).trim().normalize('NFC'), muoi, 32, SCRYPT)

/** Mật khẩu máy sinh: 5 nhóm 5 ký tự, bỏ ký tự dễ nhầm. Khoảng 144 bit. */
export function sinhMatKhau() {
  const bang = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  return Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => bang[crypto.randomInt(bang.length)]).join('')).join('-')
}

export function dong(o, bi) {
  const muoi = crypto.randomBytes(16), iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', khoaTu(bi, muoi), iv); c.setAAD(DAU)
  const than = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(o)))), c.final()])
  return Buffer.concat([DAU, muoi, iv, c.getAuthTag(), than])
}

export function mo(b, bi) {
  if (b.length < 50 || !b.subarray(0, 5).equals(DAU)) throw new Error('File này không phải gói trợ lý, hoặc tải về bị hỏng.')
  const d = crypto.createDecipheriv('aes-256-gcm', khoaTu(bi, b.subarray(5, 21)), b.subarray(21, 33)); d.setAAD(DAU); d.setAuthTag(b.subarray(33, 49))
  let tho; try { tho = Buffer.concat([d.update(b.subarray(49)), d.final()]) } catch { throw new Error('Mật khẩu không đúng, hoặc gói không dành cho bạn.') }
  return JSON.parse(gunzipSync(tho, { maxOutputLength: TRAN }).toString('utf8'))
}
