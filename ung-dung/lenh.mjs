#!/usr/bin/env node
// Lệnh tro-ly. Không có tham số thì mở cuộc trò chuyện.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { canhHomQua, canhTrongNgay } from './canh.mjs'
import { mo } from './goi.mjs'
import * as henGio from './hen-gio.mjs'
import { gioVN, moKho, ngayVN } from './kho.mjs'
import { chayNao, thongBao, timNao } from './nao.mjs'
import { BO, docCauHinh, DUONG_KHO, ghiCauHinh, urlHopLe } from './nha.mjs'
import { taoNguon } from './nguon.mjs'
import { ghiNhatKy, lenhThat, WIN } from './win.mjs'

const HD = `tro-ly                      mở trò chuyện
tro-ly codex                mở bằng Codex
tro-ly ban-tin              viết bản tin ngay bây giờ
tro-ly canh                 kiểm số bất thường ngay bây giờ
tro-ly hen-gio bat [7:30]   bản tin mỗi sáng + canh số 2 giờ một lần; "tat" để dừng
tro-ly nho                  xem điều trợ lý đang nhớ; "nho xoa 5", "nho sua 5 <nội dung>"
tro-ly theo-doi             xem việc đang theo dõi; "theo-doi xoa 3"
tro-ly vet v123             xem câu tra đứng sau một con số
tro-ly de-xuat              lấy đề xuất luật chung để gửi người phụ trách
tro-ly cap-nhat [file]      lấy chương trình và tri thức mới
tro-ly kiem-tra             kiểm máy này đã sẵn sàng chưa`

const [lenh = '', ...a] = process.argv.slice(2)
if (WIN && a.includes('--tu-chay')) ghiNhatKy(lenh)
const moTroChuyen = (c, nao, them) => {
  const p = c.duong?.[nao] ?? timNao()[nao]; if (!p) throw new Error(`Chưa thấy ${nao} trên máy này.`)
  const [f, dau] = lenhThat(p); spawn(f, [...dau, ...them], { cwd: BO, stdio: 'inherit' }).on('close', (m) => process.exit(m ?? 0))
}

async function capNhat(c, kho, f) {
  if (!f) {
    const r = spawnSync('git', ['pull', '--ff-only'], { cwd: BO, encoding: 'utf8' }); console.log(r.status ? `Chưa lấy được chương trình mới: ${r.stderr.trim()}` : 'Chương trình: đã là bản mới nhất.')
    f = join(BO, 'goi/tri-thuc.goi'); if (!existsSync(f)) return console.log('Chưa có gói tri thức mới trong repo.')
  }
  const o = mo(readFileSync(resolve(f)), c.khoaTriThuc), dang = kho.moc('ban_tri_thuc')
  if (dang && o.ban < dang) throw new Error(`Gói này (bản ${o.ban}) cũ hơn bản đang dùng (${dang}), không nạp.`)
  kho.thayTriThuc(o.triThuc, o.ban); console.log(`Tri thức: bản ${o.ban}, ${o.triThuc.length} đoạn. Điều bạn đã dặn giữ nguyên.`)
}

