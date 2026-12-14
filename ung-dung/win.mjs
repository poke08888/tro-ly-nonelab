// Những thứ chỉ Windows mới cần: lệnh .cmd, hộp mật khẩu, PATH, thông báo, hẹn giờ. Chữ đưa vào PowerShell đều đi qua biến môi trường, không ghép vào câu lệnh.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, win32 } from 'node:path'
import { BO, NHA } from './nha.mjs'

export const WIN = process.platform === 'win32'
const HE = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
const ps = (lenh, them = {}, an = true) => spawnSync(join(HE, 'WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-Command', lenh], { encoding: 'utf8', windowsHide: an, env: { ...process.env, ...them } })

/** Node không chạy thẳng được file .cmd mà npm tạo, nên đọc xem nó gọi gì rồi gọi thẳng cái đó. Trả [chương trình, tham số đứng trước]. */
export function lenhThat(p) {
  if (!/\.cmd$/i.test(p)) return [p, []]
  const d = /"%(?:dp0%|~dp0)\\?([^"%]+)"\s+%\*/i.exec(readFileSync(p, 'utf8'))?.[1]; if (!d) throw new Error(`Không đọc được ${p}. Cài lại Claude Code bằng bộ cài chính thức rồi chạy "tro-ly kiem-tra".`)
  const f = join(dirname(p), ...d.split('\\')); return /\.exe$/i.test(f) ? [f, []] : [process.execPath, [f]]
}

/** Nội dung tro-ly.cmd. cmd đọc file theo bảng mã cũ nên tên tài khoản có dấu phải đi qua %USERPROFILE%. */
export function lenhCmd(node, tep, nha = homedir()) {
  const q = (s) => `"${s.toLowerCase().startsWith(`${nha.toLowerCase()}\\`) ? `%USERPROFILE%${s.slice(nha.length).replace(/%/g, '%%')}` : s.replace(/%/g, '%%')}"`
  const l = `${q(node)} ${q(tep)} %*`; return `@echo off\r\n${/^[\x20-\x7e]*$/.test(l) ? '' : 'chcp 65001 >nul\r\n'}${l}\r\n`
}

// Đọc PATH ở dạng thô để giữ nguyên các mục kiểu %...%. Dòng cuối báo cho Windows biết biến môi trường vừa đổi.
export const PS_PATH = `$ErrorActionPreference = 'Stop'
$k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
$v = [string]$k.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
$co = $v.Split(';') | Where-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') -eq $env:TL_BIN }
if (-not $co) { $k.SetValue('Path', ($v.TrimEnd(';') + ';' + $env:TL_BIN).TrimStart(';'), 'ExpandString') }
$k.Close()
[Environment]::SetEnvironmentVariable('TL_BAO_DOI', $null, 'User')`
export const themPath = (bin) => ps(PS_PATH, { TL_BIN: bin }).status === 0

export const PS_HOP = `$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object Windows.Forms.Form -Property @{ Text = $env:TL_TIEU_DE; ClientSize = '420,120'; StartPosition = 'CenterScreen'; FormBorderStyle = 'FixedDialog'; MaximizeBox = $false; MinimizeBox = $false; TopMost = $true }
$n = New-Object Windows.Forms.Label -Property @{ Text = $env:TL_ND; Location = '16,14'; Size = '388,22' }
$o = New-Object Windows.Forms.TextBox -Property @{ UseSystemPasswordChar = $true; Location = '16,42'; Size = '388,24' }
$b = New-Object Windows.Forms.Button -Property @{ Text = 'OK'; DialogResult = 'OK'; Location = '314,78'; Size = '90,28' }
$f.Controls.AddRange(@($n, $o, $b)); $f.AcceptButton = $b
$f.Add_Shown({ $f.Activate(); $o.Focus() })
if ($f.ShowDialog() -eq 'OK') { [Console]::Out.Write($o.Text) } else { exit 1 }`
// windowsHide làm Windows ẩn luôn cửa sổ đầu tiên của tiến trình, tức là ẩn chính hộp thoại, nên ở đây phải tắt.
export function hopMatKhau() {
  const r = ps(PS_HOP, { TL_TIEU_DE: 'Trợ lý Nonelab', TL_ND: 'Dán mật khẩu gói (5 nhóm chữ, kể cả dấu gạch)' }, false)
  if (r.status !== 0) throw new Error(`Chưa nhận được mật khẩu: hộp thoại bị đóng hoặc không mở được. ${(r.stderr ?? '').trim().slice(0, 200)}`.trim())
  return r.stdout.trim()
}

