# Cho người quản trị

Không có máy chủ nào phải trông. Bạn làm gói trên máy mình rồi gửi.

## Thêm một người

Thư mục tri thức có bốn thư mục con: `luat` (cách tính số), `mau_sql`, `tai_lieu`, `lich_su`. Nhận `.md .txt .json .jsonl .sql`. Để ngoài repo.

```bash
node quan-tri/dong-goi.mjs nguoi "Tên Người" --quanly <id user quanly> \
  --url https://<địa chỉ quanly>/api/mcp --tri-thuc <thư mục tri thức> --ra <nơi để gói>
```

Lệnh in ra ba thứ:

1. **File gói.** Đưa lên thư mục chia sẻ chỉ người đó mở được; đó là link riêng.
2. **Mật khẩu riêng.** Gửi qua kênh khác với link. Không xem lại được.
3. **Một dòng băm khoá.** Thêm vào `QUANLY_MCP_KEYS` của quanly (ngăn cách bằng dấu phẩy) rồi khởi động lại quanly. Quyền xem theo đúng user quanly đó; `run_sql` chỉ mở cho vai trò CEO.

Chưa thêm dòng băm thì gói vẫn cài được, nhưng chưa lấy được số.

## Cập nhật tri thức cho mọi người

```bash
node quan-tri/dong-goi.mjs tri-thuc --tri-thuc <thư mục tri thức> --ra goi
```

Ra `goi/tri-thuc.goi`, chỉ máy đã cài mới mở được. Hai cách phát:

- Đưa vào repo: mọi người gõ `tro-ly cap-nhat` là có. File đã mã hoá, nhưng vẫn là dữ liệu công ty nằm trên GitHub, và nằm lại trong lịch sử git.
- Gửi tay: người nhận gõ `tro-ly cap-nhat <file>`.

Điều mỗi người đã dặn riêng không bị đụng tới. Nên cập nhật ít nhất mỗi tháng; quá 45 ngày trợ lý sẽ nhắc.

## Nhận đề xuất luật chung

Mọi người gõ `tro-ly de-xuat` rồi gửi bạn đoạn chữ. Đồng ý thì sửa file trong `luat`, sửa thẳng chỗ cũ chứ đừng để luật cũ và mới nằm cạnh nhau, rồi làm gói tri thức mới.

## Cho một người nghỉ

Xoá dòng băm của họ khỏi `QUANLY_MCP_KEYS`, khởi động lại quanly: họ hết lấy được số ngay. Tri thức đã nằm trên máy họ thì không thu hồi từ xa được.

Muốn họ không mở được các gói tri thức sau này: đổi `khoaTriThuc` trong sổ quản trị, rồi làm gói cá nhân mới cho những người còn lại.

## Trước khi phát hành bản sửa

```bash
npm test                      # không cần mạng
node de-thi/cham.mjs          # 7 đề trên số giả, dùng Claude thật, tốn lượt
```

Sửa quy trình, luật hoặc công cụ thì chạy bộ đề trước và sau khi sửa. Thấy một kiểu trả lời sai mới thì thêm đề vào `de-thi/cham.mjs`.

Nhật ký gọi số của từng người nằm ở quanly (nhật ký thao tác, ứng dụng `mcp`).
