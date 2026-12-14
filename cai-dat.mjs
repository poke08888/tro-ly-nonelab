#!/usr/bin/env node
// Cài trợ lý trên máy này. Chạy: node cai-dat.mjs <file gói cá nhân>
// Windows có thêm --hop-thoai: hỏi mật khẩu bằng cửa sổ riêng, dùng khi agent cài giúp.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

const [x, y] = process.versions.node.split('.').map(Number)
if (x < 22 || (x === 22 && y < 13)) { console.error(`Cần Node.js 22.13 trở lên, máy đang có ${process.versions.node}. Tải bản LTS ở https://nodejs.org rồi chạy lại.`); process.exit(1) }
const { mo } = await import('./ung-dung/goi.mjs'), { BO, docCauHinh, DUONG_KHO, ghiCauHinh, NHA, urlHopLe } = await import('./ung-dung/nha.mjs')
const { moKho } = await import('./ung-dung/kho.mjs'), { timNao } = await import('./ung-dung/nao.mjs'), { taoNguon } = await import('./ung-dung/nguon.mjs'), { hopMatKhau, lenhCmd, themPath, WIN } = await import('./ung-dung/win.mjs')

async function hoiKin(cau) {
  const im = new Writable({ write: (_c, _e, f) => f() })
  const r = createInterface({ input: process.stdin, output: im, terminal: !!process.stdin.isTTY })
  process.stdout.write(cau); const s = await r.question(''); r.close(); process.stdout.write('\n'); return s.trim()
}

try {
  const a = process.argv.slice(2), hop = a.includes('--hop-thoai'), f = a.find((v) => !v.startsWith('--'))?.replace(/^~(?=[\\/])/, () => homedir())
  if (hop && !WIN) throw new Error('--hop-thoai chỉ dùng trên Windows.')
  if (!f) throw new Error('Thiếu file gói. Ví dụ: node cai-dat.mjs ~/Downloads/ten-ban.goi')
  if (!existsSync(resolve(f))) throw new Error(`Không thấy file ${resolve(f)}`)
  const g = mo(readFileSync(resolve(f)), hop ? hopMatKhau() : await hoiKin('Mật khẩu riêng (gõ sẽ không hiện chữ): '))
  if (!g.khoa || !g.ten) throw new Error('Đây là gói tri thức, không phải gói cá nhân. Dùng: tro-ly cap-nhat <file>')
  const duong = timNao(); if (!duong.claude && !duong.codex) throw new Error('Cần cài Claude Code (https://code.claude.com/docs) hoặc Codex trước, rồi chạy lại.')
  let cu = {}; try { cu = docCauHinh() } catch { /* cài lần đầu */ }
  ghiCauHinh({ nguong: {}, model: 'opus', ...cu, ten: g.ten, url: urlHopLe(g.url), khoa: g.khoa, khoaTriThuc: g.khoaTriThuc, duong, nao: cu.nao && duong[cu.nao] ? cu.nao : duong.claude ? 'claude' : 'codex' })
  const kho = moKho(DUONG_KHO); kho.thayTriThuc(g.triThuc, g.ban); kho.dong()
  console.log(`Đã mở gói của ${g.ten}: ${g.triThuc.length} đoạn tri thức, bản ${g.ban}. Dữ liệu nằm ở ${NHA}.`)
  console.log(await taoNguon({ url: g.url, khoa: g.khoa, hanMs: 20_000 }).ds().then((d) => `Hệ thống số liệu: nối được, ${d.length} công cụ.`, (e) => `Hệ thống số liệu: chưa nối được. ${e.message}`))

  const bin = process.env.TRO_LY_BIN || join(homedir(), '.local/bin'); mkdirSync(bin, { recursive: true })
  const l = join(bin, WIN ? 'tro-ly.cmd' : 'tro-ly'), m = join(BO, 'ung-dung/lenh.mjs')
  writeFileSync(l, WIN ? lenhCmd(process.execPath, m) : `#!/bin/sh\nexec "${process.execPath}" "${m}" "$@"\n`); if (!WIN) chmodSync(l, 0o755)
  if (!(process.env.PATH ?? '').split(delimiter).includes(bin)) console.log(WIN ? (themPath(bin) ? `Đã thêm ${bin} vào PATH. Mở cửa sổ PowerShell mới thì lệnh tro-ly mới chạy.` : `Chưa tự thêm được PATH. Thêm ${bin} vào PATH của tài khoản rồi mở lại PowerShell.`) : `Chạy thêm dòng này rồi mở lại Terminal:\n  echo 'export PATH="${bin}:$PATH"' >> ~/.zshrc`)
  console.log('\nXong. Gõ "tro-ly" để hỏi, "tro-ly hen-gio bat" để có bản tin mỗi sáng. Xoá file gói vừa tải được rồi.')
} catch (e) { console.error(e.message); process.exitCode = 1 }
