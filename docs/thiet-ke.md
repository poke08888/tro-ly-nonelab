# Thiết kế và lý do

```
Máy của bạn
  Claude Code hoặc Codex ──► MCP server cục bộ ──► quanly (khoá riêng, chỉ đọc)
                               │
                               ├ quy trình, luật tính số, tài liệu công ty
                               ├ điều đã dặn, việc theo dõi
                               └ vết từng câu tra
  Hẹn giờ ──► canh số (mã thường) ──► bản tin sáng (AI, chỉ đọc)
```

| Quyết định | Lý do |
|---|---|
| Chạy trên máy từng người, không dựng máy chủ | quanly đã có cổng số liệu theo từng người. Thêm một máy chủ là thêm một chỗ phải trông và một chỗ có thể lộ |
| Không tự viết ứng dụng chat | Claude Code và Codex đã lo phần suy luận nhiều bước. Repo chỉ thêm thứ chúng không có: số, luật và trí nhớ công ty |
| Số luôn lấy mới, không chép về máy | Bản chép sẽ cũ và lệch với màn quanly |
| Quyền kiểm ở quanly | Cùng cách OpenAI làm cho trợ lý dữ liệu nội bộ: ai chỉ tra được thứ họ vốn được xem ([nguồn](https://openai.com/index/inside-our-in-house-data-agent/)) |
| Số màn trước, SQL sau; có kho câu SQL mẫu | Anthropic bắt trợ lý dùng lớp định nghĩa chung trước ([nguồn](https://claude.com/blog/how-anthropic-enables-self-service-data-analytics-with-claude)). Atlan thử 107 câu: chỉ có mô tả bảng đúng 32–44%, có SQL cũ đúng 70–83%, số của bên bán sản phẩm ([nguồn](https://atlan.com/context-and-chaos/issue/analytics-agent-bench-lessons-from-150-runs/)) |
| Ít công cụ riêng (năm) | Vercel bỏ phần lớn công cụ của trợ lý dữ liệu, nhanh hơn 3,5 lần trên 5 câu thử ([nguồn](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools)) |
| Tác tử phản biện cho câu quyết định | Anthropic đo được đúng thêm 6%, đổi lại tốn thêm 32% token và chậm thêm 72% |
| Lời sửa riêng dùng ngay, luật chung phải duyệt | Một người nói sai không làm sai câu trả lời của cả công ty |

## Học từ Claude Duet và OpenAI Dots

| Họ làm | Bộ này làm |
|---|---|
| Duet gửi bản tin mỗi sáng và vài giờ xem lại một lần ([nguồn](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet)) | Bản tin sáng, canh số 2 giờ một lần |
| Việc tự chạy của Duet và Dots đều trừ vào hạn mức của gói | Canh số bằng mã thường, không tốn lượt AI. Chỉ bản tin mới dùng AI |
| Khi tự tìm việc, Dots chỉ có công cụ đọc ([nguồn](https://www.aiinterviewagents.com/blog/how-openai-dots-work)) | Bản tin chạy với MCP server ở chế độ chỉ đọc: công cụ ghi không tồn tại, không có dòng lệnh, không có web |
| Duet hỏi trước khi làm việc quan trọng; Dots có mức "không bao giờ" mà người dùng không tắt được | Ba mức: tự làm, hỏi trước, không làm |
| Dots nhận việc theo dõi định kỳ | "Theo dõi giúp tôi…", có hạn, hiện trong bản tin |
| Điều Dots tự nhớ chỉ xoá được khi xoá cả dot ([nguồn](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)) | Làm ngược lại: xem, sửa, xoá từng điều |
| Duet hết lượt thì bản tin dừng | AI không chạy được thì bản tin vẫn có phần canh số |

Không lấy theo: máy tính đám mây riêng, tự gửi thư, tự mua hàng. Bộ này chỉ để đọc số.

## Bảo mật

- Gói cá nhân mã hoá AES-256-GCM, khoá sinh từ mật khẩu bằng scrypt. Mật khẩu do máy sinh, khoảng 144 bit.
- Sau khi cài, khoá và tri thức nằm trong `~/.tro-ly` dạng đọc được, quyền file chỉ cho tài khoản máy đó. Ai vào được tài khoản máy là đọc được, nên cần FileVault và khoá màn hình.
- Chỉ gọi quanly qua HTTPS, không theo chuyển hướng. Quanly chỉ lưu băm của khoá.
- Lời dặn không chép sang nhật ký, nên xoá là mất. Nội dung trông giống khoá hay mật khẩu thì không lưu.
- Không có gói phụ thuộc ngoài.

Giới hạn còn lại: số liệu được gửi tới nhà cung cấp AI để trả lời. Người có quyền xem thì chép số ra ngoài được. Tri thức đã cài lên máy thì không thu hồi từ xa được.
