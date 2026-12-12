// Gọi hệ thống số liệu bằng khoá riêng của người này. Chỉ đọc, quyền do hệ thống đó quyết định.
export function taoNguon({ url, khoa, hanMs = 85_000, fetchImpl = fetch }) {
  async function goi(method, params = {}) {
    let r
    try {
      r = await fetchImpl(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(hanMs),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${khoa}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      })
    } catch (e) {
      throw new Error(e.name === 'TimeoutError' ? `timeout: hệ thống số liệu chưa trả lời sau ${hanMs / 1000} giây. Thu hẹp kỳ hoặc thương hiệu rồi thử lại.` : 'Không nối được hệ thống số liệu. Kiểm tra mạng. Tri thức và lời dặn trên máy vẫn dùng được.')
    }
    if (r.status === 401 || r.status === 403) throw new Error('Khoá của bạn không còn hiệu lực. Báo người quản trị cấp gói mới.')
    let j; try { j = await r.json() } catch { throw new Error(`Hệ thống số liệu trả lời không đọc được (mã ${r.status}).`) }
    if (j.error) throw new Error(String(j.error.message ?? 'Lỗi hệ thống số liệu'))
    return j.result
  }
  return {
    ds: async () => (await goi('tools/list')).tools ?? [],
    goi: (name, a = {}) => goi('tools/call', { name, arguments: a }),
    /** Gọi rồi đọc JSON, cho phần chạy bằng mã. */
    async so(name, a) {
      const r = await goi('tools/call', { name, arguments: a }); const t = r.content?.find((c) => c.type === 'text')?.text ?? ''
      if (r.isError) throw new Error(t.slice(0, 300)); return JSON.parse(t)
    },
  }
}
