#!/usr/bin/env node
// Lệnh quản trị, chạy trên máy chủ. Khoá và mật khẩu chỉ in một lần, không ghi ra file.
import { parseArgs } from 'node:util'
import { bam, moKho, ngauNhien } from './kho.mjs'
import { docThuMuc } from './nap.mjs'

const HD = `Cách dùng: node src/quan-tri.mjs <lệnh>
  them <tên> --quanly <id user quanly> [--cap lanh_dao|nhan_vien]   tạo người, in link + mật khẩu + dòng khoá cho quanly
  ds                                  danh sách người
  doi-mat-khau <tên>                  cấp mật khẩu mới, đăng xuất mọi máy
  doi-link <tên>                      cấp link mới, link cũ hết dùng được
  khoa <tên> | mo <tên>               khoá có hiệu lực ngay
  nap <thư mục> --loai luat|mau_sql|tai_lieu|lich_su [--pham-vi lanh_dao|cong_ty] [--tien-to <nhãn>]
  de-xuat                             lời sửa đang chờ duyệt
  duyet <id> [--tieu-de ..] [--pham-vi ..] [--thay <id luật cũ>]
  tu-choi <id>
  vet <tên> [--so 50] | xem-vet <mã>  ai đã tra gì`

const { values: o, positionals: [lenh, ...c] } = parseArgs({ allowPositionals: true, options: { quanly: { type: 'string' }, cap: { type: 'string' }, loai: { type: 'string' }, 'pham-vi': { type: 'string' }, 'tien-to': { type: 'string' }, 'tieu-de': { type: 'string' }, thay: { type: 'string' }, so: { type: 'string' } } })
if (!lenh) { console.log(HD); process.exit(0) }
const kho = moKho(process.env.KHO ?? './du-lieu/cong.db', { khoaChu: process.env.KHOA_CHU })
const goc = (process.env.GOC ?? '').replace(/\/+$/, '')
const nguoi = (t) => { const n = kho.nguoiTheoTen(t ?? ''); if (!n) throw new Error(`Không có người tên "${t}"`); return n }
const luc = (t) => (t ? new Date(t + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : 'chưa')
const phamVi = o['pham-vi'] ?? 'lanh_dao'
const ten = c.join(' ')

try {
  switch (lenh) {
    case 'them': {
      if (!ten || !/^\d+$/.test(o.quanly ?? '')) throw new Error('Cần tên và --quanly <id>')
      const khoaGoc = `tl_${ngauNhien(32)}`
      const r = await kho.themNguoi({ ten, cap: o.cap, khoaGoc })
      console.log(`Link riêng : ${goc}/m/${r.duongDan}/mcp\nMật khẩu   : ${r.matKhau}\n\nGửi link và mật khẩu qua HAI kênh khác nhau. Mật khẩu không xem lại được.\n`)
      console.log(`Thêm mục này vào QUANLY_MCP_KEYS của quanly rồi khởi động lại (chỉ là băm, không phải khoá):\ntro-ly-${r.id}:${o.quanly}:${bam(khoaGoc)}`)
      break
    }
    case 'ds': console.table(kho.dsNguoi().map((n) => ({ tên: n.ten, cấp: n.cap, 'đang mở': !!n.mo, 'dùng gần nhất': luc(n.dung_cuoi) }))); break
    case 'doi-mat-khau': console.log(`Mật khẩu mới: ${await kho.doiMatKhau(nguoi(ten).id)}`); break
    case 'doi-link': console.log(`Link mới: ${goc}/m/${kho.doiDuongDan(nguoi(ten).id)}/mcp`); break
    case 'khoa': kho.datMo(nguoi(ten).id, false); console.log('Đã khoá.'); break
    case 'mo': kho.datMo(nguoi(ten).id, true); console.log('Đã mở. Người này phải đăng nhập lại.'); break
    case 'nap': {
      const ds = docThuMuc(c[0], { loai: o.loai, phamVi }); let n = 0
      if (!ds.length) throw new Error(`Không có file nào đọc được trong "${c[0]}" (nhận .md .txt .json .jsonl .sql). Chưa nạp gì.`)
      for (const { nguon, doan } of ds) n += kho.napNguon(`${o['tien-to'] ?? o.loai}/${nguon}`, doan).length
      console.log(`Đã nạp ${n} đoạn từ ${ds.length} file (${o.loai}, ${phamVi}).`); break
    }
    case 'de-xuat': for (const d of kho.dsDeXuat()) console.log(`#${d.id} ${luc(d.tao_luc)} ${d.ten}: ${d.noi_dung}${d.boi_canh ? `\n   bối cảnh: ${d.boi_canh}` : ''}`); break
    case 'duyet': console.log(`Đã duyệt, thành luật #${kho.xuLyDeXuat(c[0], true, { tieuDe: o['tieu-de'], phamVi, thay: o.thay })}.`); break
    case 'tu-choi': kho.xuLyDeXuat(c[0], false); console.log('Đã từ chối.'); break
    case 'vet': for (const v of kho.dsVet(nguoi(ten).id, Number(o.so ?? 50))) console.log(`v${v.id} ${luc(v.luc)} ${v.viec}${v.loi ? ' LỖI' : ''} ${v.ms ?? '-'}ms ${(v.tham_so ?? '').slice(0, 160)}`); break
    case 'xem-vet': { const v = kho.motVet(String(c[0]).replace(/^v/, '')); if (!v) throw new Error('Không có vết này'); console.log(`${v.ten} · ${luc(v.luc)} · ${v.viec}\n${v.tham_so}`); break }
    default: throw new Error(`Không có lệnh "${lenh}"\n${HD}`)
  }
} catch (e) { console.error(e.message); process.exitCode = 1 } finally { kho.dong() }
