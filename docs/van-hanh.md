# Vận hành

## Dựng cổng

Cần một máy chủ có Docker và một tên miền trỏ về nginx.

```bash
cd cong
cp .env.mau .env && chmod 600 .env     # điền KHOA_CHU, GOC, NGUON_SO
docker compose up -d --build
curl -s http://127.0.0.1:8885/suc-khoe
```

nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8885;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 120s;
    client_max_body_size 1m;
}
```

Giữ phần log truy cập của tên miền này ở mức tối thiểu: đường dẫn có link riêng của từng người. Nếu có CDN đứng trước, cấu hình nginx lấy IP thật trước khi đặt `X-Real-IP`, nếu không mọi người sẽ chung một IP khi tính số lần sai mật khẩu.

## Thêm một người

```bash
docker exec tro-ly-cong node src/quan-tri.mjs them "Tên" --quanly <id user>
```

Lệnh in ra link, mật khẩu và một dòng băm. Thêm dòng băm vào `QUANLY_MCP_KEYS` của quanly rồi khởi động lại quanly. Quyền xem số của người đó đúng bằng quyền của user quanly, cổng không nới thêm.

`--cap lanh_dao` (mặc định) đọc được mọi tri thức. `--cap nhan_vien` chỉ đọc phần có phạm vi `cong_ty`.

## Khi có sự cố

| Việc | Lệnh (sau `docker exec tro-ly-cong node src/quan-tri.mjs`) |
|---|---|
| Mất máy, nghi lộ | `khoa "Tên"`: có hiệu lực ngay |
| Quên mật khẩu | `doi-mat-khau "Tên"` |
| Lộ link | `doi-link "Tên"` |
| Số lạ | `xem-vet v123`: xem đúng câu tra |
| Xem ai tra gì | `vet "Tên"` |

## Tri thức

Để ngoài repo, vì có số liệu và kế hoạch công ty.

```bash
# chạy trong cong/, thay /duong/dan bằng thư mục tri thức trên máy chủ
for l in luat mau_sql tai_lieu lich_su; do
  docker compose run --rm -v /duong/dan:/tt:ro cong node src/quan-tri.mjs nap /tt/$l --loai $l
done
```

Nạp lại cùng một file thì thay bản cũ. Khoá và mật khẩu nhận ra được sẽ bị che khi nạp, nhưng vẫn nên đọc lại trước.

- `luat` vào mọi cuộc trò chuyện, nên giữ ngắn và chỉ để điều đang đúng.
- `mau_sql` là câu đã cho ra số khớp màn. Không chắc thì đừng nạp: mẫu sai làm trợ lý sai theo.

## Vòng học hằng tuần

```bash
docker exec tro-ly-cong node src/quan-tri.mjs de-xuat
docker exec tro-ly-cong node src/quan-tri.mjs duyet 12 --tieu-de "Tên luật" --thay 3    # luật mới thay luật #3
docker exec tro-ly-cong node src/quan-tri.mjs tu-choi 13
```

Trước và sau khi sửa `quy-trinh.md` hoặc luật quan trọng, chạy `node de-thi/cham.mjs`. Bộ đề dùng số giả và tốn hạn mức Claude của người chạy. Điểm giảm thì không nhận bản sửa.

## Sao lưu

Sao lưu volume `du-lieu` và `KHOA_CHU` ở hai nơi khác nhau. Có một trong hai thì chưa đọc được khoá của người dùng.

## Thử trên máy, không cần máy chủ

```bash
cd cong && npm test
node mau/nguon-mau.mjs      # in link và mật khẩu thử, số giả
```
