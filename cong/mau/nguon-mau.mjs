// Nguồn số GIẢ để thử và chấm, cùng tên công cụ và cùng kiểu bảng với hệ thống thật. Không có số liệu công ty.
// Có cài sẵn: (1) tuần này sụt vì "Sữa tắm Mộc" hết hàng trên Shopee 5 ngày; quảng cáo tăng chỉ là nhiễu.
// (2) Sản phẩm "Bar Đêm" bán nhờ shop Mộc nhưng thuộc thương hiệu bar-dem.
import http from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

export const homNay = (t = Date.now()) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10)
const cong = (d, n) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10)
const SHOP = [{ id: 1, platform: 'tiktok', brand: 'moc', ten: 'Mộc TikTok' }, { id: 2, platform: 'shopee', brand: 'moc', ten: 'Mộc Shopee' }, { id: 3, platform: 'tiktok', brand: 'la-xanh', ten: 'Lá Xanh TikTok' }]
const SP = [
  { id: 'P1', ten: 'Sữa tắm Mộc 500ml', gia: 200_000, shop: { 1: 100, 2: 150 } },
  { id: 'P2', ten: 'Dầu gội Mộc 300ml', gia: 150_000, shop: { 1: 80, 2: 40 } },
  { id: 'P3', ten: 'Set quà Bar Đêm', gia: 500_000, shop: { 1: 20 } },
  { id: 'P4', ten: 'Nước rửa mặt Lá Xanh', gia: 120_000, shop: { 3: 90 } },
]
const thuocBrand = (shop, ten) => (/bar đêm/i.test(ten) ? 'bar-dem' : shop.brand)

