# Bể Ý Tưởng — hướng dẫn

Kho ý tưởng biết bơi. Nghĩ ra điều gì thì gõ hoặc nói vào ô ở đáy màn hình; ý tưởng được lưu ngay thành một
quả trứng trong bể. Claude đặt tên, tóm tắt, xếp lĩnh vực, nối nó với những ý tưởng liên quan và vạch sẵn
một lộ trình ngắn. Làm xong bước nào đánh dấu bước đó, con cá lớn dần; xong hết thì cho nó hoá rồng.

Trạng thái hiện giờ: app **chạy được trên máy tính này** (mục 2). Chưa đưa lên mạng nên **chưa cài được lên
điện thoại** (mục 4), và phần gọi Claude **chưa được thử với khoá thật** (mục 6).

---

## 1. Đọc bể cá

| Nhìn thấy | Nghĩa là |
|---|---|
| Quả trứng nằm trên cát | Ý tưởng mới ghi, chưa có lộ trình |
| Trứng lơ lửng, có vòng sáng quay | Claude đang "ấp": đặt tên, tìm liên kết, vạch lộ trình |
| Trứng có dấu chấm than | Ấp chưa được (chưa có khoá, mất mạng…): chạm vào để xem lý do |
| Cá bột → cá con → cá lớn | Đã có lộ trình → đã làm bước đầu → đã qua nửa đường |
| Cá toả sáng vàng | Mọi bước đã xong, sẵn sàng hoá rồng |
| Rồng lượn sát mặt nước | Ý tưởng đã thành hình (bấm "Vượt Vũ Môn" trong trang ý tưởng) |
| Cá lờ đờ, rồi nằm ngủ gần đáy | 7 ngày, rồi 14 ngày chưa đụng tới ý tưởng đó |
| Mấy con hay bơi gần nhau | Các ý tưởng có liên quan (cùng đàn) |
| Màu và dáng cá | Lĩnh vực: mỗi lĩnh vực một loài (xem bảng trong Cài đặt) |

- **Chạm vào một con cá** để mở trang của ý tưởng: sửa tên, tóm tắt, đánh dấu từng bước, thêm bớt bước, nối với
  ý tưởng khác, ghi thêm suy nghĩ. Con cá và cả đàn của nó bơi lên chỗ còn nhìn thấy, có dây nối giữa chúng.
- **Thẻ Kho**: mọi ý tưởng xếp theo lĩnh vực, tìm được (không cần gõ dấu), lọc theo giai đoạn.
- **Thẻ Lộ trình**: cả đàn đang ở giai đoạn nào, bước tiếp theo của từng ý tưởng (đánh dấu xong ngay tại đó),
  những ý tưởng đang ngủ, và nút **Soi cả bể** để nhờ Claude nhìn toàn bộ kho: nên dồn sức vào đâu, ghép được
  hai ý tưởng nào thành một ý tưởng mới.
- **Vạch lại** (trong trang ý tưởng): sau khi ghi thêm suy nghĩ mới, nhờ Claude vạch lại phần đường còn lại.
  Các bước đã xong được giữ nguyên; có nút Hoàn tác.
- **Thả về biển**: cất một ý tưởng đi mà không xoá. Đón về trong Cài đặt → Biển.
- **Nút micro** (nếu trình duyệt có): bấm rồi nói, ngừng một nhịp thì máy tự dừng và điền chữ vào ô. Trên Chrome,
  việc nhận giọng nói do dịch vụ của Google làm. Không thấy nút thì dùng micro trên bàn phím điện thoại.
- Trên Android, sau khi cài app: bôi đen chữ ở app khác → **Chia sẻ** → Bể Ý Tưởng, chữ sẽ được điền sẵn vào ô.

Chưa có khoá Claude thì app vẫn dùng được: ý tưởng vẫn được lưu, tự viết lộ trình bằng tay, cá vẫn lớn.

## 2. Mở thử trên máy tính

Mở cửa sổ lệnh trong thư mục của app rồi chạy:

```
node tools/serve.mjs
```

rồi mở http://localhost:8797. Bể đang trống thì bấm **Xem bể mẫu** để thả một đàn cá mẫu ở đủ các giai đoạn
(dọn đi bằng nút **Dọn cá mẫu**; cá mẫu không vào file sao lưu và không gửi cho Claude).

