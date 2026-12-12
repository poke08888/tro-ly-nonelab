# Trợ lý số liệu Nonelab

Hỏi số công ty bằng tiếng Việt, ngay trên máy của bạn. Trợ lý tự tra nhiều bước, tách nguyên nhân, kiểm chéo rồi mới trả lời.

Repo này chỉ có chương trình. Số liệu và tri thức công ty nằm trên máy chủ, chỉ mở bằng link và mật khẩu riêng của bạn.

## Bạn cần có

- Link riêng và mật khẩu riêng, gửi qua hai kênh khác nhau.
- [Claude Code](https://code.claude.com/docs), dùng gói Claude của bạn. Codex cũng dùng được.

## Cài trên máy tính (khoảng 5 phút)

```bash
git clone https://github.com/poke08888/tro-ly-nonelab.git
cd tro-ly-nonelab
bash cai-dat.sh          # dán link riêng khi được hỏi
tro-ly dang-nhap         # trình duyệt mở ra, nhập mật khẩu riêng
tro-ly                   # bắt đầu hỏi
```

Lần đầu mở, Claude Code hỏi có tin thư mục này không: chọn có.

Windows: mở PowerShell trong thư mục vừa tải rồi chạy ba lệnh sau. Những lần sau chỉ cần lệnh cuối.

```powershell
claude mcp add --transport http --scope local tro-ly "LINK_RIÊNG_CỦA_BẠN"
claude mcp login tro-ly
claude
```

## Dùng trên điện thoại hoặc claude.ai

Vào Cài đặt, mục Connectors, thêm connector tuỳ chỉnh, dán link riêng rồi nhập mật khẩu. Cách này không cần cài gì. Câu khó thì nên hỏi trên máy tính, vì ở đó có thêm bước kiểm độc lập trước khi trả lời.

## Hỏi thế nào

- Hôm qua từng thương hiệu bán bao nhiêu, so với cùng thứ tuần trước?
- Vì sao doanh số tuần này giảm? Tách theo sàn và sản phẩm.
- Sản phẩm nào chi quảng cáo nhiều mà lãi kém nhất 30 ngày qua?
- Viết báo cáo tháng trước của một thương hiệu, lưu ra file.

Trợ lý trả lời sai hoặc chưa đúng ý thì nói thẳng: "sai rồi, tính theo…" hoặc "từ nay luôn…". Nó sẽ xin lưu lại và lần sau làm theo. Lời dặn riêng chỉ áp dụng cho bạn. Cách tính chung của công ty phải qua người phụ trách duyệt.

Mỗi con số có mã vết dạng `v123`. Thấy số lạ thì gửi mã này cho người quản trị để xem đúng câu tra phía sau.

## Nên biết

- Chỉ đọc. Trợ lý không sửa được số, đơn hàng hay quảng cáo.
- Không xem được thông tin cá nhân của người mua.
- Mọi lượt tra được ghi lại 90 ngày dưới tên bạn. Người quản trị xem được.
- Không chia sẻ link và mật khẩu. Nghi lộ hoặc mất máy thì báo ngay để khoá.

## Khi gặp lỗi

| Thấy gì | Làm gì |
|---|---|
| Trợ lý nói không có công cụ `tro-ly` | Chạy `tro-ly dang-nhap` |
| "Link sai hoặc đã bị khoá" | Xin lại link |
| "Sai quá nhiều lần" | Đợi 15 phút |
| Muốn bản mới nhất | Chạy `tro-ly cap-nhat` |

Người vận hành đọc [docs/van-hanh.md](docs/van-hanh.md). Cách thiết kế và lý do ở [docs/thiet-ke.md](docs/thiet-ke.md).
