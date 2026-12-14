// Kiểm cả bộ với nguồn số giả. Chạy: npm test
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { after, before, test } from 'node:test'
import { canhHomQua, canhTrongNgay } from '../ung-dung/canh.mjs'
import { dong, mo, sinhMatKhau } from '../ung-dung/goi.mjs'
import { plist } from '../ung-dung/hen-gio.mjs'
import { boDau, moKho } from '../ung-dung/kho.mjs'
import { taoMcp } from '../ung-dung/mcp.mjs'
import { BO, urlHopLe } from '../ung-dung/nha.mjs'
import { taoNguon } from '../ung-dung/nguon.mjs'
import { lenhCmd, lenhThat, lichXml, WIN } from '../ung-dung/win.mjs'
import { catDoan, cheKhoa } from '../quan-tri/nap.mjs'
import { taoNguonMau } from './nguon-mau.mjs'

const KHOA = 'khoa_thu_0123456789'
const tam = mkdtempSync(join(process.env.TRO_LY_TAM ?? tmpdir(), 'tro-ly-test-'))
let mau, url
before(async () => { mau = taoNguonMau({ khoa: KHOA }); await new Promise((r) => mau.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${mau.address().port}/` })
after(() => { mau.close(); mau.closeAllConnections() })

const TT = [{ loai: 'luat', tieuDe: 'Doanh số', noiDung: 'GMV trước huỷ, đọc ô Doanh số', nguon: 'l', ngay: '2026-12-01' }, { loai: 'tai_lieu', tieuDe: 'Quy chế', noiDung: 'alpha beta gamma khoá nền', nguon: 'q' }, { loai: 'mau_sql', tieuDe: 'Mẫu', noiDung: 'alpha beta', nguon: 'm' }]
function dung({ khoa = KHOA, chiDoc, gio } = {}) {
  const kho = moKho(':memory:', { gio }); kho.thayTriThuc(TT, '2026-12-13')
  const x = taoMcp({ kho, nguon: taoNguon({ url, khoa }), ten: 'An', chiDoc })
  const rpc = async (method, params) => (await x({ jsonrpc: '2.0', id: 1, method, params })).result
  return { kho, rpc, tool: (name, a = {}) => rpc('tools/call', { name, arguments: a }) }
}
const chu = (r) => r.content[0].text

test('gói: đúng mật khẩu mới mở, sửa một byte là hỏng, không lộ chữ', () => {
  const mk = sinhMatKhau(); assert.match(mk, /^(\w{5}-){4}\w{5}$/); const b = dong({ khoa: 'bi-mat-xyz' }, mk)
  assert.equal(mo(b, ` ${mk} `).khoa, 'bi-mat-xyz'); assert.ok(!b.includes('bi-mat'))
  assert.throws(() => mo(b, sinhMatKhau()), /Mật khẩu không đúng/); const h = Buffer.from(b); h[h.length - 1] ^= 1; assert.throws(() => mo(h, mk)); assert.throws(() => mo(Buffer.from('x'), mk), /không phải gói/)
})

test('địa chỉ số liệu phải https', () => { for (const u of ['http://x.com/', 'https://a:b@x.com/', 'file:///etc']) assert.throws(() => urlHopLe(u)); assert.ok(urlHopLe('https://x.com/mcp')) })

test('tra số: có mã vết, xem lại được câu tra', async () => {
  const { kho, rpc, tool } = dung(); const ds = (await rpc('tools/list')).tools.map((t) => t.name)
  for (const x of ['bat_dau', 'tim_tri_thuc', 'theo_doi', 'overview', 'run_sql']) assert.ok(ds.includes(x), x)
  const r = await tool('overview', { period: '7d', brand: 'moc' }); assert.ok(JSON.parse(chu(r)).ky_nay.gmv > 0)
  const v = Number(/mã vết v(\d+)/.exec(r.content.at(-1).text)[1]); assert.deepEqual(JSON.parse(kho.motVet(v).tham_so), { period: '7d', brand: 'moc' })
})

test('mất mạng hoặc khoá bị thu hồi: báo rõ, tri thức vẫn tra được, không lộ khoá', async () => {
  const { rpc, tool } = dung({ khoa: 'khoa_da_thu_hoi' }); const r = await tool('overview'); assert.ok(r.isError); assert.match(chu(r), /không còn hiệu lực/); assert.ok(!JSON.stringify(r).includes('khoa_da'))
  assert.equal((await rpc('tools/list')).tools.length, 5); assert.match(chu(await tool('tim_tri_thuc', { cau: 'khoa nen' })), /Quy chế/)
  await assert.rejects(taoNguon({ url: 'http://127.0.0.1:1/', khoa: 'x' }).ds(), /Không nối được/)
})

test('bat_dau gom đủ: luật, lời dặn, việc theo dõi, cảnh báo', async () => {
  const { kho, tool } = dung(); kho.ghiCanhBao('a', 'Mộc giảm 50%'); await tool('ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'Tách Shopee trước' }); await tool('theo_doi', { viec: 'them', noi_dung: 'ROAS Mộc' })
  const t = chu(await tool('bat_dau')); for (const x of ['GMV trước huỷ', 'Tách Shopee trước', 'ROAS Mộc', 'Mộc giảm 50%', 'bản 2026-12-13']) assert.ok(t.includes(x), x)
})

test('lời dặn: sửa được, xoá là mất thật, không nhận khoá', async () => {
  const { kho, tool } = dung(); const id = Number(/#(\d+)/.exec(chu(await tool('ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'Điều cũ QQQ' })))[1])
  await tool('ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'Điều mới', thay_cho: id }); const t = chu(await tool('bat_dau')); assert.match(t, /Điều mới/); assert.doesNotMatch(t, /QQQ/)
  const tho = JSON.stringify(['nho', 'vet', 'de_xuat'].map((b) => kho.db.prepare(`SELECT * FROM ${b}`).all())); assert.ok(!tho.includes('QQQ'), 'không sót ở bảng nào')
  assert.ok((await tool('ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'mật khẩu: abc12345' })).isError); assert.ok((await tool('ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'x', thay_cho: 999 })).isError)
})

test('chế độ chỉ đọc: không có và không gọi được công cụ ghi', async () => {
  const { kho, rpc, tool } = dung({ chiDoc: true }); const ds = (await rpc('tools/list')).tools.map((t) => t.name); assert.ok(!ds.includes('ghi_loi_sua') && !ds.includes('theo_doi'))
  assert.ok((await tool('ghi_loi_sua', { pham_vi: 'rieng', noi_dung: 'lén ghi' })).isError); assert.ok((await tool('theo_doi', { viec: 'them', noi_dung: 'x' })).isError); assert.equal(kho.dsNho().length + kho.dsTheoDoi().length, 0)
})

test('cập nhật tri thức thay cả bộ, giữ lời dặn; gói trống thì giữ bản cũ', async () => {
  const { kho } = dung(); kho.ghiNho('giữ tôi lại'); kho.thayTriThuc([{ loai: 'luat', tieuDe: 'Mới', noiDung: 'luật mới', nguon: 'x' }], '2026-12-20')
  assert.equal(kho.timTriThuc('alpha').length, 0); assert.equal(kho.luat()[0].tieu_de, 'Mới'); assert.equal(kho.dsNho().length, 1); assert.throws(() => kho.thayTriThuc([], 'x')); assert.equal(kho.luat().length, 1)
})

test('tìm: khớp đủ từ lên trước; ký tự lạ không làm hỏng', () => {
  const { kho } = dung(); assert.deepEqual(kho.timTriThuc('alpha beta gamma').map((x) => x.tieu_de), ['Quy chế', 'Mẫu']); for (const c of ['"', 'a" OR "b', 'NEAR(', '*', '']) assert.ok(Array.isArray(kho.timTriThuc(c)))
})

test('việc theo dõi hết hạn thì tự rời danh sách', () => { let t = Date.UTC(2026, 11, 13, 3); const { kho } = dung({ gio: () => t }); kho.themTheoDoi('a', '2026-12-14'); kho.themTheoDoi('b'); assert.equal(kho.dsTheoDoi().length, 2); t += 2 * 86400_000; assert.deepEqual(kho.dsTheoDoi().map((x) => x.noi_dung), ['b']) })

test('canh trong ngày: lệch lớn mới báo, mỗi chuyện một lần, trước 10 giờ im', async () => {
  let t = Date.UTC(2026, 11, 13, 5); const kho = moKho(':memory:', { gio: () => t })
  const b = [{ key: 'a', name: 'A', gmv: 30e6, prevGmv: 100e6 }, { key: 'b', name: 'B', gmv: 1e6, prevGmv: 5e6 }, { key: 'c', name: 'C', gmv: 90e6, prevGmv: 100e6 }, { key: 'd', name: 'D', gmv: 9e6, prevGmv: null }]
  const nguon = { so: async (n) => (n === 'hourly' ? { byBrand: b } : { worstMin: 300 }) }
  const r = await canhTrongNgay({ nguon, kho }); assert.equal(r.length, 1); assert.match(r[0], /A: 30 triệu, giảm 70%.*trễ 300 phút/); assert.equal((await canhTrongNgay({ nguon, kho })).length, 0)
  t = Date.UTC(2026, 11, 14, 1); assert.equal((await canhTrongNgay({ nguon, kho })).length, 0)
})

test('canh hôm qua: bắt đúng thương hiệu sụt và ngày thiếu số', async () => {
  const kho = moKho(':memory:'); const r = await canhHomQua({ nguon: taoNguon({ url, khoa: KHOA }), kho, nguong: { tien: 10e6 } }); assert.ok(r.some((x) => /Hôm qua Mộc: .*giảm/.test(x)), r.join()); assert.ok(!r.some((x) => x.includes('Lá Xanh')))
  const gia = { so: async (n) => (n === 'hourly' ? { byBrand: [{ key: 'a', name: 'A' }] } : { series: [7, 14, 21].map((k) => ({ date: new Date(Date.now() + 7 * 3600e3 - (k + 1) * 864e5).toISOString().slice(0, 10), gmv: 50e6, ads: 5e6 })) }) }
  assert.match((await canhHomQua({ nguon: gia, kho }))[0], /chưa có số ngày/)
})

test('lịch tự chạy là file macOS hợp lệ', { skip: process.platform !== 'darwin' }, () => { const f = join(tam, 'a.plist'); writeFileSync(f, plist('canh', [[10, 5], [12, 5]], { claude: '/a & b/claude' })); assert.equal(spawnSync('plutil', ['-lint', f]).status, 0) })

// Mẫu file .cmd do npm tạo ra.
const CMD_NPM = (dich) => `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n) ELSE (\r\n  SET "_prog=node"\r\n)\r\n\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\${dich}" %*\r\n`
test('Windows: file .cmd của npm được gọi thẳng, không qua cmd', () => {
  const d = mkdtempSync(join(tam, 'npm-')), f = join(d, 'codex.cmd'); writeFileSync(f, CMD_NPM('node_modules\\@openai\\codex\\bin\\codex.js')); assert.deepEqual(lenhThat(f), [process.execPath, [join(d, 'node_modules/@openai/codex/bin/codex.js')]])
  writeFileSync(f, '"%dp0%\\node_modules\\a\\claude.exe"   %*\r\n'); assert.deepEqual(lenhThat(f), [join(d, 'node_modules/a/claude.exe'), []]); assert.deepEqual(lenhThat('/x/claude'), ['/x/claude', []]); writeFileSync(f, 'echo'); assert.throws(() => lenhThat(f), /Cài lại/)
})

test('Windows: lệnh tro-ly không vỡ khi tên tài khoản có dấu', () => {
  const c = lenhCmd('C:\\Program Files\\nodejs\\node.exe', 'C:\\Users\\Hải 100%\\tro-ly\\lenh.mjs', 'C:\\Users\\Hải 100%'); assert.equal(c, '@echo off\r\n"C:\\Program Files\\nodejs\\node.exe" "%USERPROFILE%\\tro-ly\\lenh.mjs" %*\r\n')
  assert.match(lenhCmd('D:\\Mã\\node.exe', 'D:\\a.mjs', 'C:\\Users\\A'), /chcp 65001/)
})

test('Windows: lịch tự chạy đủ giờ, chạy bù, không đòi quyền quản trị', () => {
  const x = lichXml('canh', [[10, 5], [22, 5]], { sid: 'S-1-5-21-1', node: 'C:\\a & b\\node.exe', bo: 'C:\\Users\\Hải\\tro-ly\\', nha: 'C:\\Users\\Hải\\.tro-ly', he: 'C:\\Windows\\System32' })
  assert.equal(x.match(/<CalendarTrigger>/g).length, 2); for (const c of ['T10:05:00', 'T22:05:00', '<StartWhenAvailable>true', 'LeastPrivilege', 'InteractiveToken', '"C:\\a &amp; b\\node.exe" "C:\\Users\\Hải\\tro-ly\\ung-dung\\lenh.mjs" canh --tu-chay "--nha=C:\\Users\\Hải\\.tro-ly"']) assert.ok(x.includes(c), c)
  if (process.platform === 'darwin') { const f = join(tam, 'l.xml'); writeFileSync(f, `\ufeff${x}`, 'utf16le'); const r = spawnSync('xmllint', ['--noout', f], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr) }
})

test('nạp: cắt theo tiêu đề, che khoá, bỏ dấu', () => {
  const d = catDoan('# Sổ\nmở đầu dài hơn hai mươi ký tự\n## Huỷ\nĐơn huỷ tính sau khi đối soát xong\n```\n# không phải tiêu đề trong mã\n```', 'Sổ')
  assert.deepEqual(d.map((x) => x[0]), ['Sổ', 'Sổ › Huỷ']); assert.ok(catDoan(`# A\n${'x'.repeat(9000)}`, 'A').every(([, x]) => x.length <= 3500))
  assert.ok(!cheKhoa('token: abcdef123456 và ghp_abcdefghijklmnopqrstuvwx').match(/abcdef/)); assert.equal(boDau('Khoá NỀN Đỏ'), 'khoa nen do')
})

// Đi trọn đường của người quản trị và người dùng: đóng gói → cài → hỏi → bản tin → cập nhật.
test('trọn vòng: đóng gói, cài bằng mật khẩu, MCP stdio, bản tin, cập nhật', async () => {
  const nha = join(tam, 'nha'), bin = join(tam, 'bin'), gia = join(tam, 'gia'), tt = join(tam, 'tt'); for (const d of [gia, join(tt, 'luat'), join(tt, 'lich_su')]) mkdirSync(d, { recursive: true })
  writeFileSync(join(tt, 'luat/a.md'), '# Luật\n## Doanh số\nDoanh số là GMV trước huỷ, luật bản một.'); const HET = '{"type":"result","result":"HẾT LƯỢT","is_error":true}'
  if (WIN) { writeFileSync(join(gia, 'claude.cmd'), CMD_NPM('cli.js')); writeFileSync(join(gia, 'cli.js'), `console.log(${JSON.stringify(HET)})`) } else { writeFileSync(join(gia, 'claude'), '#!/bin/sh\necho "{\\"type\\":\\"result\\",\\"result\\":\\"HẾT LƯỢT\\",\\"is_error\\":true}"\n'); chmodSync(join(gia, 'claude'), 0o755) }
  const goc = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH'))
  const env = { ...goc, TRO_LY_QT: join(tam, 'qt'), TRO_LY_NHA: nha, TRO_LY_BIN: bin, TRO_LY_IM_LANG: '1', PATH: [gia, bin, '/usr/bin', '/bin'].join(delimiter) }
  const chay = (f, a, input) => new Promise((x) => { const p = spawn(process.execPath, [join(BO, f), ...a], { env, cwd: tam }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d)); p.on('close', (ma) => x({ ma, o })); p.stdin.end(input ?? '') })
  const mauMo = taoNguonMau({ khoa: '*' }); await new Promise((r) => mauMo.listen(0, '127.0.0.1', r)); const u = `http://127.0.0.1:${mauMo.address().port}/`
  try {
    const g = await chay('quan-tri/dong-goi.mjs', ['nguoi', 'Nguyễn Đỗ An', '--quanly', '7', '--url', u, '--tri-thuc', tt, '--ra', tam]); assert.equal(g.ma, 0, g.o); const mk = /Mật khẩu : (\S+)/.exec(g.o)[1]; assert.match(g.o, /tro-ly-nguyen-do-an:7:[0-9a-f]{64}/)
    assert.ok(!readFileSync(join(tam, 'qt/so.json'), 'utf8').includes(mk)); const goi = join(tam, 'nguyen-do-an.goi')
    const sai = await chay('cai-dat.mjs', [goi], 'sai\n'); assert.equal(sai.ma, 1); assert.match(sai.o, /Mật khẩu không đúng/); assert.ok(!existsSync(nha))
    const c = await chay('cai-dat.mjs', [goi], `${mk}\n`); assert.equal(c.ma, 0, c.o); assert.match(c.o, /nối được/); assert.ok(!c.o.includes(mk))
    if (WIN) assert.match(readFileSync(join(bin, 'tro-ly.cmd'), 'utf8'), /lenh\.mjs" %\*/); else for (const f of ['cau-hinh.json', 'tro-ly.db']) assert.equal(statSync(join(nha, f)).mode & 0o777, 0o600, f); if (!WIN) assert.equal(statSync(nha).mode & 0o777, 0o700)
    const m = await chay('ung-dung/mcp.mjs', [], `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\nhỏng\n${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'bat_dau' } })}\n`)
    const ra = m.o.trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)); assert.equal(ra.length, 3, m.o); assert.match(ra.find((x) => x.id === 2).result.content[0].text, /Nguyễn Đỗ An[\s\S]*luật bản một/)
    const b = await chay('ung-dung/lenh.mjs', ['ban-tin']); assert.equal(b.ma, 0, b.o); assert.match(b.o, /AI chưa viết được bản tin[\s\S]*canh số/)
    writeFileSync(join(tt, 'luat/a.md'), '# Luật\n## Doanh số\nDoanh số là GMV trước huỷ, luật bản hai.'); assert.equal((await chay('quan-tri/dong-goi.mjs', ['tri-thuc', '--tri-thuc', tt, '--ra', tam])).ma, 0)
    const n = await chay('ung-dung/lenh.mjs', ['cap-nhat', join(tam, 'tri-thuc.goi')]); assert.equal(n.ma, 0, n.o); const kho = moKho(join(nha, 'tro-ly.db')); assert.match(kho.luat()[0].noi_dung, /bản hai/); kho.ghiNho('nhớ thử'); kho.dong()
    assert.match((await chay('ung-dung/lenh.mjs', ['nho'])).o, /#1 .*nhớ thử/); assert.match((await chay('ung-dung/lenh.mjs', ['nho', 'xoa', '1'])).o, /Đã xoá/); assert.match((await chay('ung-dung/lenh.mjs', ['nho'])).o, /Chưa nhớ gì/)
    assert.match((await chay('ung-dung/lenh.mjs', ['kiem-tra'])).o, /nối được, 9 công cụ/)
  } finally { mauMo.close(); mauMo.closeAllConnections() }
})