## 3. Nối với Claude

App gọi thẳng Claude từ máy bằng một **khoá API** tạo ở Claude Console (platform.claude.com) — cùng cách với
app Nhật Ký Calo, và **dùng chung được khoá đó**. Cách lấy khoá bằng tín dụng API kèm gói Max/Ultra đã ghi kỹ
trong `nhat-ky-calo/HUONG-DAN.md`, mục 2. Tóm tắt:

1. claude.ai → **Settings → Billing** → mục **API credits** → **Link organization**.
2. Đăng nhập platform.claude.com bằng đúng email đó, tạo một API key (chuỗi `sk-ant-…`, chỉ hiện một lần).
3. Trong app: **bánh răng → Nối với Claude**, dán khoá, bấm **Lưu và kiểm tra** (bước kiểm tra không tốn tiền).

Khoá chỉ nằm trên máy đang dùng, chỉ được gửi thẳng tới api.anthropic.com, và không nằm trong file sao lưu.
Mỗi máy (điện thoại, máy tính) phải dán khoá một lần.

Chi phí (ước tính từ bảng giá tháng 11/2026; **chưa đo bằng khoá thật**):

| Mức trong app | Mô hình | Mỗi ý tưởng | 100 ý tưởng |
|---|---|---|---|
| Sâu sắc nhất (mặc định) | Claude Opus 5.5 | khoảng 700–2.000 đ | khoảng 70.000–200.000 đ |
| Cân bằng | Claude Sonnet 5.5 | khoảng 350–1.000 đ | khoảng 35.000–100.000 đ |
| Tiết kiệm | Claude Haiku 5.5 | dưới 50 đ | dưới 5.000 đ |

Kho càng nhiều ý tưởng thì mỗi lần gửi càng dài (Claude cần đọc danh sách để tìm liên kết), nên giá nghiêng dần
về đầu trên của khoảng. "Vạch lại" tốn cỡ một nửa; "Soi cả bể" tốn cỡ một đến hai ý tưởng.

**App chỉ tự gọi Claude khi:** vừa thả một ý tưởng mới; một lần ấp đang dở thì app bị đóng; hoặc thử lại sau lỗi
nhất thời (mạng chập chờn, máy chủ bận) — tối đa ba lần cho mỗi ý tưởng. Trứng ghi lúc chưa có khoá và trứng nhập
từ file sao lưu thì nằm chờ, bấm **Ấp … quả trứng đang chờ** mới gọi. "Vạch lại" và "Soi cả bể" chỉ chạy khi bấm.

**Claude không đè lên phần tự sửa.** Tên, tóm tắt, lĩnh vực đã sửa tay và các bước tự viết được giữ nguyên khi
trứng được ấp sau đó. Muốn Claude đặt tên lại thì xoá trắng ô tên rồi ấp lại.

## 4. Đưa lên mạng và cài lên điện thoại — CHƯA LÀM

Điện thoại cần một địa chỉ **https** mới cài được app lên màn hình chính và chạy khi mất mạng. Hai lối đã dùng
cho các app trước, lối nào cũng hợp vì app chỉ gồm file tĩnh:

- **GitHub Pages** (như Nhật Ký Calo): tạo kho `be-y-tuong`, đẩy thư mục này lên nhánh `main`, bật Pages từ thư
  mục gốc. Lưu ý: mọi trang GitHub Pages cùng tài khoản dùng chung địa chỉ gốc, nên về lý thuyết các app của
  chính mình ở đó đọc được dữ liệu của nhau (kể cả khoá Claude lưu trên máy). Mã nguồn sẽ công khai; trong kho
  không có khoá hay ý tưởng nào.
- **Cloudflare** (như Bàn Làm Việc): địa chỉ riêng cho app nên dữ liệu tách hẳn khỏi các app khác; mã không
  công khai. Cần thêm một file cấu hình nhỏ.

Sau khi có địa chỉ: mở bằng Chrome (Android) → menu → **Thêm vào màn hình chính**; hoặc Safari (iPhone) →
nút Chia sẻ → **Thêm vào MH chính**.

## 5. Sao lưu

