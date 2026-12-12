// Đăng nhập theo chuẩn OAuth 2.1 của MCP: mỗi người là một "issuer" riêng ở /m/<đường dẫn riêng>.
// Nhờ vậy ứng dụng nào nói chuẩn MCP (Claude Code, claude.ai, Codex, ChatGPT) cũng nối được bằng đúng một đường link.
import crypto from 'node:crypto'
import { dungMatKhau, ngauNhien } from './kho.mjs'
import { trangDangNhap, trangLoi } from './trang.mjs'

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
export const HOST_MAC_DINH = ['claude.ai', 'claude.com', 'chatgpt.com', 'openai.com']

const thuocHost = (h, ds) => ds.some((d) => h === d || h.endsWith(`.${d}`))

/** Chỉ cho quay về máy của chính người dùng, hoặc về dịch vụ nằm trong danh sách cho phép. */
export function chuyenVeHopLe(u, hosts) {
  let x; try { x = new URL(u) } catch { return false }
  if (x.hash || x.username || x.password) return false
  if (x.protocol === 'http:') return LOOPBACK.has(x.hostname)
  return x.protocol === 'https:' && thuocHost(x.hostname, hosts)
}
/** So đúng từng ký tự; riêng địa chỉ loopback thì bỏ qua số cổng (RFC 8252 mục 7.3). */
export function khopChuyenVe(xin, ds) {
  if (ds.includes(xin)) return true
  try {
    const a = new URL(xin)
    if (a.protocol !== 'http:' || !LOOPBACK.has(a.hostname)) return false
    return ds.some((d) => { const b = new URL(d); return b.protocol === 'http:' && b.hostname === a.hostname && b.pathname === a.pathname && b.search === a.search })
  } catch { return false }
}

