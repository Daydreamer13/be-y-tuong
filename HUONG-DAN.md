# Bể Ý Tưởng — hướng dẫn

Kho ý tưởng vẽ thành **bản đồ tuyến tàu**. Nghĩ ra điều gì thì gõ hoặc nói vào ô ở đáy màn hình; ý tưởng được lưu
ngay và mở thành một tuyến mới trên bản đồ. Claude đặt tên, tóm tắt, xếp lĩnh vực, nối nó với những ý tưởng liên
quan và vạch sẵn vài ga. Làm xong bước nào thì đánh dấu, tàu chạy tới ga đó; tới ga cuối thì cắt băng thông tuyến.

**Địa chỉ của app: https://daydreamer13.github.io/be-y-tuong/** — mở trên điện thoại rồi cài lên màn hình chính
(mục 4). Phần gọi Claude **chưa được thử với khoá thật**, và app **chưa được thử trên điện thoại thật** (mục 6).

Từ bản 3.0 (tháng 12/2026) màn hình chính là bản đồ, thay cho bể cá của bản 1 và 2. Dữ liệu cũ dùng tiếp được,
không phải làm gì.

---

## 1. Đọc bản đồ

| Nhìn thấy | Nghĩa là |
|---|---|
| Một đường màu có số ở đầu | Một ý tưởng. Số là thứ tự ghi vào kho |
| Chấm tròn dọc đường | Các ga = các bước của ý tưởng. Chấm viền đậm: đã qua; chấm viền nhạt: chưa tới |
| Vòng tròn đôi | Ga tới: bước tiếp theo cần làm |
| Viên thuốc sẫm màu có ba chấm | Con tàu: ý tưởng đang ở đây. Phần đường đậm màu là đoạn đã đi |
| Đường chấm chấm, chưa có ga | Ý tưởng mới ghi, chưa vạch tuyến |
| Đường chấm chấm đang chạy | Claude đang vạch tuyến: đặt tên, tìm mối nối, chia ga |
| Đường vàng, có dấu ✦ | Đã thông tuyến: mọi bước đã xong và đã cắt băng |
| Đường xám, tàu có chữ z | Tàu nằm ga: 14 ngày chưa đụng tới ý tưởng đó |
| Tuyến tách ra từ một vòng mực trên tuyến khác | Ý tưởng này liên quan tới ý tưởng kia (tuyến nhánh) |
| Hai tuyến cắt nhau ở một vòng mực | Hai ý tưởng liên quan |
| Hàng chấm nhỏ nối hai ga | Lối đi bộ: hai ý tưởng liên quan nhưng nằm ở hai cụm khác nhau |
| Biển số nhỏ dưới một tuyến | Tuyến này nối với tuyến mang số đó, nhưng hai tuyến nằm xa nhau nên không vẽ ray |
| Chữ lớn mờ (HỌC TẬP, CÔNG VIỆC…) | Lĩnh vực của cụm tuyến ở đó |
| Dải xanh nhạt uốn lượn | Con sông, chỉ để trang trí |

App tự xếp bản đồ từ kho ý tưởng: các ý tưởng nối với nhau nằm thành một cụm, cụm cũ giữ nguyên hình khi thêm ý
tưởng mới không liên quan. Bản đồ cuộn dọc; chưa có phóng to, thu nhỏ.

- **Thẻ "Từ lần trước"** ở đầu bản đồ: tuyến nào vừa thông, tàu nào vừa nhích, tuyến nào mới mở, tàu nào đang nằm
  ga, tính từ lượt mở app trước (hai lượt cách nhau từ 3 giờ). Bấm một con số để tới tuyến đó; **↻ Xem lại** cho
  các tàu chạy lại quãng vừa đi.
- **Chạm vào một tuyến** (đường ray, tên, hay con tàu) để mở trang của ý tưởng: các tuyến khác mờ đi, tuyến đó
  và các tuyến nối với nó sáng lên. Trong trang có sơ đồ tuyến duỗi thẳng, nút **Tàu tới ga này ✓** cho bước kế
  tiếp, danh sách ga (thêm, sửa, xoá, đánh dấu), mục nối với tuyến khác, và chỗ ghi thêm suy nghĩ.
