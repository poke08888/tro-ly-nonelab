# Trợ lý số liệu Nonelab

Hỏi số công ty bằng tiếng Việt, chạy ngay trên máy của bạn. Trợ lý tự tra nhiều bước, tách nguyên nhân, kiểm chéo rồi mới trả lời. Mỗi sáng nó viết sẵn bản tin, và báo khi có số bất thường.

Repo này chỉ có chương trình, không có số liệu hay mật khẩu.

## Bạn cần có

- File gói cá nhân (đuôi `.goi`) tải từ link riêng, và mật khẩu riêng được gửi qua kênh khác.
- [Node.js](https://nodejs.org) bản LTS, từ 22.13 trở lên.
- [Claude Code](https://code.claude.com/docs) đăng nhập bằng gói Claude của bạn. Codex cũng dùng được.

Muốn nhờ Claude hoặc Codex cài giúp thì đưa nó file [CAI-DAT-CHO-AGENT.md](CAI-DAT-CHO-AGENT.md) (máy Mac) hoặc [CAI-DAT-CHO-AGENT-WIN.md](CAI-DAT-CHO-AGENT-WIN.md) (Windows).

## Cài trên máy Mac (khoảng 5 phút)

```bash
cd ~
git clone https://github.com/poke08888/tro-ly-nonelab.git
cd tro-ly-nonelab
node cai-dat.mjs ~/Downloads/ten-ban.goi     # nhập mật khẩu riêng khi được hỏi
tro-ly                                       # bắt đầu hỏi
```

Để repo ngay trong thư mục nhà như trên. Nằm trong Desktop, Documents hay Downloads thì macOS có thể chặn bản tin tự chạy.

## Cài trên Windows 10, 11 (khoảng 10 phút)

Cần thêm [Git](https://git-scm.com/downloads/win). Mở PowerShell bình thường, không phải bản quản trị, và không dùng WSL:

```powershell
cd $HOME
git clone https://github.com/poke08888/tro-ly-nonelab.git
cd tro-ly-nonelab
node cai-dat.mjs "$HOME\Downloads\ten-ban.goi"     # nhập mật khẩu riêng khi được hỏi
```

Mở cửa sổ PowerShell mới rồi gõ `tro-ly`.

## Lần đầu mở

Claude Code hỏi có tin thư mục này không: chọn có.

## Hỏi thế nào

- Hôm qua từng thương hiệu bán bao nhiêu, so với cùng thứ tuần trước?
- Vì sao doanh số tuần này giảm? Tách theo sàn và sản phẩm.
- Sản phẩm nào chi quảng cáo nhiều mà lãi kém nhất 30 ngày qua?
- Theo dõi giúp tôi ROAS của một thương hiệu tới cuối tháng, dưới 3 thì báo.
- Viết báo cáo tháng trước của một thương hiệu, lưu ra file.

Trả lời sai hoặc chưa đúng ý thì nói thẳng: "sai rồi, tính theo…" hoặc "từ nay luôn…". Nó xin lưu lại và lần sau làm theo.

Mỗi con số có mã vết dạng `v123`. Thấy số lạ thì gõ `tro-ly vet v123` để xem câu tra phía sau.

## Để nó tự làm việc mỗi ngày

```
tro-ly hen-gio bat 7:30
```

- **Bản tin sáng**: số hôm qua, tối đa ba chuyện cần để ý kèm nguyên nhân, và những việc bạn nhờ theo dõi. Lưu ở `ket-qua/ban-tin/`.
- **Canh số**: từ 10 giờ tới 22 giờ, 2 giờ một lần. Chỉ báo khi một thương hiệu lệch từ 40% và từ 20 triệu đồng trở lên so với cùng giờ hôm qua. Phần này không dùng AI nên không tốn lượt.

Khi tự chạy, trợ lý chỉ được đọc. Nó không ghi nhớ thêm, không sửa file nào khác, không gửi gì đi. Bản tin dùng lượt trong gói Claude của bạn. Tắt bằng `tro-ly hen-gio tat`.

Máy ngủ lúc tới giờ thì chạy bù khi mở lại. Trên Windows bạn phải đang đăng nhập.

## Bạn nắm toàn bộ trí nhớ của nó

| Lệnh | Làm gì |
|---|---|
| `tro-ly nho` | Xem từng điều nó đang nhớ về bạn |
| `tro-ly nho sua 5 …` · `tro-ly nho xoa 5` | Sửa, xoá một điều |
| `tro-ly theo-doi` · `tro-ly theo-doi xoa 3` | Việc đang theo dõi |
| `tro-ly de-xuat` | Cách tính bạn thấy nên áp dụng cho cả công ty, để chép gửi người phụ trách |
| `tro-ly ban-tin` · `tro-ly canh` | Chạy ngay, không đợi tới giờ |
| `tro-ly codex` | Mở bằng Codex thay cho Claude |
| `tro-ly cap-nhat` | Lấy chương trình và tri thức mới |
| `tro-ly kiem-tra` | Xem máy đã sẵn sàng chưa |

## Cái gì nằm ở đâu

- **Trên máy bạn** (`~/.tro-ly`): tri thức công ty, điều đã dặn, nhật ký tra cứu 90 ngày, khoá riêng.
- **Cần mạng**: lấy số mới từ quanly, và AI (Claude hoặc Codex). Câu hỏi cùng số liệu liên quan được gửi tới nhà cung cấp AI bạn chọn.
- Chỉ đọc: trợ lý không sửa được số, đơn hàng hay quảng cáo, và không xem được thông tin cá nhân của người mua.
- Trên máy có tài liệu công ty, nên bật mã hoá ổ đĩa (FileVault trên Mac, BitLocker hoặc mã hoá thiết bị trên Windows) và khoá màn hình. Mất máy hoặc lộ mật khẩu thì báo ngay để khoá.

## Khi gặp lỗi

| Thấy gì | Làm gì |
|---|---|
| Máy không nhận ra lệnh `node` | Cài Node.js, mở lại cửa sổ lệnh |
| Máy không nhận ra lệnh `tro-ly` | Mac: chạy dòng `export PATH…` mà bước cài đã in ra, mở lại Terminal. Windows: mở cửa sổ PowerShell mới |
| "Mật khẩu không đúng" | Chép lại đủ 5 nhóm ký tự, kể cả dấu gạch |
| "Khoá của bạn không còn hiệu lực" | Xin gói mới rồi chạy lại `node cai-dat.mjs` |
| Windows báo không cho tự chạy | Phần mềm diệt virus có thể đang chặn. Hỏi đáp vẫn dùng được, bản tin thì tự gõ `tro-ly ban-tin` |

Gỡ: chạy `tro-ly hen-gio tat`, rồi xoá thư mục repo và `~/.tro-ly`.

Người làm gói đọc [docs/quan-tri.md](docs/quan-tri.md). Lý do thiết kế ở [docs/thiet-ke.md](docs/thiet-ke.md).
