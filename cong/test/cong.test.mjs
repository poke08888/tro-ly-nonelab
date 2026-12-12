// Kiểm cổng thật (HTTP) với nguồn số giả. Chạy: npm test
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, before, test } from 'node:test'
import { bam, boDau, moKho } from '../src/kho.mjs'
import { taoMayChu } from '../src/may-chu.mjs'
import { catDoan, cheKhoa } from '../src/nap.mjs'
import { chuyenVeHopLe, HOST_MAC_DINH, khopChuyenVe } from '../src/oauth.mjs'
import { taoNguonMau } from '../mau/nguon-mau.mjs'

let gio = Date.UTC(2026, 11, 13, 3), kho, sv, goc, nguonA, nguonB, A, B
const KA = 'khoa_goc_cua_A_0123456789', KB = 'khoa_goc_cua_B_0123456789'
const CIMD = 'https://claude.ai/oauth/ho-so.json'
let cimdLan = 0
const fetchGia = async (u, o) => {
  if (!String(u).startsWith('https://')) return fetch(u, o)
  cimdLan++; return Response.json({ client_id: CIMD, client_name: 'Claude', redirect_uris: ['http://localhost/callback', 'https://claude.ai/api/mcp/auth_callback', 'https://xau.example/cb'] })
}
before(async () => {
  kho = moKho(':memory:', { khoaChu: 'ab'.repeat(32), gio: () => gio })
  nguonA = taoNguonMau({ khoa: KA }); await new Promise((r) => nguonA.listen(0, '127.0.0.1', r))
  A = { ...(await kho.themNguoi({ ten: 'An', cap: 'lanh_dao', khoaGoc: KA })) }
  B = { ...(await kho.themNguoi({ ten: 'Bình', cap: 'nhan_vien', khoaGoc: KB })) }
  // Cần biết cổng trước khi dựng địa chỉ công khai
  const tam = (await import('node:net')).createServer(); await new Promise((r) => tam.listen(0, '127.0.0.1', r)); const p = tam.address().port; await new Promise((r) => tam.close(r))
  goc = `http://127.0.0.1:${p}`
  sv = taoMayChu({ kho, goc, gocUrl: `http://127.0.0.1:${nguonA.address().port}/`, fetchImpl: fetchGia, ipTuProxy: true }); await new Promise((r) => sv.listen(p, '127.0.0.1', r))
})
after(() => { sv.close(); nguonA.close(); sv.closeAllConnections(); nguonA.closeAllConnections() })

