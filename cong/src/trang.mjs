// Ba trang nhỏ của cổng: giới thiệu cách nối, đăng nhập, báo lỗi. Không có JavaScript, không tải gì từ ngoài.
const ma = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const khung = (tieuDe, than) => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${ma(tieuDe)}</title><style>
:root{--nen:#f6f7f3;--mat:#fff;--chu:#1c211b;--phu:#5c6459;--vien:#d9ddd3;--nhan:#2f6b3a;--trenNhan:#fff;--loi:#a3291f}
@media(prefers-color-scheme:dark){:root{--nen:#141713;--mat:#1d211b;--chu:#eceee8;--phu:#a5ad9f;--vien:#343a31;--nhan:#8fce8a;--trenNhan:#10160f;--loi:#ff9d92;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--nen);color:var(--chu);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;padding:8vh 16px}
main{max-width:34rem;margin:0 auto;background:var(--mat);border:1px solid var(--vien);border-radius:12px;padding:28px}
h1{font-size:1.4rem;line-height:1.25;margin:0 0 12px}h2{font-size:1rem;margin:24px 0 6px}p,ol{margin:0 0 12px}ol{padding-left:1.2rem}.phu{color:var(--phu);font-size:.92rem}
label{display:block;font-weight:600;margin:18px 0 6px}input{width:100%;font:inherit;padding:11px 12px;border:1px solid var(--vien);border-radius:8px;background:var(--nen);color:var(--chu)}
button{margin-top:14px;width:100%;font:inherit;font-weight:600;padding:12px;border:0;border-radius:8px;background:var(--nhan);color:var(--trenNhan);cursor:pointer}
input:focus-visible,button:focus-visible{outline:3px solid var(--nhan);outline-offset:2px}.loi{color:var(--loi);font-weight:600}
code{display:block;overflow-x:auto;white-space:nowrap;background:var(--nen);border:1px solid var(--vien);border-radius:8px;padding:10px 12px;font-size:.86rem;user-select:all}</style></head><body><main>${than}</main></body></html>`

export const trangDangNhap = ({ ten, ungDung, noi, yc, bao }) => khung('Đăng nhập trợ lý Nonelab', `
<h1>Cho ${ma(ungDung)} đọc số liệu bằng tài khoản ${ma(ten)}</h1>
<p>Sau khi đăng nhập, ứng dụng này tra được mọi số liệu mà tài khoản của bạn được xem.</p>
<p class="phu">Kết quả trả về: ${ma(noi)}. Chỉ nhập mật khẩu nếu chính bạn vừa bấm kết nối.</p>
${bao ? `<p class="loi" role="alert">${ma(bao)}</p>` : ''}
<form method="post"><input type="hidden" name="yc" value="${ma(yc)}">
<label for="mk">Mật khẩu riêng</label><input id="mk" name="mat_khau" type="password" autocomplete="current-password" required autofocus>
<button>Đăng nhập</button></form>`)

export const trangLoi = (chu) => khung('Chưa kết nối được', `<h1>Chưa kết nối được</h1><p>${ma(chu)}</p>`)

export const trangHuongDan = (link) => khung('Trợ lý Nonelab', `
<h1>Đường link riêng của bạn</h1><p>Dùng link này cùng mật khẩu riêng để nối trợ lý. Không gửi cho người khác.</p><code>${ma(link)}</code>
<h2>Trên máy tính, đào số sâu</h2><p>Tải bộ cài từ GitHub, chạy file cài đặt rồi dán link trên khi được hỏi.</p>
<h2>Trên claude.ai hoặc ứng dụng Claude</h2><ol><li>Vào Cài đặt, mục Connectors, chọn thêm connector tuỳ chỉnh.</li><li>Dán link trên, bấm kết nối và nhập mật khẩu riêng.</li></ol>
<p class="phu">Mọi lượt tra được ghi lại 90 ngày để kiểm tra số và bảo mật.</p>`)
