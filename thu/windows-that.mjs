// Đi trọn đường cài trên một máy Windows dùng tạm: có sửa PATH, tạo lịch và ghi vào thư mục nhà, nên đừng chạy trên máy đang dùng.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { bao, WIN } from '../ung-dung/win.mjs'
import { BO } from '../ung-dung/nha.mjs'
import { taoNguonMau } from './nguon-mau.mjs'

if (!WIN || !process.env.CI) { console.error('Chỉ chạy trên máy Windows dùng tạm của CI.'); process.exit(1) }
const goc = join(homedir(), 'Thư mục Hải'), bo = join(goc, 'tro-ly-nonelab'), tt = join(goc, 'tri-thuc'); mkdirSync(join(tt, 'luat'), { recursive: true })
cpSync(BO, bo, { recursive: true, filter: (f) => !/[\\/]\.git$/.test(f) }); writeFileSync(join(tt, 'luat/a.md'), '# Luật\n## Doanh số\nDoanh số là GMV trước huỷ.')
const chay = (f, a, input) => new Promise((x) => { const p = spawn(f, a, { cwd: bo }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d)); p.on('close', (ma) => x({ ma, o })); p.stdin.end(input ?? '') })
// Cửa sổ PowerShell mới: PATH lấy lại từ Windows, không thừa hưởng của phiên này.
const ps = (l) => chay('powershell.exe', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $env:Path=[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User'); ${l}; exit $LASTEXITCODE`])
let hong = 0; const buoc = async (ten, fn) => { try { await fn(); console.log(`ĐẠT  ${ten}`) } catch (e) { hong++; console.log(`HỎNG ${ten}\n${e.message}`) } }

const mau = taoNguonMau({ khoa: '*' }); await new Promise((r) => mau.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${mau.address().port}/`
const g = await chay(process.execPath, ['quan-tri/dong-goi.mjs', 'nguoi', 'An', '--quanly', '7', '--url', url, '--tri-thuc', tt, '--ra', goc]); assert.equal(g.ma, 0, g.o)
const mk = /Mật khẩu : (\S+)/.exec(g.o)[1], goi = join(goc, 'an.goi'), nhatKy = join(homedir(), '.tro-ly/tu-chay.log')

await buoc('cài, gõ mật khẩu trong cửa sổ lệnh', async () => { const c = await chay(process.execPath, ['cai-dat.mjs', goi], `${mk}\r\n`); assert.equal(c.ma, 0, c.o); assert.match(c.o, /nối được/); assert.ok(!c.o.includes(mk)) })
await buoc('cài, dán mật khẩu vào hộp thoại', async () => {
  const c = chay(process.execPath, ['cai-dat.mjs', goi, '--hop-thoai'])
  const go = await chay('powershell.exe', ['-NoProfile', '-Command', `$w = New-Object -ComObject WScript.Shell; for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 500; $p = Get-Process powershell | Where-Object { $_.MainWindowTitle -like '*Nonelab*' }; if ($p) { $null = $w.AppActivate($p.Id); Start-Sleep -Milliseconds 500; $w.SendKeys('${mk}{ENTER}'); exit 0 } }; Get-Process powershell | Stop-Process -Force; exit 1`])
  const r = await c; assert.equal(r.ma, 0, `${go.o}\n${r.o}`); assert.ok(!r.o.includes(mk))
})
await buoc('mở PowerShell mới gõ được tro-ly, thấy claude', async () => { const r = await ps('tro-ly kiem-tra'); assert.equal(r.ma, 0, r.o); assert.match(r.o, /nối được, \d+ công cụ/); assert.match(r.o, /claude\.exe/i) })
await buoc('chữ có dấu đi qua lệnh không vỡ', async () => { const r = await ps("tro-ly nho sua 99 'Tách Shopee trước'; tro-ly vet v1"); assert.match(r.o, /#99/) })
await buoc('PATH không bị thêm hai lần', async () => { const r = await ps("([Environment]::GetEnvironmentVariable('Path','User').Split(';') | Where-Object { $_ -like '*\\.local\\bin*' }).Count"); assert.equal(r.o.trim(), '1') })
await buoc('canh số chạy tay', async () => { const r = await ps('tro-ly canh'); assert.equal(r.ma, 0, r.o) })
await buoc('mở Claude Code thật qua tro-ly', async () => { const r = await ps('tro-ly claude --version'); assert.equal(r.ma, 0, r.o); assert.match(r.o, /Claude Code/) })
await buoc('bật hẹn giờ, lịch chạy thật', async () => { const r = await ps('tro-ly hen-gio bat 7:30'); assert.equal(r.ma, 0, `${r.o}\n${existsSync(nhatKy) ? readFileSync(nhatKy, 'utf8') : 'không có nhật ký'}`); assert.match(readFileSync(nhatKy, 'utf8'), /\d/); const q = await chay('schtasks.exe', ['/Query', '/TN', 'tro-ly-nonelab-ban-tin', '/XML']); assert.match(q.o, /T07:30:00/) })
await buoc('tắt hẹn giờ là sạch lịch', async () => { const r = await ps('tro-ly hen-gio tat'); assert.equal(r.ma, 0, r.o); for (const v of ['ban-tin', 'canh']) assert.notEqual((await chay('schtasks.exe', ['/Query', '/TN', `tro-ly-nonelab-${v}`])).ma, 0) })
await buoc('thông báo', async () => { const r = bao('Số bất thường', `Mộc giảm 50% & "Lá Xanh" <tăng> 'x'; $(1)`); assert.equal(r.status, 0, r.stderr) })
mau.close(); mau.closeAllConnections(); process.exit(hong ? 1 : 0)