- **Chạm vào một vòng mực, lối đi bộ hay biển số** để xem hai ý tưởng đó nối với nhau vì đâu, hoặc gỡ mối nối.
- **Cắt băng thông tuyến ✦**: hiện ra khi tàu đã tới ga cuối. Bấm thì tuyến chuyển vàng.
- **Thẻ Kho**: mọi ý tưởng xếp theo lĩnh vực, tìm được (không cần gõ dấu), lọc theo tình trạng.
- **Thẻ Ga tới**: bước tiếp theo của từng tuyến (đánh dấu xong ngay tại đó), tuyến chờ cắt băng, tàu đang nằm
  ga, ý tưởng chưa vạch tuyến, và nút **Soi cả bản đồ** để nhờ Claude nhìn toàn bộ kho: nên dồn sức vào đâu, ghép
  được hai ý tưởng nào thành một ý tưởng mới.
- **Vạch lại** (trong trang ý tưởng): sau khi ghi thêm suy nghĩ mới, nhờ Claude vạch lại phần đường còn lại.
  Các ga đã qua được giữ nguyên; có nút Hoàn tác.
- **Tạm đóng tuyến**: cất một ý tưởng đi mà không xoá. Mở lại trong Cài đặt → Tuyến tạm đóng.
- **Nút micro** (nếu trình duyệt có): bấm rồi nói, ngừng một nhịp thì máy tự dừng và điền chữ vào ô. Trên Chrome,
  việc nhận giọng nói do dịch vụ của Google làm. Không thấy nút thì dùng micro trên bàn phím điện thoại.
- Trên Android, sau khi cài app: bôi đen chữ ở app khác → **Chia sẻ** → Bể Ý Tưởng, chữ sẽ được điền sẵn vào ô.
- **Cài đặt → Bản đồ đứng yên**: tàu không chạy lướt, bản đồ không tự cuộn mượt.

Chưa có khoá Claude thì app vẫn dùng được: ý tưởng vẫn được lưu, tự viết các ga bằng tay, tàu vẫn chạy.

## 2. Mở thử trên máy tính

Mở cửa sổ lệnh trong thư mục của app rồi chạy:

```
node tools/serve.mjs
```

rồi mở http://localhost:8797. Bản đồ đang trống thì bấm **Xem bản đồ mẫu** để có chín tuyến mẫu ở đủ các tình
trạng (dọn đi bằng nút **Dọn tuyến mẫu**; tuyến mẫu không vào file sao lưu và không gửi cho Claude).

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

Kho càng nhiều ý tưởng thì mỗi lần gửi càng dài (Claude cần đọc danh sách để tìm mối nối), nên giá nghiêng dần
về đầu trên của khoảng. "Vạch lại" tốn cỡ một nửa; "Soi cả bản đồ" tốn cỡ một đến hai ý tưởng.

**App chỉ tự gọi Claude khi:** vừa ghi một ý tưởng mới; một lần vạch tuyến đang dở thì app bị đóng; hoặc thử lại
sau lỗi nhất thời (mạng chập chờn, máy chủ bận) — tối đa ba lần cho mỗi ý tưởng. Ý tưởng ghi lúc chưa có khoá và
ý tưởng nhập từ file sao lưu thì nằm chờ, bấm **Vạch tuyến cho … ý tưởng đang chờ** mới gọi. "Vạch lại" và "Soi
cả bản đồ" chỉ chạy khi bấm.

**Claude không đè lên phần tự sửa.** Tên, tóm tắt, lĩnh vực đã sửa tay và các ga tự viết được giữ nguyên khi
ý tưởng được vạch tuyến sau đó. Muốn Claude đặt tên thì xoá trắng ô tên trước khi nhờ Claude vạch tuyến.

## 4. Cài lên điện thoại

App đã ở trên mạng (GitHub Pages, từ ngày 30/11/2026): **https://daydreamer13.github.io/be-y-tuong/**

- **Android**: mở địa chỉ trên bằng Chrome → menu ⋮ → **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**).
- **iPhone**: mở bằng Safari → nút Chia sẻ → **Thêm vào MH chính**.

Mở app một lần lúc có mạng là đủ để nó tự lưu sẵn; từ đó mất mạng vẫn mở được, vẫn ghi ý tưởng và đánh dấu ga
được (chỉ việc nhờ Claude là cần mạng). Sau đó vào **bánh răng → Nối với Claude** để dán khoá (mục 3).

