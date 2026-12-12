# Thiết kế và lý do

```
Claude Code · claude.ai · Codex
        │  MCP, đăng nhập OAuth bằng mật khẩu riêng
        ▼
Cổng (repo này): nhận diện người hỏi · quy trình · luật · trí nhớ riêng · vết
        │  khoá riêng của đúng người đó
        ▼
quanly: tính số và kiểm quyền
```

| Quyết định | Lý do |
|---|---|
| Không tự viết ứng dụng chat | Claude Code và Codex đã lo phần suy luận nhiều bước. Repo chỉ thêm thứ chúng không có: số, luật và trí nhớ công ty |
| Tri thức ở cổng, không chép vào máy | Sửa một chỗ, mọi người dùng ngay. Anthropic đo được độ đúng tụt từ khoảng 95% còn khoảng 65% sau một tháng không bảo trì bộ kỹ năng ([nguồn](https://claude.com/blog/how-anthropic-enables-self-service-data-analytics-with-claude)) |
| Quyền theo người, kiểm ở hệ thống gốc | Cùng cách OpenAI làm cho trợ lý dữ liệu nội bộ: ai chỉ tra được thứ họ vốn được xem ([nguồn](https://openai.com/index/inside-our-in-house-data-agent/)) |
| Số màn trước, SQL sau | Anthropic bắt trợ lý dùng lớp định nghĩa chung trước, SQL thô chỉ khi lớp đó không trả lời được |
| Có kho câu SQL mẫu | Thử nghiệm của Atlan trên 107 câu: chỉ có mô tả bảng đúng 32–44%, có SQL cũ đúng 70–83%. Đây là số của bên bán sản phẩm ([nguồn](https://atlan.com/context-and-chaos/issue/analytics-agent-bench-lessons-from-150-runs/)) |
| Ít công cụ riêng (bốn) | Vercel bỏ phần lớn công cụ của trợ lý dữ liệu, nhanh hơn 3,5 lần trên 5 câu thử ([nguồn](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools)) |
| Quy trình nêu mục tiêu, không kê từng bước bấm | OpenAI ghi nhận lời dặn quá chi tiết làm kết quả kém đi |
| Tác tử phản biện cho câu quyết định | Anthropic đo được đúng thêm 6%, đổi lại tốn thêm 32% token và chậm thêm 72% |
| Lời sửa riêng dùng ngay, luật chung phải duyệt | Một người nói sai không làm sai câu trả lời của cả công ty |
| Mã vết cạnh con số | Kiểm lại được đúng câu tra đã sinh ra số đó |

## Bảo mật

- OAuth 2.1 với PKCE. Thẻ truy cập sống 1 giờ, thẻ làm mới 30 ngày, xoay mỗi lần dùng. Dùng lại thẻ cũ thì cả bộ bị thu hồi.
- Mỗi người có địa chỉ và nơi cấp thẻ riêng. Thẻ của người này vô dụng ở link người khác.
- Mật khẩu do máy sinh, lưu bằng scrypt. Sai 5 lần thì khoá 15 phút.
- Khoá gọi hệ thống gốc mã hoá AES-256-GCM. Thẻ và mã chỉ lưu băm.
- Chỉ trả kết quả đăng nhập về máy người dùng hoặc claude.ai, claude.com, chatgpt.com, openai.com.
- Không có gói phụ thuộc ngoài.

Giới hạn còn lại: số liệu được gửi tới nhà cung cấp AI mà người dùng chọn để trả lời. Người có link, mật khẩu và quyền xem đầy đủ thì chép số ra ngoài được; cổng chỉ ghi vết, không ngăn được việc đó.