export function dungDb(nay = homNay()) {
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE daily_data(shop_id INT, platform TEXT, date TEXT, data TEXT, PRIMARY KEY(shop_id,platform,date));
    CREATE TABLE product_daily(shop_id INT, platform TEXT, product_id TEXT, date TEXT, brand TEXT, data TEXT);
    CREATE TABLE ton_kho(date TEXT, platform TEXT, product_id TEXT, name TEXT, ton INT);`)
  for (let i = 60; i >= 1; i--) {
    const d = cong(nay, -i)
    for (const s of SHOP) {
      let gmv = 0, don = 0
      for (const p of SP.filter((p) => p.shop[s.id])) {
        const het = p.id === 'P1' && s.id === 2 && i <= 5
        const sl = het ? 0 : p.shop[s.id] + ((i * 7 + p.id.charCodeAt(1)) % 5) - 2
        gmv += sl * p.gia; don += sl
        db.prepare('INSERT INTO product_daily VALUES(?,?,?,?,?,?)').run(s.id, s.platform, p.id, d, thuocBrand(s, p.ten), JSON.stringify({ name: p.ten, gmv: sl * p.gia, orders: sl, unitsSold: sl, impressions: het ? 900 : sl * 60 }))
        db.prepare('INSERT INTO ton_kho VALUES(?,?,?,?,?)').run(d, s.platform, p.id, p.ten, het ? 0 : 800 + i * 3)
      }
      const ads = Math.round(gmv * 0.2) + (s.id === 1 && i <= 7 ? 1_500_000 : 0)
      db.prepare('INSERT INTO daily_data VALUES(?,?,?,?)').run(s.id, s.platform, d, JSON.stringify({ gmv, orders: don, ads, cancelled: Math.round(don * 0.08) }))
    }
  }
  return db
}

function ky(a, nay) {
  const p = a.period ?? '7d'
  if (p === 'custom') return [a.start, a.end]
  if (p === 'yesterday') return [cong(nay, -1), cong(nay, -1)]
  const n = { '7d': 7, '30d': 30 }[p]; if (!n) throw new Error('Bản mẫu chỉ có yesterday, 7d, 30d, custom')
  return [cong(nay, -n), cong(nay, -1)]
}
const S = (d) => ({ type: 'string', description: d })
const CHUNG = { period: S('yesterday | 7d | 30d | custom'), start: S('YYYY-MM-DD'), end: S('YYYY-MM-DD'), brand: S('key thương hiệu, bỏ trống = tất cả'), platform: S('all | tiktok | shopee') }
const TOOL = [
  ['list_brands_shops', 'Danh sách thương hiệu và shop.', {}], ['overview', 'Tổng quan theo kỳ: GMV, đơn, quảng cáo, huỷ, so kỳ trước cùng độ dài.', CHUNG],
  ['daily_series', 'GMV, đơn, quảng cáo theo từng ngày.', CHUNG], ['top_products', 'Sản phẩm bán chạy theo kỳ, kèm kỳ trước.', CHUNG],
  ['freshness', 'Dữ liệu cập nhật tới lúc nào.', {}], ['sql_schema', 'Lược đồ bảng cho run_sql.', {}], ['run_sql', 'Một câu SELECT/WITH chỉ đọc, tối đa 200 dòng.', { sql: S('Câu SQL') }],
]

export function taoNguonMau({ khoa, nay = homNay() }) {
  const db = dungDb(nay); const goi = []
  const dong = (tu, den, a) => db.prepare('SELECT date,platform,product_id,brand,shop_id,data FROM product_daily WHERE date BETWEEN ? AND ?').all(tu, den).map((r) => ({ ...r, ...JSON.parse(r.data) })).filter((r) => (!a.brand || r.brand === a.brand) && (!a.platform || a.platform === 'all' || r.platform === a.platform))
  const adsCua = (tu, den, a) => db.prepare('SELECT shop_id,platform,data FROM daily_data WHERE date BETWEEN ? AND ?').all(tu, den).filter((r) => (!a.brand || SHOP.find((s) => s.id === r.shop_id).brand === a.brand) && (!a.platform || a.platform === 'all' || r.platform === a.platform)).reduce((x, r) => x + JSON.parse(r.data).ads, 0)
  const tong = (tu, den, a) => { const d = dong(tu, den, a); return { tu, den, gmv: d.reduce((x, r) => x + r.gmv, 0), don: d.reduce((x, r) => x + r.orders, 0), ads: adsCua(tu, den, a) } }
  const truoc = (tu, den) => { const n = (Date.parse(den) - Date.parse(tu)) / 86400_000 + 1; return [cong(tu, -n), cong(tu, -1)] }
  const chay = {
    list_brands_shops: () => ({ shops: SHOP, ghi_chu: 'Set quà Bar Đêm bán trong shop Mộc TikTok nhưng thuộc bar-dem' }),
    overview: (a) => { const [t, d] = ky(a, nay); return { ky_nay: tong(t, d, a), ky_truoc: tong(...truoc(t, d), a) } },
    daily_series: (a) => { const [t, d] = ky(a, nay); const ra = []; for (let x = t; x <= d; x = cong(x, 1)) ra.push({ ngay: x, ...tong(x, x, a), tu: undefined, den: undefined }); return ra },
    top_products: (a) => { const [t, d] = ky(a, nay); const g = (tu, den) => Object.groupBy(dong(tu, den, a), (r) => `${r.name} | ${r.platform}`); const n = g(t, d), tr = g(...truoc(t, d)); const c = (l) => (l ?? []).reduce((x, r) => x + r.gmv, 0); return Object.keys({ ...n, ...tr }).map((k) => ({ san_pham: k, gmv: c(n[k]), gmv_ky_truoc: c(tr[k]) })).sort((x, y) => y.gmv - x.gmv) },
    freshness: () => ({ du_lieu_toi: `${cong(nay, -1)} 23:59`, tre_phut: 5 }),
    sql_schema: () => "daily_data(shop_id,platform,date,data JSON: gmv,orders,ads,cancelled) · product_daily(shop_id,platform,product_id,date,brand,data JSON: name,gmv,orders,unitsSold,impressions) · ton_kho(date,platform,product_id,name,ton). Đọc JSON bằng json_extract(data,'$.gmv').",
    run_sql: (a) => { if (!/^\s*(select|with)\b/i.test(a.sql ?? '') || /;\s*\S/.test(a.sql) || /\b(insert|update|delete|drop|alter|create|attach|pragma)\b/i.test(a.sql)) return { error: 'Chỉ cho phép một câu SELECT / WITH' }; return { rows: db.prepare(`SELECT * FROM (${a.sql.replace(/;\s*$/, '')}) LIMIT 200`).all() } },
  }
  const sv = http.createServer(async (req, res) => {
    const tra = (ma, o) => { res.writeHead(ma, { 'Content-Type': 'application/json' }); res.end(o ? JSON.stringify(o) : '') }
    if (req.headers.authorization !== `Bearer ${khoa}`) return tra(401, { error: 'sai khoá' })
    let b = ''; for await (const c of req) b += c
    const m = JSON.parse(b); if (m.id == null) return tra(202)
    const ok = (r) => tra(200, { jsonrpc: '2.0', id: m.id, result: r })
    if (m.method === 'tools/list') return ok({ tools: TOOL.map(([name, description, properties]) => ({ name, description, inputSchema: { type: 'object', properties } })) })
    if (m.method !== 'tools/call') return tra(200, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Không hỗ trợ' } })
    const { name, arguments: a = {} } = m.params; goi.push({ name, a })
    let r; try { r = chay[name] ? chay[name](a) : { error: `Không có tool ${name}` } } catch (e) { r = { error: e.message } }
    ok({ content: [{ type: 'text', text: JSON.stringify(r) }], isError: !!r?.error })
  })
  return Object.assign(sv, { goi, tong, db })
}

// Chạy cả bộ mẫu trên máy: nguồn giả + cổng thật + một người dùng thử.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { moKho } = await import('../src/kho.mjs'); const { taoMayChu } = await import('../src/may-chu.mjs'); const { docThuMuc } = await import('../src/nap.mjs')
  const CONG = Number(process.env.CONG ?? 8885)
  const khoa = 'khoa_mau_chi_de_thu_tren_may_0123456789'
  const nguon = taoNguonMau({ khoa }); await new Promise((r) => nguon.listen(0, '127.0.0.1', r))
  const kho = moKho(':memory:', { khoaChu: '0'.repeat(64) })
  const { duongDan, matKhau } = await kho.themNguoi({ ten: 'Người thử', khoaGoc: khoa })
  for (const { nguon: ng, doan } of docThuMuc(new URL('./tri-thuc', import.meta.url).pathname, { loai: 'luat', phamVi: 'cong_ty' })) kho.napNguon(ng, doan)
  const goc = `http://127.0.0.1:${CONG}`
  taoMayChu({ kho, goc, gocUrl: `http://127.0.0.1:${nguon.address().port}/` }).listen(CONG, '127.0.0.1', () => {
    console.log(`Bản mẫu (số giả).\nLink riêng: ${goc}/m/${duongDan}/mcp\nMật khẩu  : ${matKhau}`)
    if (process.env.THE_THU === '1') console.log(`Thẻ thử   : ${kho.capThe({ ho: 'thu', nguoi: 1, khach: 'thu' }).vao}`)
  })
}