Máy đã cài bản cũ sẽ tự lấy bản mới ở lần mở kế tiếp có mạng. Biểu tượng ngoài màn hình chính (trước là con cá)
có thể vẫn là hình cũ cho tới khi gỡ app rồi cài lại.

Cần biết về nơi đặt app:

- Mã nguồn công khai ở kho `Daydreamer13/be-y-tuong`. Trong kho không có khoá hay ý tưởng nào: ý tưởng và khoá
  chỉ nằm trên máy đang dùng.
- Mọi trang GitHub Pages cùng tài khoản dùng chung địa chỉ gốc `daydreamer13.github.io`, nên các app của chính
  mình ở đó (Bảng Điều Khiển, Nhật Ký Calo, app này) về lý thuyết đọc được dữ liệu của nhau, kể cả khoá Claude
  lưu trên máy. Đừng đặt lên tài khoản này một trang không phải do mình viết.
- Bảng Điều Khiển Cá Nhân, mỗi khi được cập nhật, xoá mọi bản lưu sẵn trên cùng địa chỉ gốc, kể cả của app này
  (dữ liệu ý tưởng thì không mất). App tự lưu sẵn lại ở lần mở kế tiếp có mạng; nếu đúng lúc đó đang mất mạng
  thì app chưa mở được cho tới khi có mạng.

## 5. Sao lưu

**Ý tưởng chỉ nằm trên máy đang dùng** (trong bộ nhớ của trình duyệt). Điện thoại và máy tính là hai kho riêng,
chưa có đồng bộ. Trình duyệt có thể dọn dữ liệu khi máy đầy hoặc khi xoá lịch sử, nên:

- **Cài đặt → Sao lưu → Tải file sao lưu**: ra một file `be-y-tuong-<ngày>.json`. Cất nó ở nơi an toàn.
- **Nhập từ file**: thêm các ý tưởng trong file vào kho; cái nào đã có sẵn thì giữ nguyên, không đè.
  Dùng cách này để chuyển ý tưởng từ máy này sang máy khác.
- Khi kho đã có từ 5 ý tưởng mà hơn 30 ngày chưa sao lưu, nút bánh răng hiện một chấm cam nhắc.

## 6. Những gì đã kiểm và chưa kiểm

**Bản 3.0 (bản đồ tuyến tàu, 08/12/2026)** đã kiểm trên máy này, trong trình duyệt nhân Chrome, ở cỡ điện thoại
375×812 và màn hình rộng 1280×800:

- bản đồ trống, bản đồ mẫu chín tuyến, một kho thử 36 ý tưởng (không có ray, tên hay ga nào đè nhau);
- mở một tuyến, cho tàu tới ga, cắt băng thông tuyến, mở và đọc một mối nối, mở tuyến bằng bàn phím;
- ghi ý tưởng mới bằng ô ở đáy; vạch tuyến bằng một Claude giả (tuyến đang vạch, tuyến có ga, tự nối ray với ý
  tưởng liên quan);
- thẻ Kho, thẻ Ga tới, Cài đặt, thẻ "Từ lần trước";
- chế độ lưu sẵn: cài được, trang mở lại lấy toàn bộ file từ bản lưu sẵn;
- bộ kiểm thử tự động (`npm test`, 39 bài), trong đó bộ xếp bản đồ được thử trên các kho ngẫu nhiên từ 1 tới 45 ý
  tưởng.

Các phần không đổi từ bản trước (lưu ý tưởng, gọi Claude, sao lưu và nhập lại, vạch lại và hoàn tác) đã được kiểm
ở bản 1 và 2, và vẫn nằm trong bộ kiểm thử tự động.

Bản 3.0 trên địa chỉ thật (08/12/2026, Chrome không giao diện, hồ sơ trống, cỡ màn hình điện thoại): trang lên
đúng bản 3.0.0, không có lỗi nào trong bảng điều khiển; lưu sẵn đủ 30 file của app; bản đồ mẫu chín tuyến vẽ đúng,
mở được một tuyến; tắt mạng (cả trang lẫn phần lưu sẵn) rồi mở lại vẫn vào được app và các tuyến còn nguyên; hàng
rào vẫn chặn mọi tên miền khác trừ api.anthropic.com.

**Chưa kiểm được:**

- **Điện thoại thật** (iPhone lẫn Android): cài lên màn hình chính, chạy khi mất mạng, bàn phím che ô nhập, nút
  micro, chia sẻ từ app khác, độ mượt khi cuộn một bản đồ dài.
