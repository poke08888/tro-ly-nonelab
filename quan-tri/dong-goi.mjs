#!/usr/bin/env node
// Người quản trị chạy trên máy mình để làm gói. Không cần máy chủ.
import crypto from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { dong, sinhMatKhau } from '../ung-dung/goi.mjs'
import { boDau, LOAI, ngayVN } from '../ung-dung/kho.mjs'
import { urlHopLe } from '../ung-dung/nha.mjs'
import { docThuMuc } from './nap.mjs'

const HD = `node quan-tri/dong-goi.mjs nguoi "<tên>" --quanly <id user> --url <địa chỉ MCP số liệu> --tri-thuc <thư mục> [--ra <thư mục>]
    làm gói cá nhân, in mật khẩu và dòng khoá cho hệ thống số liệu
node quan-tri/dong-goi.mjs tri-thuc --tri-thuc <thư mục> [--ra <thư mục>]
    làm gói cập nhật tri thức dùng chung cho mọi người đã cài
node quan-tri/dong-goi.mjs ds
Thư mục tri thức có bốn thư mục con: ${LOAI.join(', ')}.
Sổ quản trị nằm ở TRO_LY_QT (mặc định ~/.tro-ly-quan-tri), giữ kín và không đưa lên GitHub.`

const { values: o, positionals: [lenh, ten] } = parseArgs({ allowPositionals: true, options: { quanly: { type: 'string' }, url: { type: 'string' }, 'tri-thuc': { type: 'string' }, ra: { type: 'string', default: '.' } } })
const QT = process.env.TRO_LY_QT || join(homedir(), '.tro-ly-quan-tri'), SO = join(QT, 'so.json')
const so = existsSync(SO) ? JSON.parse(readFileSync(SO, 'utf8')) : { khoaTriThuc: crypto.randomBytes(32).toString('base64url'), nguoi: [] }
const luu = () => { mkdirSync(QT, { recursive: true, mode: 0o700 }); writeFileSync(SO, JSON.stringify(so, null, 2), { mode: 0o600 }); chmodSync(SO, 0o600) }

function docTriThuc() {
  const goc = o['tri-thuc']; if (!goc) throw new Error('Thiếu --tri-thuc <thư mục>')
  const la = readdirSync(goc).filter((x) => !x.startsWith('.') && !(LOAI.includes(x) && statSync(join(goc, x)).isDirectory()))
  if (la.length) throw new Error(`Không rõ xếp vào loại nào: ${la.join(', ')}. Chỉ nhận thư mục con ${LOAI.join(', ')}.`)
  const ds = LOAI.flatMap((l) => (existsSync(join(goc, l)) ? docThuMuc(join(goc, l), l) : []))
  if (!ds.some((d) => d.loai === 'luat')) throw new Error('Chưa có luật nào trong thư mục luat, không làm gói.')
  return { ban: ngayVN(), triThuc: ds }
}
const ghi = (f, b) => { mkdirSync(o.ra, { recursive: true }); const p = join(o.ra, f); writeFileSync(p, b, { mode: 0o600 }); return `${p} (${(b.length / 1048576).toFixed(1)} MB)` }

try {
  if (lenh === 'nguoi') {
    if (!ten || !/^\d+$/.test(o.quanly ?? '') || !o.url) throw new Error(HD)
    const t = docTriThuc(), khoa = `tl_${crypto.randomBytes(32).toString('base64url')}`, mk = sinhMatKhau(), slug = boDau(ten).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'nguoi-dung'
    const p = ghi(`${slug}.goi`, dong({ ten, url: urlHopLe(o.url), khoa, khoaTriThuc: so.khoaTriThuc, ...t }, mk))
    so.nguoi = [...so.nguoi.filter((n) => n.ten !== ten), { ten, quanly: Number(o.quanly), nhan: `tro-ly-${slug}`, lam: ngayVN() }]; luu()
    console.log(`Gói      : ${p}, ${t.triThuc.length} đoạn\nMật khẩu : ${mk}\n\nGửi file và mật khẩu qua HAI kênh khác nhau. Mật khẩu không xem lại được, mất thì làm gói mới.\n\nThêm mục này vào QUANLY_MCP_KEYS (chỉ là băm, thay mục cũ của người này nếu có):\ntro-ly-${slug}:${o.quanly}:${crypto.createHash('sha256').update(khoa).digest('hex')}`)
  } else if (lenh === 'tri-thuc') { const t = docTriThuc(); luu(); console.log(`Gói tri thức: ${ghi('tri-thuc.goi', dong(t, so.khoaTriThuc))}, ${t.triThuc.length} đoạn, bản ${t.ban}`)
  } else if (lenh === 'ds') console.table(so.nguoi)
  else console.log(HD)
} catch (e) { console.error(e.message); process.exitCode = 1 }
