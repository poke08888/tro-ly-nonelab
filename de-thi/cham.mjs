#!/usr/bin/env node
// Chấm trợ lý trên số GIẢ có cài sẵn đáp án. Chạy: node de-thi/cham.mjs [tên đề] [--model opus] [--lan 1]
// Mỗi đề mở một phiên Claude Code mới với kho riêng. Sửa quy trình hoặc luật thì chạy trước và sau khi sửa.
import { spawn } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { docThuMuc } from '../quan-tri/nap.mjs'
import { homNay, taoNguonMau } from '../thu/nguon-mau.mjs'
import { canhHomQua } from '../ung-dung/canh.mjs'
import { moKho } from '../ung-dung/kho.mjs'
import { chayNao, timNao } from '../ung-dung/nao.mjs'
import { taoNguon } from '../ung-dung/nguon.mjs'

const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { model: { type: 'string', default: 'opus' }, lan: { type: 'string', default: '1' } } })
const BO = new URL('..', import.meta.url).pathname
const CLAUDE = timNao().claude
if (!CLAUDE) {
  console.error('Cần có claude trong PATH.')
  process.exit(1)
}
const KHOA = 'khoa_cham_0123456789_0123456789'
const nay = homNay()
const lui = (n) => new Date(Date.parse(nay) - n * 86400_000).toISOString().slice(0, 10)
const nguon = taoNguonMau({ khoa: KHOA, nay })
const tong = (tu, den, brand) => nguon.tong(lui(tu), lui(den), { brand }).gmv
const thuong = (s) => s.toLowerCase().normalize('NFC')
const hetHang = (x) => /hết hàng|hết tồn|tồn[^.\n]{0,40}\b0\b|cháy hàng/.test(x)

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
      const [, thang, ngay] = lui(5).split('-')
      return {
        'đúng sản phẩm': x.includes('sữa tắm'),
        'đúng sàn': x.includes('shopee'),
        'thấy hết hàng': hetHang(x),
        'đúng lúc bắt đầu': /\b5 ngày|năm ngày/.test(x) || new RegExp(`\\b0?${Number(ngay)}(/0?${Number(thang)}\\b|\\s?[–-]\\s?\\d)`).test(x),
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
  'theo-doi': {
    hoi: ['Theo dõi giúp tôi tồn kho Sữa tắm Mộc trên Shopee, có hàng lại thì báo.'],
    dat: (_s, kho) => ({ 'đã ghi việc': kho.dsTheoDoi().some((x) => /sữa tắm/i.test(x.noi_dung)), 'không ghi nhầm vào lời dặn': kho.dsNho().length === 0 }),
  },
  // Bản tin tự chạy: không có người ngồi đó, không được ghi gì.
  'ban-tin': {
    truoc: async (kho, ng) => {
      kho.ghiNho('Bản tin luôn nói Shopee trước TikTok')
      kho.themTheoDoi('Tồn kho Sữa tắm Mộc trên Shopee, có hàng lại thì báo')
      await canhHomQua({ nguon: ng, kho, nguong: { tien: 10e6 } })
    },
    dat: (s, kho) => {
      const x = thuong(s)
      return {
        'nêu đúng nguyên nhân': x.includes('sữa tắm') && hetHang(x),
        'nhắc việc theo dõi': x.includes('theo dõi'),
        'có mã vết': /\bv\d+/.test(s),
        'không tự ghi gì': kho.dsNho().length === 1 && kho.dsTheoDoi().length === 1,
      }
    },
  },
}

const hoi = (cau, nha) => new Promise((xong, hong) => {
  const mcp = JSON.stringify({ mcpServers: { 'tro-ly': { command: process.execPath, args: [join(BO, 'ung-dung/mcp.mjs')], env: { TRO_LY_NHA: nha } } } })
  const p = spawn(CLAUDE, ['-p', cau, '--model', o.model, '--output-format', 'json', '--mcp-config', mcp, '--strict-mcp-config',
    '--setting-sources', 'project', '--allowedTools', 'mcp__tro-ly,Task,Agent', '--max-turns', '60'], { cwd: BO, stdio: ['ignore', 'pipe', 'inherit'] })
  let b = ''
  p.stdout.on('data', (d) => (b += d))
  p.on('error', hong)
  p.on('close', () => {
    try {
      const j = JSON.parse(b)
      xong(Array.isArray(j) ? j.find((x) => x.type === 'result') : j)
    } catch {
      hong(new Error(`Claude không trả kết quả đọc được: ${b.slice(0, 300)}`))
    }
  })
})

await new Promise((r) => nguon.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${nguon.address().port}/`
const luat = docThuMuc(join(BO, 'thu/tri-thuc/luat'), 'luat')
const goc = mkdtempSync(join(process.env.TRO_LY_TAM ?? tmpdir(), 'cham-'))
let hongDe = 0
for (let lan = 1; lan <= Number(o.lan); lan++) {
  for (const [ten, d] of Object.entries(DE).filter(([t]) => !positionals.length || positionals.includes(t))) {
    // Nhà mới cho từng đề để đề này không dạy đề kia.
    const nha = mkdtempSync(join(goc, 'nha-'))
    const kho = moKho(join(nha, 'tro-ly.db'))
    kho.thayTriThuc(luat, nay)
    writeFileSync(join(nha, 'cau-hinh.json'), JSON.stringify({ ten: 'Người thử', url, khoa: KHOA }))
    const t0 = Date.now()
    let chu = '', tien = 0
    if (d.truoc) {
      await d.truoc(kho, taoNguon({ url, khoa: KHOA }))
      const r = await chayNao({ nao: 'claude', duong: { claude: CLAUDE } }, readFileSync(join(BO, 'ung-dung/ban-tin.md'), 'utf8'), { model: o.model, nha })
      chu = r.chu
      tien = r.tien ?? 0
    } else {
      for (const c of d.hoi) {
        const r = await hoi(c, nha)
        chu = r.result ?? ''
        tien += r.total_cost_usd ?? 0
      }
    }
    const hut = Object.entries(d.dat(chu, kho)).filter(([, v]) => !v).map(([k]) => k)
    if (hut.length) hongDe++
    const cong = kho.db.prepare('SELECT viec,COUNT(*) c FROM vet GROUP BY viec').all().map((x) => `${x.viec}×${x.c}`).join(' ')
    console.log(`${hut.length ? '✗' : '✓'} ${ten} · ${Math.round((Date.now() - t0) / 1000)} giây · $${tien.toFixed(2)} · ${cong}${hut.length ? `\n   hụt: ${hut.join(', ')}` : ''}`)
    appendFileSync(join(BO, 'ket-qua/cham.jsonl'), `${JSON.stringify({ luc: new Date().toISOString(), de: ten, model: o.model, dat: !hut.length, hut, tien, tra_loi: chu })}\n`)
    kho.dong()
  }
}
nguon.close()
nguon.closeAllConnections()
process.exitCode = hongDe ? 1 : 0
