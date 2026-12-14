# Cài trợ lý số liệu Nonelab (dành cho agent)

Bạn là agent (Claude Code hoặc Codex) đang chạy trên máy Mac của người dùng. Hãy cài trợ lý số liệu Nonelab theo đúng thứ tự dưới đây. Nói chuyện với người dùng bằng tiếng Việt, ngắn, không dùng từ kỹ thuật. Mỗi bước chỉ báo một câu: đang làm gì, hoặc cần họ bấm gì.

Đích đến: `tro-ly kiem-tra` báo "Hệ thống số: nối được", và người dùng tự mở `tro-ly` hỏi được câu đầu tiên.

## Luật

- **Không hỏi, không nhận mật khẩu gói trong khung chat.** Mật khẩu chỉ được gõ vào hộp thoại ở bước 6. Người dùng lỡ dán vào chat thì đừng nhắc lại, đừng đưa vào câu lệnh; cứ dùng hộp thoại và khuyên họ xin Kevin gói mới sau khi cài.
- Không mở, không in nội dung file `.goi` và thư mục `~/.tro-ly`.
- Không dùng `sudo`. Việc gì cần mật khẩu máy thì mở bộ cài có cửa sổ cho người dùng tự bấm.
- Không sửa file trong repo, không sửa cấu hình quyền của Claude, không xoá gì của người dùng.
- Bước nào báo lỗi thì xem bảng cuối trang. Không có trong bảng, hoặc đã thử lại một lần vẫn lỗi, thì dừng và đưa nguyên văn lỗi để người dùng gửi Kevin.
- Việc đã có sẵn thì bỏ qua, không cài đè.

## Bước 1. Kiểm máy

```bash
uname -s; sw_vers -productVersion
xcode-select -p 2>/dev/null || echo "THIEU cong cu Apple"
node --version 2>/dev/null || echo "THIEU node"
command -v claude || ls ~/.local/bin/claude 2>/dev/null || echo "THIEU claude"
ls -t ~/Downloads/*.goi 2>/dev/null || echo "CHUA THAY file .goi"
```

- Không phải `Darwin`: dừng trang này. Máy Windows thì làm theo [CAI-DAT-CHO-AGENT-WIN.md](CAI-DAT-CHO-AGENT-WIN.md).
- macOS dưới 13: dừng, cần nâng macOS trước.
- Chưa thấy file `.goi`: nhờ người dùng tải file gói Kevin gửi về Downloads, rồi làm tiếp các bước khác trong lúc chờ.

## Bước 2. Công cụ của Apple

Chỉ làm khi bước 1 báo thiếu.

```bash
xcode-select --install
```

Nhờ người dùng bấm Install trong cửa sổ vừa hiện, rồi báo lại khi xong. Kiểm bằng `git --version`.

## Bước 3. Node.js 22.16 trở lên

Chỉ làm khi thiếu hoặc bản cũ hơn 22.16. Tải bộ cài chính thức, đối chiếu mã kiểm, rồi mở cho người dùng bấm:

```bash
V=$(curl -fsSL https://nodejs.org/dist/index.tab | awk -F'\t' 'NR>1 && $10!="-" && !x++ {print $1}')
D=$(mktemp -d) && cd "$D" && curl -fsSLO "https://nodejs.org/dist/$V/node-$V.pkg" \
  && curl -fsSL "https://nodejs.org/dist/$V/SHASUMS256.txt" | grep " node-$V.pkg\$" | shasum -a 256 -c - \
  && open "node-$V.pkg"
```

Chỉ mở khi mã kiểm báo `OK`. Nhờ người dùng bấm Continue tới hết (macOS sẽ hỏi mật khẩu máy của họ), rồi báo lại. Kiểm bằng `/usr/local/bin/node --version`.

## Bước 4. Claude Code và đường dẫn lệnh

Thêm đường dẫn nếu chưa có:

```bash
grep -qs '.local/bin' ~/.zshrc || echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
```

Thiếu `claude` thì cài bản chính thức:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Kiểm đăng nhập:

```bash
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"; claude auth status >/dev/null 2>&1 && echo "da dang nhap" || echo "CHUA dang nhap"
```