- Máy đã cài bản 2.0 tự chuyển sang bản 3.0 (mới thử trên hồ sơ trống, chưa thử trên máy đang có bản cũ).
- Gọi Claude thật (máy này không có khoá): chất lượng tên, mối nối và các ga Claude đưa ra; thời gian chờ; chi
  phí thật.
- Kho trên 45 ý tưởng: bộ xếp chưa được thử ở cỡ đó.

**Giới hạn đã biết của bản đồ:**

- Kho càng nhiều mối nối thì càng nhiều mối phải hiện bằng biển số thay vì ray (kho thử dày đặc: khoảng một phần
  ba số mối nối).
- Bản đồ chỉ cuộn dọc, chưa phóng to thu nhỏ được; kho vài chục ý tưởng thì khá dài.
- Một ý tưởng có nhiều nhánh có thể thành một tuyến dọc rất dài.

## 7. Cập nhật app về sau

Sửa file → tăng `VERSION` trong `sw.js` **và** `APP_VERSION` trong `js/views/settings.js` (quên tăng thì máy đã
cài giữ file cũ) → chạy `npm test` → trong thư mục app: `git add -A`, `git commit`, `git push`. Khoảng một phút
sau GitHub Pages có bản mới; máy đã cài tự lấy về ở lần mở kế tiếp có mạng (số phiên bản hiện ở cuối trang Cài
đặt). Sửa riêng tài liệu thì không cần tăng phiên bản.

## 8. Dành cho người sửa mã

PWA nhiều file, ES module thuần, không có bước build, không phụ thuộc gói nào ngoài SDK của Anthropic đóng sẵn
trong `vendor/`.

| File | Việc |
|---|---|
| `js/model.js` | Logic thuần: tình trạng của ý tưởng, nằm ga, tìm kiếm, làm sạch dữ liệu, ghi kết quả của Claude (có kiểm thử) |
| `js/store.js` | Kho dữ liệu trong localStorage (`byt:v1`), khoá ở ô riêng (`byt:key`), phát sự kiện khi đổi |
| `js/ai.js` | Lời dặn, khuôn kết quả và cách gọi Claude (sắp xếp, vạch lại, soi cả bản đồ) |
| `js/hatch.js` | Hàng đợi vạch tuyến: mỗi lúc một ý tưởng, tự thử lại khi lỗi nhất thời |
| `js/layout.js` | Bộ tự xếp bản đồ: từ danh sách ý tưởng và mối nối ra toạ độ ray, ga, chỗ đặt tên (thuần, có kiểm thử) |
| `js/map.js` | Màn hình bản đồ: vẽ SVG, tàu chạy, soi một tuyến, thẻ "Từ lần trước" |
| `css/app.css` | Giao diện nền giấy |
| `js/views/*.js` | Trang ý tưởng, tờ mối nối, Kho, Ga tới, Cài đặt |
| `js/app.js` | Khởi động và nối mọi thứ |
| `sw.js` | Lưu sẵn app để chạy khi mất mạng |

Trong mã, vài tên vẫn theo bản bể cá (`hatch` = vạch tuyến, `makeDragon` = cắt băng, `release` = tạm đóng tuyến,
giai đoạn `egg/fry/young/adult/dragon`): giữ nguyên để dữ liệu cũ đọc được.

- Kiểm thử: `npm test` (logic, bộ xếp bản đồ, danh sách file lưu sẵn).
- Thử bộ xếp trên thật nhiều kho ngẫu nhiên: `node tools/ban-do-kiem.mjs`. Xem kết quả bằng mắt:
  http://localhost:8797/tools/ban-do.html và `tools/ban-do-soi.html`.
- Ở localhost, thêm `?tu=3` vào địa chỉ để coi như lượt mở trước cách đây 3 ngày (thử thẻ "Từ lần trước").
- Vẽ lại biểu tượng sau khi sửa SVG trong `icons/`: `node tools/make-icons.mjs`.
- Khi chạy ở localhost, app không bật lưu sẵn (để sửa file là thấy ngay); thêm `?sw=1` nếu muốn thử chế độ đó.
- Mã bể cá của bản 1 và 2 được cất ở `tools/be-ca/`; app không dùng tới và không lưu sẵn.
