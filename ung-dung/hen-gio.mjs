// Hẹn giờ: macOS bằng launchd, Windows bằng Task Scheduler (win.mjs). Máy ngủ lúc tới giờ thì chạy ngay khi mở máy lại.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { BO, NHA } from './nha.mjs'
import * as win from './win.mjs'

const CHO = join(homedir(), 'Library/LaunchAgents')
const nhan = (v) => `asia.nonelab.tro-ly.${v}`, file = (v) => join(CHO, `${nhan(v)}.plist`)
const thoat = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const luc = (h, m) => `<dict><key>Hour</key><integer>${h}</integer><key>Minute</key><integer>${m}</integer></dict>`

export function plist(viec, gio, duong = {}) {
  const path = [...new Set([dirname(process.execPath), ...Object.values(duong).filter(Boolean).map((x) => dirname(x)), '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].join(':')
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${nhan(viec)}</string>
<key>ProgramArguments</key><array><string>${thoat(process.execPath)}</string><string>${thoat(join(BO, 'ung-dung/lenh.mjs'))}</string><string>${viec}</string><string>--tu-chay</string></array>
<key>WorkingDirectory</key><string>${thoat(BO)}</string>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${thoat(path)}</string><key>TRO_LY_NHA</key><string>${thoat(NHA)}</string></dict>
<key>StartCalendarInterval</key><array>${gio.map(([h, m]) => luc(h, m)).join('')}</array>
<key>StandardErrorPath</key><string>${thoat(join(NHA, 'tu-chay.log'))}</string><key>StandardOutPath</key><string>${thoat(join(NHA, 'tu-chay.log'))}</string>
</dict></plist>
`
}
const dich = () => `gui/${process.getuid()}`
function canMac() { if (process.platform !== 'darwin') throw new Error('Hẹn giờ chỉ có trên máy Mac và Windows. Máy khác: tự gõ "tro-ly ban-tin" khi cần.') }

export function tat() { if (win.WIN) return win.tat(['ban-tin', 'canh']); canMac(); for (const v of ['ban-tin', 'canh']) { spawnSync('launchctl', ['bootout', `${dich()}/${nhan(v)}`]); if (existsSync(file(v))) rmSync(file(v)) } }
export function bat(gioSang, duong) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(gioSang); if (!m) throw new Error('Giờ phải dạng 7:30')
  const lich = [['ban-tin', [[+m[1], +m[2]]]], ['canh', [10, 12, 14, 16, 18, 20, 22].map((h) => [h, 5])]]
  if (win.WIN) return win.bat(lich)
  canMac(); tat(); mkdirSync(CHO, { recursive: true })
  for (const [v, g] of lich) {
    writeFileSync(file(v), plist(v, g, duong))
    const r = spawnSync('launchctl', ['bootstrap', dich(), file(v)], { encoding: 'utf8' }); if (r.status) throw new Error(`macOS chưa nhận lịch: ${r.stderr.trim()}`)
  }
  // Chạy thử phần canh một lần: macOS có thể lặng lẽ chặn nếu repo hoặc Node nằm ở ổ ngoài, Desktop, Documents.
  const l = `${dich()}/${nhan('canh')}`; spawnSync('launchctl', ['kickstart', l])
  for (let i = 0; i < 20; i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500)
    const ma = /last exit code = (\d+)/.exec(spawnSync('launchctl', ['print', l], { encoding: 'utf8' }).stdout)?.[1]
    if (ma === '0') return
    if (ma) break
  }
  tat()
  throw new Error(`macOS chặn không cho tự chạy, đã tắt lịch. Để repo trong thư mục nhà (không phải Desktop, Documents, ổ ngoài) và dùng Node cài trên ổ trong (đang dùng ${process.execPath}), rồi bật lại. Vẫn bị thì xem ${join(NHA, 'tu-chay.log')}.`)
}