export const PS_BAO = `$ErrorActionPreference = 'Stop'
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$x = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$t = $x.GetElementsByTagName('text')
$null = $t.Item(0).AppendChild($x.CreateTextNode($env:TL_TIEU_DE)); $null = $t.Item(1).AppendChild($x.CreateTextNode($env:TL_ND))
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))`
export const bao = (tieuDe, nd) => ps(PS_BAO, { TL_TIEU_DE: tieuDe, TL_ND: nd })

// ---- Hẹn giờ bằng Task Scheduler: chạy dưới tài khoản đang đăng nhập, không cần quyền quản trị, lỡ giờ vì máy ngủ thì chạy bù.
const NHAT_KY = join(NHA, 'tu-chay.log'), KET_QUA = join(NHA, 'tu-chay.json'), tenLich = (v) => `tro-ly-nonelab-${v}`
const thoat = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const schtasks = (...a) => spawnSync(join(HE, 'schtasks.exe'), a, { encoding: 'utf8', windowsHide: true })

export function lichXml(viec, gio, { sid, node = process.execPath, bo = BO, nha = NHA, he = HE } = {}) {
  const hai = (n) => String(n).padStart(2, '0'), o = win32.join
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
<Triggers>${gio.map(([h, m]) => `<CalendarTrigger><StartBoundary>2026-01-01T${hai(h)}:${hai(m)}:00</StartBoundary><ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger>`).join('')}</Triggers>
<Principals><Principal id="Author"><UserId>${thoat(sid)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
<Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>PT30M</ExecutionTimeLimit></Settings>
<Actions Context="Author"><Exec><Command>${thoat(o(he, 'conhost.exe'))}</Command><Arguments>${thoat(`--headless "${node}" "${o(bo, 'ung-dung\\lenh.mjs')}" ${viec} --tu-chay "--nha=${nha}"`)}</Arguments></Exec></Actions>
</Task>
`
}

export function tat(ds) { for (const v of ds) { schtasks('/Delete', '/F', '/TN', tenLich(v)); if (schtasks('/Query', '/TN', tenLich(v)).status === 0) throw new Error(`Windows chưa cho xoá lịch ${tenLich(v)}. Mở Task Scheduler và xoá tay.`) } }

export function bat(lich) {
  const sid = /S-1-[\d-]+/.exec(spawnSync(join(HE, 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'], { encoding: 'utf8', windowsHide: true }).stdout)?.[0]; if (!sid) throw new Error('Không đọc được tài khoản Windows đang dùng.')
  const ds = lich.map(([v]) => v); tat(ds); mkdirSync(NHA, { recursive: true })
  for (const [v, g] of lich) {
    const f = join(NHA, `lich-${v}.xml`); writeFileSync(f, `\ufeff${lichXml(v, g, { sid })}`, 'utf16le')
    const r = schtasks('/Create', '/F', '/TN', tenLich(v), '/XML', f); rmSync(f); if (r.status !== 0) { tat(ds); throw new Error(`Windows chưa nhận lịch: ${(r.stderr ?? '').trim()}`) }
  }
  // Chạy thử phần canh một lần. Đọc kết quả từ file vì chữ schtasks in ra đổi theo ngôn ngữ máy.
  rmSync(KET_QUA, { force: true }); schtasks('/Run', '/TN', tenLich('canh')); let kq = null
  for (let i = 0; i < 80 && !kq; i++) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500); if (existsSync(KET_QUA)) try { kq = JSON.parse(readFileSync(KET_QUA, 'utf8')) } catch { /* đang ghi dở */ } }
  if (kq?.ma === 0) return
  tat(ds); throw new Error(`${kq ? 'Lịch chạy được nhưng phần canh số báo lỗi' : 'Windows không cho tự chạy (phần mềm diệt virus có thể đang chặn)'}, đã tắt lịch. Xem ${NHAT_KY}, sửa xong rồi bật lại.`)
}

/** Lịch Windows không tự chuyển chữ in ra vào file, nên phần tự chạy tự ghi nhật ký và mã kết thúc. */
export function ghiNhatKy(viec) {
  const ghi = (...a) => { mkdirSync(NHA, { recursive: true }); appendFileSync(NHAT_KY, `${a.join(' ')}\n`) }; console.log = ghi; console.error = ghi
  process.on('exit', (ma) => writeFileSync(KET_QUA, JSON.stringify({ viec, ma, luc: new Date().toISOString() })))
}
