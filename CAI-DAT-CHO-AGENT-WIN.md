# Cài trợ lý số liệu Nonelab trên Windows (dành cho agent)

Bạn là agent (Claude Code hoặc Codex) đang chạy trên máy Windows của người dùng. Hãy cài trợ lý số liệu Nonelab theo đúng thứ tự dưới đây. Nói chuyện với người dùng bằng tiếng Việt, ngắn, không dùng từ kỹ thuật. Mỗi bước chỉ báo một câu: đang làm gì, hoặc cần họ bấm gì.

Đích đến: `tro-ly kiem-tra` báo "Hệ thống số: nối được", và người dùng tự mở `tro-ly` hỏi được câu đầu tiên.

Máy Mac thì dùng [CAI-DAT-CHO-AGENT.md](CAI-DAT-CHO-AGENT.md).

## Luật

- **Không hỏi, không nhận mật khẩu gói trong khung chat.** Mật khẩu chỉ được dán vào hộp thoại ở bước 5. Người dùng lỡ dán vào chat thì đừng nhắc lại, đừng đưa vào câu lệnh; cứ dùng hộp thoại và khuyên họ xin Kevin gói mới sau khi cài.
- Không mở, không in nội dung file `.goi` và thư mục `.tro-ly` trong thư mục nhà.
- Không chạy PowerShell bằng quyền quản trị. Windows hỏi quyền thì để người dùng tự bấm Yes.
- Không sửa file trong repo, không sửa cấu hình quyền của Claude, không tắt phần mềm diệt virus, không xoá gì của người dùng.
- Bước nào báo lỗi thì xem bảng cuối trang. Không có trong bảng, hoặc đã thử lại một lần vẫn lỗi, thì dừng và đưa nguyên văn lỗi để người dùng gửi Kevin.
- Việc đã có sẵn thì bỏ qua, không cài đè.

## Cách chạy lệnh

Mọi khối lệnh dưới đây là PowerShell chạy thẳng trên Windows, không phải WSL. Mỗi khối chạy trong một phiên mới, nên khối nào cần cũng có dòng nạp lại PATH ở đầu. Nếu chỉ có công cụ Bash, ghi khối lệnh vào một file `.ps1` tạm rồi chạy `powershell.exe -NoProfile -ExecutionPolicy Bypass -File <file>`.

## Bước 1. Kiểm máy

```powershell
[Environment]::OSVersion.Version.Build; [Environment]::Is64BitOperatingSystem
foreach ($c in 'winget','git','node','claude') { $x = Get-Command $c -ErrorAction SilentlyContinue; if ($x) { "$c : $($x.Source)" } else { "THIEU $c" } }
if (Test-Path "$HOME\.local\bin\claude.exe") { "claude co san trong .local\bin" }
if (Get-Command node -ErrorAction SilentlyContinue) { node --version }
Get-ChildItem "$HOME\Downloads\*.goi" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
```

- Số build dưới 17763, hoặc Windows 32 bit: dừng, cần nâng Windows trước.
- Chưa thấy file `.goi`: nhờ người dùng tải file gói Kevin gửi về Downloads, rồi làm tiếp các bước khác trong lúc chờ.

## Bước 2. Git và Node.js 22.13 trở lên

Chỉ cài cái còn thiếu. Node có sẵn nhưng cũ hơn 22.13 thì cài lại bằng đúng lệnh dưới. Báo trước: "Windows sẽ hỏi quyền cài, anh/chị bấm Yes."

```powershell
winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements
```

Không có `winget` thì mở trang tải chính thức cho người dùng tự cài, giữ mọi lựa chọn mặc định: https://git-scm.com/downloads/win và https://nodejs.org (bản LTS).