const form = (u, o, h = {}) => fetch(u, { method: 'POST', redirect: 'manual', headers: h, body: new URLSearchParams(o) })
const pkce = () => { const v = crypto.randomBytes(32).toString('base64url'); return { v, c: crypto.createHash('sha256').update(v).digest('base64url') } }
const dangKy = async (n, ve = ['http://127.0.0.1:9/cb']) => (await (await fetch(`${goc}/m/${n.duongDan}/register`, { method: 'POST', body: JSON.stringify({ client_name: '<b>Thử</b>', redirect_uris: ve }) })).json()).client_id
const moTrang = (n, o) => fetch(`${goc}/m/${n.duongDan}/authorize?${new URLSearchParams({ response_type: 'code', code_challenge_method: 'S256', state: 's 1', resource: `${goc}/m/${n.duongDan}/mcp`, ...o })}`, { redirect: 'manual' })
const layYc = (t) => /name="yc" value="([^"]+)"/.exec(t)?.[1]
async function layMa(n, { ve = 'http://127.0.0.1:55/cb', khach, ip = '1.1.1.1' } = {}) {
  khach ??= await dangKy(n); const k = pkce()
  const yc = layYc(await (await moTrang(n, { client_id: khach, redirect_uri: ve, code_challenge: k.c })).text())
  const r = await form(`${goc}/m/${n.duongDan}/authorize`, { yc, mat_khau: n.matKhau }, { 'x-real-ip': ip })
  return { r, khach, ve, k, u: r.status === 302 ? new URL(r.headers.get('location')) : null }
}
async function dangNhap(n) {
  const { khach, ve, k, u } = await layMa(n)
  const r = await form(`${goc}/m/${n.duongDan}/token`, { grant_type: 'authorization_code', code: u.searchParams.get('code'), code_verifier: k.v, client_id: khach, redirect_uri: ve })
  return { khach, ...(await r.json()) }
}
const rpc = (n, the, method, params, id = 1) => fetch(`${goc}/m/${n.duongDan}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(the ? { Authorization: `Bearer ${the}` } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) })
const tool = async (n, the, name, a = {}) => (await (await rpc(n, the, 'tools/call', { name, arguments: a })).json()).result

test('dò tìm: 401 chỉ tới hồ sơ, hồ sơ khớp nhau', async () => {
  const r = await rpc(A, null, 'ping'); assert.equal(r.status, 401)
  const prm = /resource_metadata="([^"]+)"/.exec(r.headers.get('www-authenticate'))[1]
  const tn = await (await fetch(prm)).json(); assert.equal(tn.resource, `${goc}/m/${A.duongDan}/mcp`)
  const iss = new URL(tn.authorization_servers[0])
  for (const u of [`${goc}/.well-known/oauth-authorization-server${iss.pathname}`, `${iss}/.well-known/openid-configuration`]) {
    const m = await (await fetch(u)).json(); assert.equal(m.issuer, iss.href); assert.deepEqual(m.code_challenge_methods_supported, ['S256'])
  }
  assert.equal((await fetch(`${goc}/.well-known/oauth-protected-resource/m/${'x'.repeat(22)}/mcp`)).status, 404)
  assert.equal((await fetch(`${goc}/m/${'x'.repeat(22)}`)).status, 404)
})

test('đăng nhập trọn vòng rồi gọi công cụ', async () => {
  const { u, r } = await layMa(A); assert.equal(r.status, 302)
  assert.equal(u.searchParams.get('state'), 's 1'); assert.equal(u.searchParams.get('iss'), `${goc}/m/${A.duongDan}`)
  const t = await dangNhap(A); assert.equal(t.token_type, 'Bearer')
  const ds = (await (await rpc(A, t.access_token, 'tools/list')).json()).result.tools.map((x) => x.name)
  for (const x of ['bat_dau', 'tim_tri_thuc', 'overview', 'run_sql']) assert.ok(ds.includes(x), x)
  const o = await tool(A, t.access_token, 'overview', { period: '7d', brand: 'moc' })
  assert.ok(JSON.parse(o.content[0].text).ky_nay.gmv > 0); assert.match(o.content.at(-1).text, /mã vết v\d+/)
  const ma = Number(/v(\d+)\]/.exec(o.content.at(-1).text)[1]); assert.deepEqual(JSON.parse(kho.motVet(ma).tham_so), { period: '7d', brand: 'moc' })
})

test('trang đăng nhập: thoát ký tự, chặn nhúng, không lộ', async () => {
  const r = await moTrang(A, { client_id: await dangKy(A), redirect_uri: 'http://127.0.0.1:1/cb', code_challenge: pkce().c }); const t = await r.text()
  assert.ok(!t.includes('<b>Thử</b>')); assert.ok(t.includes('&lt;b&gt;')); assert.equal(r.headers.get('x-frame-options'), 'DENY'); assert.ok(!t.includes(A.matKhau))
})

test('địa chỉ quay về: chỉ loopback hoặc dịch vụ cho phép', async () => {
  for (const u of ['http://localhost:8/cb', 'http://127.0.0.1/cb', 'http://[::1]:4/cb', 'https://claude.ai/cb', 'https://x.chatgpt.com/cb']) assert.ok(chuyenVeHopLe(u, HOST_MAC_DINH), u)
  for (const u of ['http://xau.com/cb', 'https://claude.ai.xau.com/cb', 'https://xauclaude.ai/cb', 'javascript:alert(1)', 'https://a@claude.ai/cb', 'http://localhost/cb#x', 'http://127.0.0.1.xau.com/']) assert.ok(!chuyenVeHopLe(u, HOST_MAC_DINH), u)
  assert.ok(khopChuyenVe('http://localhost:777/cb', ['http://localhost/cb'])); assert.ok(!khopChuyenVe('http://localhost:777/khac', ['http://localhost/cb'])); assert.ok(!khopChuyenVe('https://claude.ai:8/cb', ['https://claude.ai/cb']))
  assert.equal((await fetch(`${goc}/m/${A.duongDan}/register`, { method: 'POST', body: JSON.stringify({ redirect_uris: ['https://xau.com/cb'] }) })).status, 400)
  const r = await moTrang(A, { client_id: await dangKy(A), redirect_uri: 'https://xau.com/cb', code_challenge: pkce().c }); assert.equal(r.status, 400); assert.equal(r.headers.get('location'), null)
})

test('PKCE, mã một lần, sai verifier, sai resource', async () => {
  const x = await layMa(A); const code = x.u.searchParams.get('code'); const doi = (o) => form(`${goc}/m/${A.duongDan}/token`, { grant_type: 'authorization_code', code, code_verifier: x.k.v, client_id: x.khach, redirect_uri: x.ve, ...o })
  const ok = await (await doi({})).json(); assert.ok(ok.access_token)
  assert.equal((await doi({})).status, 400, 'dùng lại mã'); assert.equal((await rpc(A, ok.access_token, 'ping')).status, 401, 'mã bị dùng lại thì thu hồi thẻ')
  const y = await layMa(A); assert.equal((await form(`${goc}/m/${A.duongDan}/token`, { grant_type: 'authorization_code', code: y.u.searchParams.get('code'), code_verifier: pkce().v, client_id: y.khach, redirect_uri: y.ve })).status, 400)
  const k = await dangKy(A); for (const o of [{ code_challenge_method: 'plain' }, { resource: `${goc}/m/${B.duongDan}/mcp` }, { response_type: 'token' }]) { const r = await moTrang(A, { client_id: k, redirect_uri: 'http://127.0.0.1:1/cb', code_challenge: pkce().c, ...o }); assert.equal(r.status, 302); assert.ok(new URL(r.headers.get('location')).searchParams.get('error')) }
  const z = await layMa(A); gio += 121_000; assert.equal((await form(`${goc}/m/${A.duongDan}/token`, { grant_type: 'authorization_code', code: z.u.searchParams.get('code'), code_verifier: z.k.v, client_id: z.khach, redirect_uri: z.ve })).status, 400, 'mã quá hạn')
})

test('thẻ của người này không dùng được ở link người khác', async () => {
  const t = await dangNhap(A); assert.equal((await rpc(B, t.access_token, 'ping')).status, 401)
  assert.equal((await form(`${goc}/m/${B.duongDan}/token`, { grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: t.khach })).status, 400)
  const x = await layMa(A); assert.equal((await form(`${goc}/m/${B.duongDan}/token`, { grant_type: 'authorization_code', code: x.u.searchParams.get('code'), code_verifier: x.k.v, client_id: x.khach, redirect_uri: x.ve })).status, 400)
  const yc = layYc(await (await moTrang(A, { client_id: await dangKy(A), redirect_uri: 'http://127.0.0.1:1/cb', code_challenge: pkce().c })).text())
  assert.equal((await form(`${goc}/m/${B.duongDan}/authorize`, { yc, mat_khau: B.matKhau })).status, 400, 'yêu cầu của A không nhập được bằng mật khẩu B')
})

test('thẻ hết hạn, xoay thẻ, dùng lại thẻ cũ thì thu hồi cả bộ', async () => {
  const t = await dangNhap(A); gio += 3601_000; assert.equal((await rpc(A, t.access_token, 'ping')).status, 401)
  const lam = async (r) => (await form(`${goc}/m/${A.duongDan}/token`, { grant_type: 'refresh_token', refresh_token: r, client_id: t.khach })).json()
  const t2 = await lam(t.refresh_token); assert.equal((await rpc(A, t2.access_token, 'ping')).status, 200)
  assert.ok((await lam(t.refresh_token)).access_token, 'trong 60 giây: cho phép, vì hai cửa sổ có thể xoay cùng lúc')
  gio += 61_000; assert.equal((await lam(t.refresh_token)).error, 'invalid_grant'); assert.equal((await rpc(A, t2.access_token, 'ping')).status, 401)
})

test('sai mật khẩu 5 lần thì khoá 15 phút, kể cả khi bắn song song', async () => {
  const k = await dangKy(B), c = pkce(); const yc = layYc(await (await moTrang(B, { client_id: k, redirect_uri: 'http://127.0.0.1:1/cb', code_challenge: c.c })).text())
  const thu = (mk) => form(`${goc}/m/${B.duongDan}/authorize`, { yc, mat_khau: mk }, { 'x-real-ip': '9.9.9.9' })
  const ma = (await Promise.all(Array.from({ length: 12 }, () => thu('sai')))).map((r) => r.status)
  assert.equal(ma.filter((x) => x === 401).length, 5); assert.equal(ma.filter((x) => x === 429).length, 7)
  assert.equal((await thu(B.matKhau)).status, 429, 'đang khoá thì mật khẩu đúng cũng không vào'); gio += 901_000
  assert.equal((await layMa(B, { ip: '9.9.9.9' })).r.status, 302)
})

test('hồ sơ ứng dụng bằng URL (CIMD): chỉ tải từ dịch vụ cho phép', async () => {
  const n0 = cimdLan; const x = await layMa(A, { khach: CIMD, ve: 'http://localhost:4567/callback' }); assert.equal(x.r.status, 302); assert.equal(cimdLan, n0 + 1)
  for (const id of ['https://xau.example/a.json', 'https://127.0.0.1/a', 'https://claude.ai:8443/a', 'https://u@claude.ai/a', 'http://claude.ai/a']) assert.equal((await moTrang(A, { client_id: id, redirect_uri: 'http://localhost/callback', code_challenge: pkce().c })).status, 400, id)
  assert.equal(cimdLan, n0 + 1, 'không gọi ra ngoài cho địa chỉ lạ')
  assert.equal((await moTrang(A, { client_id: CIMD, redirect_uri: 'https://xau.example/cb', code_challenge: pkce().c })).status, 400)
})

test('phạm vi tri thức theo cấp', async () => {
  kho.napNguon('t/kin', [{ loai: 'tai_lieu', phamVi: 'lanh_dao', tieuDe: 'Kế hoạch kín', noiDung: 'Nội dung chỉ lãnh đạo: khoá nền', ngay: null }])
  kho.napNguon('t/mo', [{ loai: 'luat', phamVi: 'cong_ty', tieuDe: 'Doanh số', noiDung: 'GMV trước huỷ, đọc ô Doanh số', ngay: '2026-12-01' }])
  const a = await dangNhap(A), b = await dangNhap(B)
  const id = Number(/#(\d+)/.exec((await tool(A, a.access_token, 'tim_tri_thuc', { cau: 'khoa nen' })).content[0].text)[1])
  assert.match((await tool(A, a.access_token, 'doc_tri_thuc', { id })).content[0].text, /chỉ lãnh đạo/)
  assert.match((await tool(B, b.access_token, 'tim_tri_thuc', { cau: 'khoá nền' })).content[0].text, /Không thấy/); assert.ok((await tool(B, b.access_token, 'doc_tri_thuc', { id })).isError)
  assert.match((await tool(B, b.access_token, 'bat_dau')).content[0].text, /GMV trước huỷ/)
  for (const cau of ['"', 'a" OR "b', 'NEAR(', '*', '']) assert.ok((await tool(A, a.access_token, 'tim_tri_thuc', { cau })).content)
})

test('tìm: khớp đủ từ lên trước, vẫn thêm mục khớp một phần', () => {
  kho.napNguon('t/tim', [{ loai: 'tai_lieu', phamVi: 'cong_ty', tieuDe: 'Quy chế', noiDung: 'alpha beta gamma' }, { loai: 'mau_sql', phamVi: 'cong_ty', tieuDe: 'Mẫu', noiDung: 'alpha beta' }])
  assert.deepEqual(kho.timTriThuc({ cap: 'nhan_vien' }, 'alpha beta gamma').map((x) => x.tieu_de), ['Quy chế', 'Mẫu'])
})

test('lời sửa riêng áp dụng ngay, thay được, không lẫn người', async () => {
  const a = await dangNhap(A), b = await dangNhap(B)
  const r = (await tool(A, a.access_token, 'ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'Luôn tách Shopee trước TikTok' })).content[0].text; const id = Number(/#(\d+)/.exec(r)[1])
  assert.match((await tool(A, a.access_token, 'bat_dau')).content[0].text, /Luôn tách Shopee/); assert.doesNotMatch((await tool(B, b.access_token, 'bat_dau')).content[0].text, /Luôn tách Shopee/)
  assert.ok((await tool(B, b.access_token, 'ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'x', thay_cho: id })).isError, 'B không thay được điều nhớ của A')
  await tool(A, a.access_token, 'ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'Luôn tách TikTok trước', thay_cho: id })
  const t = (await tool(A, a.access_token, 'bat_dau')).content[0].text; assert.match(t, /TikTok trước/); assert.doesNotMatch(t, /Shopee trước/)
  assert.ok((await tool(A, a.access_token, 'ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'mật khẩu: abc12345' })).isError)
})

test('đề xuất chung chỉ có hiệu lực sau khi duyệt, luật mới thay luật cũ', async () => {
  const a = await dangNhap(A), b = await dangNhap(B); const cu = kho.luatHieuLuc({ cap: 'lanh_dao' })[0].id
  await tool(B, b.access_token, 'ghi_loi_sua', { pham_vi: 'de_xuat_chung', noi_dung: 'Doanh số lấy theo định nghĩa mới ZZZ' })
  assert.doesNotMatch((await tool(A, a.access_token, 'bat_dau')).content[0].text, /ZZZ/)
  const d = kho.dsDeXuat()[0]; kho.xuLyDeXuat(d.id, true, { phamVi: 'cong_ty', thay: cu })
  const t = (await tool(A, a.access_token, 'bat_dau')).content[0].text; assert.match(t, /ZZZ/); assert.doesNotMatch(t, /đọc ô Doanh số/)
  assert.match((await tool(A, a.access_token, 'doc_tri_thuc', { id: cu })).content[0].text, /ĐÃ BỊ THAY/); assert.throws(() => kho.xuLyDeXuat(d.id, true))
})

test('khoá người và đổi mật khẩu có hiệu lực ngay', async () => {
  const t = await dangNhap(A); kho.datMo(A.id, false); assert.equal((await rpc(A, t.access_token, 'ping')).status, 404); kho.datMo(A.id, true)
  assert.equal((await rpc(A, t.access_token, 'ping')).status, 401); const t2 = await dangNhap(A); A.matKhau = await kho.doiMatKhau(A.id)
  assert.equal((await rpc(A, t2.access_token, 'ping')).status, 401); assert.ok((await dangNhap(A)).access_token)
})

test('mỗi người gọi hệ thống gốc bằng khoá của mình; khoá sai thì báo rõ, không lộ', async () => {
  const b = await dangNhap(B); const r = await tool(B, b.access_token, 'overview', {}); assert.ok(r.isError); assert.match(r.content[0].text, /từ chối khoá/); assert.ok(!JSON.stringify(r).includes(KB))
  const ds = (await (await rpc(B, b.access_token, 'tools/list')).json()).result.tools; assert.equal(ds.length, 4, 'gốc hỏng thì vẫn còn công cụ tri thức')
})

test('kho không chứa khoá, mật khẩu, thẻ dạng đọc được', async () => {
  const t = await dangNhap(A); const tho = JSON.stringify(['nguoi', 'the', 'ma', 'vet', 'khach'].map((b) => kho.db.prepare(`SELECT * FROM ${b}`).all()))
  for (const x of [KA, KB, A.matKhau, B.matKhau, t.access_token, t.refresh_token]) assert.ok(!tho.includes(x)); assert.ok(tho.includes(bam(t.access_token)))
})

test('trần 600 lượt mỗi giờ; gộp thông điệp, thân quá lớn, trang web lạ bị từ chối', async () => {
  const t = await dangNhap(A); const h = { Authorization: `Bearer ${t.access_token}` }; const u = `${goc}/m/${A.duongDan}/mcp`
  assert.equal((await fetch(u, { method: 'POST', headers: h, body: '[]' })).status, 400); assert.equal((await fetch(u, { method: 'POST', headers: { ...h, Origin: 'https://xau.com' }, body: '{}' })).status, 403); assert.equal((await fetch(u, { headers: h })).status, 405)
  assert.equal((await fetch(u, { method: 'POST', headers: h, body: 'x'.repeat(1_100_000) })).status, 413)
  for (let i = 0; i < 600; i++) kho.ghiVet({ nguoi: A.id, viec: 'tool:x' }); assert.ok((await tool(A, t.access_token, 'bat_dau')).isError); gio += 3601_000
})

test('nạp: cắt theo tiêu đề, che khoá, bỏ dấu', () => {
  const d = catDoan('# Sổ\nmở đầu dài hơn hai mươi ký tự\n## Huỷ\nĐơn huỷ tính sau khi đối soát xong\n```\n# không phải tiêu đề trong mã\n```', 'Sổ')
  assert.deepEqual(d.map((x) => x[0]), ['Sổ', 'Sổ › Huỷ']); assert.ok(catDoan(`# A\n${'x'.repeat(9000)}`, 'A').every(([, x]) => x.length <= 3500))
  assert.ok(!cheKhoa('token: abcdef123456 và ghp_abcdefghijklmnopqrstuvwx').match(/abcdef/)); assert.equal(boDau('Khoá NỀN Đỏ'), 'khoa nen do')
})
