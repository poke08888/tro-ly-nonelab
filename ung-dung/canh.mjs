// Canh số bằng mã, không gọi AI nên không tốn lượt. Chỉ báo khi lệch lớn cả về % lẫn tiền, mỗi chuyện một lần trong ngày.
import { ngayVN } from './kho.mjs'

export const NGUONG = { pct: 40, tien: 20_000_000, adsLan: 1.5, adsTien: 5_000_000, treMax: 180 }
const trieu = (n) => `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} triệu`
const trungVi = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const g = s.length >> 1; return s.length % 2 ? s[g] : (s[g - 1] + s[g]) / 2 }
const lui = (d, n) => new Date(Date.parse(d) - n * 86400_000).toISOString().slice(0, 10)
const lech = (nay, moc, ng) => moc > 0 && Math.abs(nay - moc) >= ng.tien && (Math.abs(nay - moc) / moc) * 100 >= ng.pct
const cau = (ten, nay, moc, soVoi) => `${ten}: ${trieu(nay)}, ${nay < moc ? 'giảm' : 'tăng'} ${Math.round((Math.abs(nay - moc) / moc) * 100)}% so với ${soVoi} (${trieu(moc)})`

/** Trong ngày: từng thương hiệu so cùng giờ hôm qua. */
export async function canhTrongNgay({ nguon, kho, nguong = {} }) {
  const ng = { ...NGUONG, ...nguong }, gio = new Date(kho.gio() + 7 * 3600_000).getUTCHours()
  if (gio < 10) return []
  const r = await nguon.so('hourly', { brand: 'group' })
  const tre = (await nguon.so('freshness', {}).catch(() => null))?.worstMin
  const ra = []
  for (const b of r.byBrand ?? []) {
    if (!lech(b.gmv, b.prevGmv ?? 0, ng)) continue
    const s = `${cau(b.name, b.gmv, b.prevGmv, 'cùng giờ hôm qua')}${tre > ng.treMax ? `. Shop chậm nhất đang trễ ${tre} phút, có thể chưa đủ số` : ''}`
    if (kho.ghiCanhBao(`gio:${b.key}:${b.gmv < b.prevGmv ? 'giam' : 'tang'}`, s)) ra.push(s)
  }
  return ra
}

/** Đầu ngày: hôm qua so trung vị 4 tuần cùng thứ, và tỷ lệ quảng cáo so 14 ngày trước đó. */
export async function canhHomQua({ nguon, kho, nguong = {} }) {
  const ng = { ...NGUONG, ...nguong }, qua = lui(ngayVN(kho.gio()), 1), ra = []
  const bao = (khoa, s) => { if (kho.ghiCanhBao(khoa, s)) ra.push(s) }
  for (const b of (await nguon.so('hourly', { brand: 'group' })).byBrand ?? []) {
    const o = await nguon.so('daily_series', { period: 'custom', start: lui(qua, 28), end: qua, brand: b.key })
    const ngay = new Map((o.series ?? []).map((x) => [x.date, x])), n = ngay.get(qua)
    const moc = trungVi([7, 14, 21, 28].map((k) => ngay.get(lui(qua, k))?.gmv))
    if (!n) { if (moc >= ng.tien) bao(`ngay:${b.key}:thieu`, `${b.name}: chưa có số ngày ${qua}`); continue }
    if (lech(n.gmv, moc ?? 0, ng)) bao(`ngay:${b.key}:gmv`, `Hôm qua ${cau(b.name, n.gmv, moc, 'mức thường của cùng thứ')}`)
    const tyLe = trungVi(Array.from({ length: 14 }, (_, i) => ngay.get(lui(qua, i + 1))).map((x) => (x?.gmv > 0 ? x.ads / x.gmv : NaN)))
    if (n.gmv > 0 && tyLe && n.ads / n.gmv >= tyLe * ng.adsLan && n.ads - tyLe * n.gmv >= ng.adsTien) bao(`ngay:${b.key}:ads`, `Hôm qua ${b.name}: quảng cáo chiếm ${((n.ads / n.gmv) * 100).toFixed(1)}% doanh số, thường ngày ${(tyLe * 100).toFixed(1)}%`)
  }
  return ra
}