export function taoOAuth({ kho, goc, hosts = HOST_MAC_DINH, fetchImpl = fetch }) {
  const choNhap = new Map() // yêu cầu đăng nhập đang mở, sống 10 phút
  const sai = new Map()     // đếm lần sai mật khẩu
  const cimd = new Map()    // hồ sơ ứng dụng đã tải, giữ 1 giờ
  let soDangKy = []

  const issuer = (n) => `${goc}/m/${n.duong_dan}`
  const taiNguyen = (n) => `${issuer(n)}/mcp`

  const quaNhieu = (k, tran, cua) => { const t = kho.gio(); const a = (sai.get(k) ?? []).filter((x) => t - x < cua); sai.set(k, a); return a.length >= tran }
  const ghiSai = (k) => sai.set(k, [...(sai.get(k) ?? []), kho.gio()])

  async function timKhach(id) {
    if (!/^https:\/\//.test(id ?? '')) return kho.khach(id)
    const c = cimd.get(id); if (c && c.den > kho.gio()) return c.k
    const u = new URL(id)
    // Danh sách cho phép + không theo chuyển hướng = cổng không bị lợi dụng để gọi vào mạng nội bộ.
    if (!thuocHost(u.hostname, hosts) || u.port || u.username || u.pathname === '/') return null
    try {
      const r = await fetchImpl(id, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } })
      if (!r.ok) return null
      const chu = await r.text(); if (chu.length > 20_000) return null
      const d = JSON.parse(chu)
      if (d.client_id !== id || !Array.isArray(d.redirect_uris) || !d.redirect_uris.length) return null
      const k = { id, ten: String(d.client_name ?? u.hostname).slice(0, 80), chuyenVe: d.redirect_uris.filter((x) => typeof x === 'string' && chuyenVeHopLe(x, hosts)) }
      if (cimd.size > 200) cimd.clear()
      cimd.set(id, { k, den: kho.gio() + 3600_000 }); return k
    } catch { return null }
  }

  return {
    issuer, taiNguyen,
    thachThuc: (n, them = '') => `Bearer resource_metadata="${goc}/.well-known/oauth-protected-resource/m/${n.duong_dan}/mcp", scope="doc"${them}`,
    moTaTaiNguyen: (n) => ({ resource: taiNguyen(n), authorization_servers: [issuer(n)], scopes_supported: ['doc'], bearer_methods_supported: ['header'], resource_name: 'Trợ lý Nonelab' }),
    moTaMayChu: (n) => ({
      issuer: issuer(n), authorization_endpoint: `${issuer(n)}/authorize`, token_endpoint: `${issuer(n)}/token`,
      registration_endpoint: `${issuer(n)}/register`, revocation_endpoint: `${issuer(n)}/revoke`,
      response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'], scopes_supported: ['doc'],
      client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
    }),

    dangKy(body) {
      const t = kho.gio(); soDangKy = soDangKy.filter((x) => t - x < 3600_000)
      if (soDangKy.length >= 60) return [429, { error: 'temporarily_unavailable' }]
      const ds = body?.redirect_uris
      if (!Array.isArray(ds) || !ds.length || ds.length > 10 || !ds.every((x) => typeof x === 'string' && x.length < 500 && chuyenVeHopLe(x, hosts)))
        return [400, { error: 'invalid_redirect_uri', error_description: 'redirect_uris phải là địa chỉ loopback hoặc dịch vụ được phép' }]
      soDangKy.push(t)
      const ten = String(body.client_name ?? 'Ứng dụng').slice(0, 80)
      return [201, { client_id: kho.themKhach(ten, ds), client_name: ten, redirect_uris: ds, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], client_id_issued_at: Math.floor(t / 1000) }]
    },

    /** GET /authorize → { trang } hoặc { ve } */
    async moDangNhap(n, p) {
      const khach = await timKhach(p.get('client_id') ?? '')
      const ve = p.get('redirect_uri') ?? ''
      // Sai ứng dụng hoặc sai địa chỉ quay về thì KHÔNG chuyển hướng, chỉ báo lỗi tại chỗ.
      if (!khach) return { ma: 400, trang: trangLoi('Ứng dụng chưa đăng ký hoặc không được phép.') }
      if (!khopChuyenVe(ve, khach.chuyenVe) || !chuyenVeHopLe(ve, hosts)) return { ma: 400, trang: trangLoi('Địa chỉ quay về không khớp với ứng dụng.') }
      const trangThai = p.get('state')
      const loi = (e) => ({ ve: this.veKem(n, ve, { error: e }, trangThai) })
      if (p.get('response_type') !== 'code') return loi('unsupported_response_type')
      if (p.get('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(p.get('code_challenge') ?? '')) return loi('invalid_request')
      const tn = p.get('resource'); if (tn && tn !== taiNguyen(n)) return loi('invalid_target')
      for (const [k, v] of choNhap) if (v.den < kho.gio()) choNhap.delete(k)
      if (choNhap.size > 500) return { ma: 429, trang: trangLoi('Đang có quá nhiều lượt đăng nhập, thử lại sau vài phút.') }
      const yc = ngauNhien(); choNhap.set(yc, { nguoi: n.id, khach, ve, trangThai, thach: p.get('code_challenge'), den: kho.gio() + 600_000 })
      return { ma: 200, trang: trangDangNhap({ ten: n.ten, ungDung: khach.ten, noi: new URL(ve).host, yc }) }
    },
    veKem(n, ve, o, trangThai) { const u = new URL(ve); for (const [k, v] of Object.entries({ ...o, iss: issuer(n) })) u.searchParams.set(k, v); if (trangThai != null) u.searchParams.set('state', trangThai); return u.href },

    /** POST /authorize với mật khẩu */
    async nhapMatKhau(n, p, ip) {
      const yc = p.get('yc') ?? ''; const c = choNhap.get(yc)
      if (!c || c.nguoi !== n.id || c.den < kho.gio()) return { ma: 400, trang: trangLoi('Lượt đăng nhập đã hết hạn. Quay lại ứng dụng và bấm kết nối lại.') }
      const kIp = `${n.id}|${ip}`, kNguoi = `${n.id}`
      const lai = (bao, ma) => ({ ma, trang: trangDangNhap({ ten: n.ten, ungDung: c.khach.ten, noi: new URL(c.ve).host, yc, bao }) })
      if (quaNhieu(kIp, 5, 900_000) || quaNhieu(kNguoi, 30, 3600_000)) return lai('Sai quá nhiều lần. Đợi 15 phút rồi thử lại.', 429)
      ghiSai(kIp); ghiSai(kNguoi) // tính trước khi so để nhiều lượt song song không lách được trần
      if (!(await dungMatKhau((p.get('mat_khau') ?? '').trim(), n.mat_khau))) { kho.ghiVet({ nguoi: n.id, viec: 'dang_nhap', thamSo: { ip, ung_dung: c.khach.ten }, loi: true }); return lai('Mật khẩu chưa đúng.', 401) }
      if (!choNhap.delete(yc)) return { ma: 400, trang: trangLoi('Lượt đăng nhập đã được dùng.') }
      sai.delete(kIp); sai.delete(kNguoi)
      kho.ghiVet({ nguoi: n.id, viec: 'dang_nhap', thamSo: { ip, ung_dung: c.khach.ten } })
      return { ve: this.veKem(n, c.ve, { code: kho.taoMa({ nguoi: n.id, khach: c.khach.id, chuyenVe: c.ve, thach: c.thach }) }, c.trangThai) }
    },

    /** POST /token */
    doiThe(n, p) {
      const hong = (e) => [400, { error: e }]
      const tn = p.get('resource'); if (tn && tn !== taiNguyen(n)) return hong('invalid_target')
      const khach = p.get('client_id') ?? ''
      let bo
      if (p.get('grant_type') === 'authorization_code') {
        const m = kho.dungMa(p.get('code') ?? ''); const v = p.get('code_verifier') ?? ''
        if (!m || m.nguoi !== n.id || m.khach !== khach || m.chuyen_ve !== p.get('redirect_uri')) return hong('invalid_grant')
        if (!/^[\w.~-]{43,128}$/.test(v) || crypto.createHash('sha256').update(v).digest('base64url') !== m.thach) return hong('invalid_grant')
        bo = kho.capThe({ ho: m.ho, nguoi: n.id, khach })
      } else if (p.get('grant_type') === 'refresh_token') {
        bo = kho.xoayThe(p.get('refresh_token') ?? '', { nguoi: n.id, khach })
        if (!bo) return hong('invalid_grant')
      } else return hong('unsupported_grant_type')
      return [200, { access_token: bo.vao, token_type: 'Bearer', expires_in: bo.hetSau, refresh_token: bo.lamMoi, scope: 'doc' }]
    },
    thuHoi: (n, p) => kho.thuHoi(p.get('token') ?? '', n.id),
  }
}
