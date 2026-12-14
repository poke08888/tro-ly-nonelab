// Tìm và chạy bộ não (Claude Code hoặc Codex) ở chế độ chỉ đọc, dùng cho bản tin tự chạy.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { BO, NHA } from './nha.mjs'
import { bao, lenhThat, WIN } from './win.mjs'

export function timNao() {
  const noi = [...(process.env.PATH ?? '').split(delimiter), join(homedir(), '.local/bin'), ...(WIN ? [join(process.env.APPDATA ?? '', 'npm'), join(process.env.LOCALAPPDATA ?? '', 'Microsoft\\WinGet\\Links')] : ['/opt/homebrew/bin', '/usr/local/bin'])]
  const duoi = WIN ? ['.exe', '.cmd'] : ['']
  const tim = (t) => noi.filter(Boolean).flatMap((d) => duoi.map((x) => join(d, t + x))).find(existsSync) ?? null
  return { claude: tim('claude'), codex: tim('codex') }
}

export function chayNao(c, cau, { hanMs = 15 * 60_000, model = 'opus', nha = NHA } = {}) {
  const env = { TRO_LY_CHE_DO: 'chi-doc', TRO_LY_NHA: nha }
  let lenh, a, ra = null
  if (c.nao === 'codex') {
    ra = join(mkdtempSync(join(tmpdir(), 'tro-ly-')), 'ra.md'); lenh = c.duong.codex
    a = ['exec', '--sandbox', 'read-only', '-c', `mcp_servers.tro-ly.env={TRO_LY_CHE_DO="chi-doc",TRO_LY_NHA=${JSON.stringify(nha)}}`, '--output-last-message', ra, cau]
  } else {
    const mcp = JSON.stringify({ mcpServers: { 'tro-ly': { command: process.execPath, args: [join(BO, 'ung-dung/mcp.mjs')], env } } })
    lenh = c.duong.claude
    // --tools "" : không có Bash, không ghi file, không ra mạng; chỉ còn công cụ tra số.
    a = ['-p', cau, '--model', model, '--tools', '', '--mcp-config', mcp, '--strict-mcp-config', '--setting-sources', 'project', '--allowedTools', 'mcp__tro-ly', '--max-turns', '60', '--output-format', 'json']
  }
  if (!lenh) return Promise.reject(new Error(`Không thấy ${c.nao} trên máy. Chạy lại: node cai-dat.mjs`))
  return new Promise((xong, hong) => {
    const [f, dau] = lenhThat(lenh), p = spawn(f, [...dau, ...a], { cwd: BO, stdio: ['ignore', 'pipe', 'pipe'], timeout: hanMs, windowsHide: true }); let b = '', l = ''
    p.stdout.on('data', (d) => (b += d)); p.stderr.on('data', (d) => (l += d)); p.on('error', hong)
    p.on('close', (ma) => {
      try {
        if (ra) { if (ma) throw new Error(l.slice(-300)); return xong({ chu: readFileSync(ra, 'utf8').trim(), tien: null }) }
        const j = JSON.parse(b), r = Array.isArray(j) ? j.find((x) => x.type === 'result') : j
        if (r.is_error || !r.result) throw new Error(r.result || r.subtype || 'không có câu trả lời')
        xong({ chu: r.result.trim(), tien: r.total_cost_usd ?? null })
      } catch (e) { hong(new Error(`AI chưa trả lời được: ${String(e.message).slice(0, 300) || l.slice(-300)}`)) }
    })
  })
}

/** Thông báo trên máy. Nội dung truyền thành tham số, không ghép vào câu lệnh. */
export function thongBao(tieuDe, nd) {
  if (process.env.TRO_LY_IM_LANG) return
  if (WIN) return void bao(tieuDe, nd.slice(0, 230))
  if (process.platform !== 'darwin') return
  spawnSync('osascript', ['-e', 'on run argv', '-e', 'display notification (item 1 of argv) with title (item 2 of argv)', '-e', 'end run', nd.slice(0, 230), tieuDe])
}
