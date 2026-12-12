// Cổng HTTP. Đứng sau nginx (TLS). Mặc định chỉ nghe 127.0.0.1.
import http from 'node:http'
import { pathToFileURL } from 'node:url'
import { moKho } from './kho.mjs'
import { taoMcp } from './mcp.mjs'
import { HOST_MAC_DINH, taoOAuth } from './oauth.mjs'
import { trangHuongDan, trangLoi } from './trang.mjs'

const DAU = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  // Không đặt form-action: trình duyệt sẽ chặn luôn bước chuyển hướng về ứng dụng sau khi gửi mật khẩu.
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
}

async function docThan(req, tran = 1_000_000) {
  const ds = []; let n = 0
  for await (const c of req) { n += c.length; if (n > tran) throw Object.assign(new Error('Quá lớn'), { ma: 413 }); ds.push(c) }
  return Buffer.concat(ds).toString('utf8')
}

export function taoMayChu({ kho, goc, gocUrl, hosts = HOST_MAC_DINH, ipTuProxy = false, fetchImpl, hanMs }) {
  const oauth = taoOAuth({ kho, goc, hosts, fetchImpl })
  const xuLy = taoMcp({ kho, gocUrl, fetchImpl, hanMs })
  const json = (res, ma, o, them = {}) => { res.writeHead(ma, { ...DAU, 'Content-Type': 'application/json; charset=utf-8', ...them }); res.end(o === null ? '' : JSON.stringify(o)) }
  const trang = (res, ma, t) => { res.writeHead(ma, { ...DAU, 'Content-Type': 'text/html; charset=utf-8' }); res.end(t) }
  const ve = (res, u) => { res.writeHead(302, { ...DAU, Location: u }); res.end() }

  return http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x'); const d = u.pathname
      if (d === '/suc-khoe') return json(res, 200, { ok: true })

      // Hồ sơ dò tìm. Chấp nhận cả hai cách đặt đường dẫn mà các ứng dụng đang dùng.
      const truoc = /^\/\.well-known\/(oauth-protected-resource|oauth-authorization-server|openid-configuration)\/m\/([\w-]{22})(?:\/mcp)?$/.exec(d)
      const sau = /^\/m\/([\w-]{22})(?:\/mcp)?\/\.well-known\/(oauth-protected-resource|oauth-authorization-server|openid-configuration)$/.exec(d)
      const wk = truoc ? { loai: truoc[1], duong: truoc[2] } : sau && { loai: sau[2], duong: sau[1] }
      if (wk && req.method === 'GET') {
        const n = kho.nguoiTheoDuong(wk.duong); if (!n) return json(res, 404, { error: 'not_found' })
        return json(res, 200, wk.loai === 'oauth-protected-resource' ? oauth.moTaTaiNguyen(n) : oauth.moTaMayChu(n))
      }

      const m = /^\/m\/([\w-]{22})(?:\/(mcp|authorize|token|register|revoke))?\/?$/.exec(d)
      const n = m && kho.nguoiTheoDuong(m[1])
      if (!n) return d.startsWith('/m/') && req.method === 'GET' ? trang(res, 404, trangLoi('Link không đúng hoặc đã bị khoá.')) : json(res, 404, { error: 'not_found' })
      const viec = m[2], ip = (ipTuProxy && req.headers['x-real-ip']) || req.socket.remoteAddress || '?'

      if (!viec) return req.method === 'GET' ? trang(res, 200, trangHuongDan(oauth.taiNguyen(n))) : json(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET' })

      if (viec === 'authorize') {
        const r = req.method === 'GET' ? await oauth.moDangNhap(n, u.searchParams)
          : req.method === 'POST' ? await oauth.nhapMatKhau(n, new URLSearchParams(await docThan(req, 10_000)), ip) : { ma: 405, trang: trangLoi('Không hỗ trợ.') }
        return r.ve ? ve(res, r.ve) : trang(res, r.ma, r.trang)
      }
      if (viec !== 'mcp') {
        if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' }, { Allow: 'POST' })
        const than = await docThan(req, 20_000)
        if (viec === 'register') { let b; try { b = JSON.parse(than) } catch { return json(res, 400, { error: 'invalid_client_metadata' }) } return json(res, ...oauth.dangKy(b)) }
        const p = new URLSearchParams(than)
        if (viec === 'token') return json(res, ...oauth.doiThe(n, p))
        oauth.thuHoi(n, p); return json(res, 200, {})
      }

      // ---- /mcp
      if (req.headers.origin && !hosts.some((h) => req.headers.origin === `https://${h}`)) return json(res, 403, { error: 'origin_not_allowed' })
      const the = /^Bearer\s+([\w-]{43})$/i.exec(req.headers.authorization ?? '')?.[1]
      if (!the || !kho.theVao(the, n.id)) return json(res, 401, { error: 'invalid_token' }, { 'WWW-Authenticate': oauth.thachThuc(n, the ? ', error="invalid_token"' : '') })
      if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' }, { Allow: 'POST' })
      let b; try { b = JSON.parse(await docThan(req)) } catch (e) { if (e.ma) throw e; return json(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) }
      if (Array.isArray(b)) return json(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Không nhận gộp nhiều thông điệp' } })
      const r = await xuLy(n, b)
      if (r) return json(res, 200, r)
      res.writeHead(202, DAU); return res.end()
    } catch (e) {
      if (!e.ma) console.error('[cong] lỗi:', e)
      if (!res.headersSent) json(res, e.ma ?? 500, { error: e.ma ? 'payload_too_large' : 'server_error' }); else res.end()
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { KHOA_CHU, GOC, NGUON_SO, KHO = './du-lieu/cong.db', CONG = '8885', DIA_CHI = '127.0.0.1', HOST_CHO_PHEP, IP_TU_PROXY } = process.env
  if (!GOC || !NGUON_SO) { console.error('Thiếu GOC (địa chỉ công khai của cổng) hoặc NGUON_SO (địa chỉ MCP số liệu)'); process.exit(1) }
  const kho = moKho(KHO, { khoaChu: KHOA_CHU })
  const sv = taoMayChu({ kho, goc: GOC.replace(/\/+$/, ''), gocUrl: NGUON_SO, hosts: HOST_CHO_PHEP ? HOST_CHO_PHEP.split(',').map((s) => s.trim()) : undefined, ipTuProxy: IP_TU_PROXY === '1' })
  kho.don(); setInterval(() => kho.don(), 3600_000).unref()
  sv.listen(Number(CONG), DIA_CHI, () => console.log(`Cổng trợ lý chạy ở http://${DIA_CHI}:${CONG}, địa chỉ công khai ${GOC}`))
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => sv.close(() => { kho.dong(); process.exit(0) }))
}