**Ý tưởng chỉ nằm trên máy đang dùng** (trong bộ nhớ của trình duyệt). Điện thoại và máy tính là hai bể riêng,
chưa có đồng bộ. Trình duyệt có thể dọn dữ liệu khi máy đầy hoặc khi xoá lịch sử, nên:

- **Cài đặt → Sao lưu → Tải file sao lưu**: ra một file `be-y-tuong-<ngày>.json`. Cất nó ở nơi an toàn.
- **Nhập từ file**: thả thêm các ý tưởng trong file vào bể; cái nào đã có sẵn thì giữ nguyên, không đè.
  Dùng cách này để chuyển ý tưởng từ máy này sang máy khác.
- Khi bể đã có từ 5 ý tưởng mà hơn 30 ngày chưa sao lưu, nút bánh răng hiện một chấm cam nhắc.

## 6. Những gì đã kiểm và chưa kiểm

Đã kiểm trên máy này (Chrome, màn hình điện thoại giả lập 375×812 và màn hình rộng 1280×800): thả ý tưởng,
ấp bằng một Claude giả, trứng nở, tự nối với ý tưởng liên quan, đánh dấu và bỏ đánh dấu bước, hoá rồng, vạch lại
và hoàn tác, soi cả bể, sao lưu rồi nhập lại, ba màn hình, Cài đặt; chế độ lưu sẵn để chạy khi mất mạng, trên
máy chủ thử kiểu GitHub Pages lẫn kiểu Cloudflare; bộ kiểm thử tự động (`npm test`, 35 bài). Mã đã qua một lượt
rà soát độc lập, 15 lỗi tìm ra đều đã sửa.

**Chưa kiểm được:**

- Gọi Claude thật (máy này không có khoá): chất lượng tên, liên kết và lộ trình Claude đưa ra; thời gian chờ;
  chi phí thật.
- Điện thoại thật (iPhone lẫn Android): cài lên màn hình chính, chạy khi mất mạng, bàn phím che ô nhập, nút
  micro, chia sẻ từ app khác.
- Bể rất đông (trên khoảng 100 con cá): máy yếu có thể giật.

## 7. Cập nhật app về sau

Sửa file → tăng `VERSION` trong `sw.js` **và** `APP_VERSION` trong `js/views/settings.js` (quên tăng thì máy đã
cài giữ file cũ) → chạy `npm test` → đưa lên mạng lại. Sửa riêng tài liệu thì không cần tăng phiên bản.

## 8. Dành cho người sửa mã

PWA nhiều file, ES module thuần, không có bước build, không phụ thuộc gói nào ngoài SDK của Anthropic đóng sẵn
trong `vendor/`.

| File | Việc |
|---|---|
| `js/model.js` | Logic thuần: giai đoạn lớn, ngủ, tìm kiếm, làm sạch dữ liệu, ghi kết quả của Claude (có kiểm thử) |
| `js/store.js` | Kho dữ liệu trong localStorage (`byt:v1`), khoá ở ô riêng (`byt:key`), phát sự kiện khi đổi |
| `js/ai.js` | Lời dặn, khuôn kết quả và cách gọi Claude (sắp xếp, vạch lại, soi cả bể) |
| `js/hatch.js` | Hàng đợi "ấp trứng": mỗi lúc một quả, tự thử lại khi lỗi nhất thời |
| `js/art.js` | Vẽ trứng, chín loài cá, rồng |
| `js/tank.js` | Bể cá: cá bơi, tụ đàn, ngủ, chạm để chọn |
| `js/views/*.js` | Trang ý tưởng, Kho, Lộ trình, Cài đặt |
| `js/app.js` | Khởi động và nối mọi thứ |
| `sw.js` | Lưu sẵn app để chạy khi mất mạng |

- Kiểm thử: `npm test` (logic + danh sách file lưu sẵn).
- Bảng hình vẽ để soi nét khi chỉnh cá: http://localhost:8797/tools/gallery.html (thêm `?still&zoom=2`).
- Vẽ lại biểu tượng sau khi sửa SVG trong `icons/`: `node tools/make-icons.mjs`.
- Khi chạy ở localhost, app không bật lưu sẵn (để sửa file là thấy ngay); thêm `?sw=1` nếu muốn thử chế độ đó.