Chưa đăng nhập: nhờ người dùng mở cửa sổ Terminal mới, gõ `claude`, đăng nhập bằng gói Claude trả phí (Pro trở lên), gõ `/exit`, rồi báo lại.

## Bước 5. Tải trợ lý

Để đúng trong thư mục nhà. Đặt ở Desktop, Documents, Downloads hay ổ ngoài thì bản tin tự chạy bị macOS chặn.

```bash
cd ~ && if [ -d tro-ly-nonelab/.git ]; then git -C tro-ly-nonelab pull --ff-only; else git clone https://github.com/poke08888/tro-ly-nonelab.git; fi
```

## Bước 6. Mở gói riêng

Có nhiều file `.goi` thì hỏi người dùng file nào là của họ. Báo trước: "Một hộp thoại sắp hiện lên, anh/chị dán mật khẩu gói vào đó." Rồi chạy, thay `TEN-FILE.goi` bằng tên thật:

```bash
set -o pipefail
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"; cd ~/tro-ly-nonelab
osascript -e 'text returned of (display dialog "Dán mật khẩu gói (5 nhóm chữ, kể cả dấu gạch)" default answer "" with hidden answer with title "Trợ lý Nonelab")' \
  | node cai-dat.mjs "$HOME/Downloads/TEN-FILE.goi"
```

Hộp thoại chờ người dùng gõ, nên đặt thời gian chờ của lệnh từ 5 phút trở lên.

Đạt khi có đủ hai dòng: "Đã mở gói của …" và "Hệ thống số liệu: nối được, … công cụ".

## Bước 7. Kiểm lại

```bash
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"; tro-ly kiem-tra && tro-ly canh
```

Đạt khi dòng "Hệ thống số" ghi "nối được", dòng "Claude Code" có đường dẫn, và `canh` chạy không báo lỗi. `canh` có thể liệt kê thương hiệu đang lệch số, đó là kết quả bình thường.

## Bước 8. Bản tin mỗi sáng

Hỏi người dùng có muốn bản tin tự chạy mỗi sáng không, và mấy giờ. Đồng ý thì chạy, thay giờ theo ý họ:

```bash
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"; tro-ly hen-gio bat 7:30
```

Nói rõ: bản tin dùng lượt trong gói Claude của họ; tắt bằng `tro-ly hen-gio tat`.

## Bước 9. Bàn giao

Không tự mở `tro-ly` trong phiên này. Gửi người dùng đúng những ý sau:

1. Đã cài xong. Mở cửa sổ Terminal mới, gõ `tro-ly`, chọn tin thư mục khi được hỏi.
2. Câu thử đầu tiên: "Hôm qua từng thương hiệu bán bao nhiêu, so với cùng thứ tuần trước?"
3. Nó trả lời sai thì nói thẳng "sai rồi, tính theo…", nó sẽ xin lưu để lần sau làm đúng.
4. Xoá file `.goi` trong Downloads và tin nhắn chứa mật khẩu.
5. Chạy `fdesetup status`. Nếu FileVault đang tắt, khuyên họ bật trong Cài đặt hệ thống, vì trên máy có số liệu công ty.

Bước nào bị bỏ qua hoặc chưa đạt thì nói rõ, đừng báo là đã xong.

## Lỗi thường gặp

| Thấy | Làm |
|---|---|
| "Mật khẩu không đúng" | Chạy lại bước 6, nhờ người dùng chép đủ 5 nhóm chữ kể cả dấu gạch |
| Hộp thoại bị bấm Cancel | Hỏi người dùng đã sẵn mật khẩu chưa, rồi chạy lại bước 6 |
| `git clone` hỏi Username hoặc báo không tìm thấy repo | Link tải đang đóng. Nhờ người dùng nhắn Kevin mở lại |
| "Cần cài Claude Code" | Làm lại bước 4 |
| "chưa nối được" | Kiểm mạng, chạy lại `tro-ly kiem-tra`. Vẫn vậy thì nhắn Kevin |
| "Khoá của bạn không còn hiệu lực" | Nhắn Kevin xin gói mới |
| "macOS chặn không cho tự chạy" | Kiểm repo nằm đúng ở `~/tro-ly-nonelab`, rồi chạy lại bước 8 |