async function banTin(c, kho, nguon, tuChay) {
  const canh = await canhHomQua({ nguon, kho, nguong: c.nguong }).then(() => null, (e) => e.message)
  let chu, tien = null
  try { ({ chu, tien } = await chayNao(c, readFileSync(new URL('./ban-tin.md', import.meta.url), 'utf8'), { model: c.model })) } catch (e) {
    // AI hết lượt hay mất mạng thì vẫn có phần chạy bằng mã.
    const ds = kho.dsCanhBao(); chu = `AI chưa viết được bản tin (${e.message}).\n\n${canh ? `Phần canh số cũng chưa chạy được: ${canh}` : ds.length ? `Phần canh số thấy:\n${ds.map((x) => `- ${x.noi_dung}`).join('\n')}` : 'Phần canh số không thấy gì bất thường.'}`
  }
  const d = join(BO, 'ket-qua/ban-tin'), f = join(d, `${ngayVN()}.md`); mkdirSync(d, { recursive: true }); writeFileSync(f, `${chu}\n`)
  if (tuChay) thongBao('Bản tin sáng', chu.split('\n').find((x) => x.trim())?.replace(/[#*]/g, '').trim() ?? 'Đã có bản tin')
  console.log(`${tuChay ? '' : `${chu}\n\n`}Đã lưu ${f}${tien ? ` (tương đương $${tien.toFixed(2)}, trừ vào gói Claude của bạn)` : ''}`)
}

async function chay() {
  if (['-h', '--help', 'giup'].includes(lenh)) return console.log(HD)
  const c = docCauHinh()
  if (lenh === '') return moTroChuyen(c, c.nao, [])
  if (lenh === 'codex' || lenh === 'claude') return moTroChuyen(c, lenh, a)
  const kho = moKho(DUONG_KHO), nguon = taoNguon({ url: urlHopLe(c.url), khoa: c.khoa }), tuChay = a.includes('--tu-chay')
  try {
    switch (lenh) {
      case 'ban-tin': return await banTin(c, kho, nguon, tuChay)
      case 'canh': {
        const ds = await canhTrongNgay({ nguon, kho, nguong: c.nguong })
        if (ds.length) thongBao('Số bất thường', ds.join('; '))
        return console.log(`${gioVN()} ${ds.length ? ds.join('\n') : 'Không có gì mới bất thường.'}`)
      }
      case 'hen-gio':
        if (a[0] === 'bat') { kho.datMoc('hen_gio', ''); henGio.bat(a[1] ?? '7:30', c.duong); kho.datMoc('hen_gio', a[1] ?? '7:30'); return console.log(`Đã bật: bản tin ${a[1] ?? '7:30'} mỗi sáng, canh số từ 10 giờ tới 22 giờ, 2 giờ một lần.`) }
        if (a[0] === 'tat') { henGio.tat(); kho.datMoc('hen_gio', ''); return console.log('Đã tắt.') }
        return console.log(kho.moc('hen_gio') ? `Đang bật, bản tin lúc ${kho.moc('hen_gio')}.` : 'Đang tắt.')
      case 'nho':
        if (a[0] === 'xoa') { kho.xoaNho(a[1]); return console.log(`Đã xoá #${a[1]}.`) }
        if (a[0] === 'sua') { const nd = a.slice(2).join(' ').trim(); if (!nd) throw new Error('Cần nội dung mới'); return console.log(`Đã sửa, số mới #${kho.ghiNho(nd, a[1])}.`) }
        return console.log(kho.dsNho().map((x) => `#${x.id}  ${gioVN(x.tao_luc).slice(0, 10)}  ${x.noi_dung}`).join('\n') || 'Chưa nhớ gì.')
      case 'theo-doi':
        if (a[0] === 'xoa') { kho.xoaTheoDoi(a[1]); return console.log(`Đã bỏ #${a[1]}.`) }
        return console.log(kho.dsTheoDoi().map((x) => `#${x.id}  ${x.noi_dung}${x.den_ngay ? `  (tới ${x.den_ngay})` : ''}`).join('\n') || 'Chưa theo dõi việc gì.')
      case 'vet': { const v = kho.motVet(String(a[0] ?? '').replace(/^v/, '')); if (!v) throw new Error('Không có mã vết này'); return console.log(`${gioVN(v.luc)} · ${v.viec}${v.loi ? ' · LỖI' : ''}\n${v.tham_so}`) }
      case 'de-xuat': {
        const ds = kho.dsDeXuat(); if (!ds.length) return console.log('Không có đề xuất nào chờ gửi.')
        console.log(`Đề xuất luật chung của ${c.ten}:\n${ds.map((x) => `- ${x.noi_dung}${x.boi_canh ? ` (bối cảnh: ${x.boi_canh})` : ''}`).join('\n')}\n\nChép đoạn trên gửi người phụ trách. Những đề xuất này sẽ không hiện lại.`)
        return kho.daGuiDeXuat(ds.map((x) => x.id))
      }
      case 'cap-nhat': return await capNhat(c, kho, a[0])
      case 'kiem-tra': {
        const duong = timNao(); ghiCauHinh({ ...c, duong })
        const so = await nguon.ds().then((d) => `nối được, ${d.length} công cụ`, (e) => `CHƯA: ${e.message}`)
        return console.log(`Người dùng : ${c.ten}\nHệ thống số: ${so}\nTri thức   : bản ${kho.moc('ban_tri_thuc')}\nClaude Code: ${duong.claude ?? 'không thấy'}\nCodex      : ${duong.codex ?? 'không thấy'}\nHẹn giờ    : ${kho.moc('hen_gio') || 'tắt'}`)
      }
      default: throw new Error(`Không có lệnh "${lenh}".\n\n${HD}`)
    }
  } finally { kho.dong() }
}
chay().catch((e) => { console.error(e.message); process.exitCode = 1 })
