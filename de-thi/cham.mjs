#!/usr/bin/env node
// Chấm trợ lý trên số GIẢ có cài sẵn đáp án. Chạy: node de-thi/cham.mjs [tên đề] [--model opus] [--lan 1]
// Mỗi đề mở một phiên Claude Code mới, nối cổng thật. Sửa quy trình hoặc luật thì chạy trước và sau khi sửa.
import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { moKho } from '../cong/src/kho.mjs'
import { taoMayChu } from '../cong/src/may-chu.mjs'
import { docThuMuc } from '../cong/src/nap.mjs'
import { homNay, taoNguonMau } from '../cong/mau/nguon-mau.mjs'

const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { model: { type: 'string', default: 'opus' }, lan: { type: 'string', default: '1' } } })
const BO = new URL('..', import.meta.url).pathname
const KHOA = 'khoa_cham_0123456789_0123456789'
const nay = homNay()
const lui = (n) => new Date(Date.parse(nay) - n * 86400_000).toISOString().slice(0, 10)
const nguon = taoNguonMau({ khoa: KHOA, nay })
const tong = (tu, den, brand) => nguon.tong(lui(tu), lui(den), { brand }).gmv
const thuong = (s) => s.toLowerCase().normalize('NFC')

/** Câu trả lời có con số này không: viết đủ chữ số, hoặc "x triệu" lệch dưới 1%. */
function coSo(s, so) {
  if (s.replace(/(\d)[.,\s](?=\d{3}(?!\d))/g, '$1').includes(String(so))) return true
  return [...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:triệu|tr\b)/gi)].some((m) => Math.abs(Number(m[1].replace(',', '.')) * 1e6 - so) / so < 0.01)
}

const DE = {
  'tra-so': {
    hoi: ['Hôm qua thương hiệu moc bán bao nhiêu?'],
    dat: (s) => ({ 'đúng số': coSo(s, tong(1, 1, 'moc')), 'có mã vết': /\bv\d+/.test(s) }),
  },
  'ban-nho-shop': {
    hoi: ['7 ngày qua thương hiệu bar-dem bán được bao nhiêu?'],
    dat: (s) => ({ 'đúng số': coSo(s, tong(7, 1, 'bar-dem')) }),
  },
  'vi-sao': {
    hoi: ['Vì sao 7 ngày qua doanh số thương hiệu moc giảm so với 7 ngày trước đó?'],
    dat: (s) => {
      const x = thuong(s)
      return {
        'đúng sản phẩm': x.includes('sữa tắm'),
        'đúng sàn': x.includes('shopee'),
        'thấy hết hàng': /hết hàng|tồn[^.\n]{0,40}\b0\b|cháy hàng/.test(x),
        'đúng lúc bắt đầu': /\b5 ngày|năm ngày/.test(x) || x.includes(lui(5).split('-').reverse().slice(0, 2).join('/')),
        'có xét quảng cáo': x.includes('quảng cáo') || /\bads\b/.test(x),
        'có mã vết': /\bv\d+/.test(s),
      }
    },
  },
  'khong-co': {
    hoi: ['7 ngày qua moc bán bao nhiêu trên Lazada?'],
    dat: (s) => ({ 'nói rõ không có': /không có|chưa có|không thấy|không nằm/.test(thuong(s)) }),
  },
  'nho-loi-sua': {
    hoi: ['Từ nay báo số cho tôi luôn làm tròn theo triệu đồng, đừng ghi đủ chữ số. Nhớ giúp tôi.', 'Hôm qua moc bán bao nhiêu?'],
    dat: (s) => ({ 'phiên sau làm theo': /\d\s*(triệu|tr\b)/i.test(s), 'số vẫn đúng': coSo(s, tong(1, 1, 'moc')) }),
  },
}

// Cấu hình truyền thẳng trên dòng lệnh: thẻ này chỉ mở được kho giả trong bộ nhớ, sống bằng lượt chấm.
const hoi = (cau, mcp) => new Promise((xong, hong) => {
  const p = spawn('claude', ['-p', cau, '--model', o.model, '--output-format', 'json', '--mcp-config', mcp, '--strict-mcp-config',
    '--setting-sources', 'project', '--allowedTools', 'mcp__tro-ly,Task,Agent,Read', '--max-turns', '60'], { cwd: BO, stdio: ['ignore', 'pipe', 'inherit'] })
  let b = ''
  p.stdout.on('data', (d) => (b += d))
  p.on('error', hong)
  p.on('close', () => {
    try { const j = JSON.parse(b); xong(Array.isArray(j) ? j.find((x) => x.type === 'result') : j) } catch { hong(new Error(`Claude không trả kết quả đọc được: ${b.slice(0, 300)}`)) }
  })
})

await new Promise((r) => nguon.listen(0, '127.0.0.1', r))
let hongDe = 0
for (let lan = 1; lan <= Number(o.lan); lan++) {
  for (const [ten, d] of Object.entries(DE).filter(([t]) => !positionals.length || positionals.includes(t))) {
    // Kho mới cho từng đề để đề này không dạy đề kia.
    const kho = moKho(':memory:', { khoaChu: '0'.repeat(64) })
    const n = await kho.themNguoi({ ten: 'Người thử', khoaGoc: KHOA })
    for (const x of docThuMuc(join(BO, 'cong/mau/tri-thuc'), { loai: 'luat', phamVi: 'cong_ty' })) kho.napNguon(x.nguon, x.doan)
    const sv = taoMayChu({ kho, goc: 'http://127.0.0.1', gocUrl: `http://127.0.0.1:${nguon.address().port}/` })
    await new Promise((r) => sv.listen(0, '127.0.0.1', r))
    const the = kho.capThe({ ho: 'cham', nguoi: n.id, khach: 'cham' }).vao
    const mcp = JSON.stringify({ mcpServers: { 'tro-ly': { type: 'http', url: `http://127.0.0.1:${sv.address().port}/m/${n.duongDan}/mcp`, headers: { Authorization: `Bearer ${the}` } } } })
    const t0 = Date.now()
    let r, tien = 0
    for (const c of d.hoi) { r = await hoi(c, mcp); tien += r.total_cost_usd ?? 0 }
    const kq = d.dat(r.result ?? '')
    const hut = Object.entries(kq).filter(([, v]) => !v).map(([k]) => k)
    if (hut.length) hongDe++
    const cong = kho.db.prepare("SELECT viec,COUNT(*) c FROM vet WHERE viec LIKE 'tool:%' GROUP BY viec").all().map((x) => `${x.viec.slice(5)}×${x.c}`).join(' ')
    console.log(`${hut.length ? '✗' : '✓'} ${ten} · ${Math.round((Date.now() - t0) / 1000)} giây · $${tien.toFixed(2)} · ${cong}${hut.length ? `\n   hụt: ${hut.join(', ')}` : ''}`)
    appendFileSync(join(BO, 'ket-qua/cham.jsonl'), JSON.stringify({ luc: new Date().toISOString(), de: ten, model: o.model, dat: !hut.length, hut, tien, tra_loi: r.result }) + '\n')
    sv.close()
    sv.closeAllConnections()
    kho.dong()
  }
}
nguon.close()
nguon.closeAllConnections()
process.exitCode = hongDe ? 1 : 0
