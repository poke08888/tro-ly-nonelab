// Đọc một thư mục tri thức thành các đoạn để đóng gói. Che khoá và mật khẩu lỡ nằm trong tài liệu.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'

const DAI = 3500
const CHE = [
  [/\b(?:sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA\w{12,}|xox[abp]-[\w-]{10,}|AIza[\w-]{30,})\b/g, '[đã che khoá]'],
  [/\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+/g, '[đã che khoá]'],
  [/((?:mật khẩu|mat khau|password|passwd|token|secret|api[_ ]?key)\s*(?:là|[:=])\s*)(["'`]?)[^\s"'`]{6,}\2/gi, '$1[đã che]'],
]
export const cheKhoa = (s) => CHE.reduce((x, [r, t]) => x.replace(r, t), s)

/** Cắt theo tiêu đề; đoạn dài thì cắt tiếp theo dòng trống. */
export function catDoan(chu, ten) {
  const ra = []; let td = ten, gom = []
  const day = () => {
    let x = ''
    for (const k of gom.join('\n').split(/\n\s*\n/).flatMap((k) => (k.length > DAI ? k.match(new RegExp(`[\\s\\S]{1,${DAI}}`, 'g')) : [k]))) {
      if (x && x.length + k.length > DAI) { ra.push([td, x]); x = '' }
      x = x ? `${x}\n\n${k}` : k
    }
    if (x.trim()) ra.push([td, x.trim()]); gom = []
  }
  let trongMa = false
  for (const l of chu.split('\n')) {
    if (/^\s*```/.test(l)) trongMa = !trongMa
    const h = !trongMa && /^#{1,3}\s+(.+)/.exec(l)
    if (h) { day(); td = h[1].trim() === ten ? ten : `${ten} › ${h[1].trim()}` } else gom.push(l)
  }
  day(); return ra.filter(([, x]) => x.length > 20)
}

const ngayTrong = (s) => /(20\d\d-\d\d-\d\d)/.exec(s)?.[1] ?? null

/** → [{ loai, tieuDe, noiDung, nguon, ngay }] */
export function docThuMuc(goc, loai) {
  const ra = []
  const di = (d) => {
    for (const f of readdirSync(d).sort()) {
      const p = join(d, f); if (f.startsWith('.')) continue
      if (statSync(p).isDirectory()) { di(p); continue }
      if (!/\.(md|txt|jsonl?|sql)$/i.test(f)) continue
      const nguon = relative(goc, p), tho = cheKhoa(readFileSync(p, 'utf8')), ten = basename(f).replace(/\.\w+$/, '')
      let cap
      if (/\.jsonl$/i.test(f)) cap = tho.split('\n').filter((l) => l.trim()).map((l) => { let o; try { o = JSON.parse(l) } catch { return null } const ng = ngayTrong(JSON.stringify(o)); return [`${ten}${ng ? ` ${ng}` : ''}`, Object.entries(o).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n'), ng] }).filter(Boolean)
      else { const h1 = /\.md$/i.test(f) && /^#\s+(.+)/m.exec(tho)?.[1]?.trim(); cap = catDoan(tho, h1 || ten).map(([t, x]) => [t, x, ngayTrong(f) ?? ngayTrong(t)]) }
      ra.push(...cap.map(([tieuDe, noiDung, ngay]) => ({ loai, tieuDe: tieuDe.slice(0, 200), noiDung, nguon: `${loai}/${nguon}`, ngay })))
    }
  }
  di(goc); return ra
}