Kiểm lại:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
git --version; node --version
```

## Bước 3. Claude Code

Thiếu `claude` thì cài bản chính thức:

```powershell
irm https://claude.ai/install.ps1 | iex
```

Kiểm đăng nhập:

```powershell
$env:Path = "$HOME\.local\bin;" + [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
claude auth status *> $null; if ($LASTEXITCODE -eq 0) { "da dang nhap" } else { "CHUA dang nhap" }
```

Chưa đăng nhập: nhờ người dùng mở cửa sổ PowerShell mới, gõ `& "$HOME\.local\bin\claude.exe"`, đăng nhập bằng gói Claude trả phí (Pro trở lên), gõ `/exit`, rồi báo lại.

## Bước 4. Tải trợ lý

```powershell
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
Set-Location $HOME
if (Test-Path tro-ly-nonelab\.git) { git -C tro-ly-nonelab pull --ff-only } else { git clone https://github.com/poke08888/tro-ly-nonelab.git }
```

## Bước 5. Mở gói riêng

Có nhiều file `.goi` thì hỏi người dùng file nào là của họ. Báo trước: "Một hộp thoại sắp hiện lên, anh/chị dán mật khẩu gói vào đó rồi bấm OK." Rồi chạy, thay `TEN-FILE.goi` bằng tên thật:

```powershell
$env:Path = "$HOME\.local\bin;" + [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
Set-Location "$HOME\tro-ly-nonelab"
node cai-dat.mjs "$HOME\Downloads\TEN-FILE.goi" --hop-thoai
```

Hộp thoại chờ người dùng gõ, nên đặt thời gian chờ của lệnh từ 5 phút trở lên. Hộp thoại có thể nằm dưới cửa sổ khác: nhờ họ nhìn thanh tác vụ.

Đạt khi có đủ hai dòng: "Đã mở gói của …" và "Hệ thống số liệu: nối được, … công cụ". Bước này cũng tự thêm lệnh `tro-ly` vào PATH của tài khoản.

## Bước 6. Kiểm lại

```powershell
$env:Path = "$HOME\.local\bin;" + [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
tro-ly kiem-tra; tro-ly canh
```

Đạt khi dòng "Hệ thống số" ghi "nối được", dòng "Claude Code" có đường dẫn, và `canh` chạy không báo lỗi. `canh` có thể liệt kê thương hiệu đang lệch số, đó là kết quả bình thường.

## Bước 7. Bản tin mỗi sáng

Hỏi người dùng có muốn bản tin tự chạy mỗi sáng không, và mấy giờ. Đồng ý thì chạy, thay giờ theo ý họ:

```powershell
$env:Path = "$HOME\.local\bin;" + [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
tro-ly hen-gio bat 7:30
```

Lệnh này chạy thử một lần nên mất tới một phút. Nói rõ với người dùng: máy phải đang đăng nhập thì lịch mới chạy, lỡ giờ vì máy ngủ thì chạy bù khi mở lại; bản tin dùng lượt trong gói Claude của họ; tắt bằng `tro-ly hen-gio tat`.

## Bước 8. Bàn giao

Không tự mở `tro-ly` trong phiên này. Gửi người dùng đúng những ý sau:

1. Đã cài xong. Mở cửa sổ PowerShell **mới**, gõ `tro-ly`, chọn tin thư mục khi được hỏi.
2. Câu thử đầu tiên: "Hôm qua từng thương hiệu bán bao nhiêu, so với cùng thứ tuần trước?"
3. Nó trả lời sai thì nói thẳng "sai rồi, tính theo…", nó sẽ xin lưu để lần sau làm đúng.
4. Xoá file `.goi` trong Downloads và tin nhắn chứa mật khẩu.
5. Vào Cài đặt, tìm "mã hoá thiết bị" (Device encryption) hoặc BitLocker, bật nếu đang tắt, vì trên máy có số liệu công ty.

Bước nào bị bỏ qua hoặc chưa đạt thì nói rõ, đừng báo là đã xong.

## Lỗi thường gặp

| Thấy | Làm |
|---|---|
| "Mật khẩu không đúng" | Chạy lại bước 5, nhờ người dùng chép đủ 5 nhóm chữ kể cả dấu gạch |
| "Chưa nhận được mật khẩu" | Hộp thoại bị đóng. Chạy lại bước 5. Hộp thoại không mở được thì nhờ người dùng tự mở PowerShell, vào `tro-ly-nonelab`, chạy lệnh ở bước 5 bỏ `--hop-thoai` |
| `git clone` hỏi đăng nhập hoặc báo không tìm thấy repo | Link tải đang đóng. Nhờ người dùng nhắn Kevin mở lại |
| "Cần cài Claude Code" | Làm lại bước 3 |
| `tro-ly` không được nhận ra | Đang ở cửa sổ cũ. Mở cửa sổ PowerShell mới |
| "chưa nối được" | Kiểm mạng, chạy lại `tro-ly kiem-tra`. Vẫn vậy thì nhắn Kevin |
| "Khoá của bạn không còn hiệu lực" | Nhắn Kevin xin gói mới |
| "Windows không cho tự chạy" | Phần mềm diệt virus có thể đang chặn. Đừng tắt nó; báo Kevin, phần hỏi đáp vẫn dùng được |
