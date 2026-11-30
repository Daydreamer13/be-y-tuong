# vendor/ — bộ SDK chính thức của Anthropic, đóng thành một file

`anthropic-sdk.js` là thư viện `@anthropic-ai/sdk` bản **1.6.0**, đóng gói bằng esbuild 0.28.2 để chạy thẳng trong
trình duyệt (app không có bước build). App chỉ nạp file này khi cần nhờ Claude (`js/ai.js`).
Giấy phép của SDK và các thư viện con nằm ở `anthropic-sdk.LICENSES.txt`.

File này được chép nguyên từ app Nhật Ký Calo (`E:\Trung\Claude\nhat-ky-calo\vendor\`), đã qua bước sửa một biểu thức
chính quy mà iPhone Safari trước 16.4 không đọc được.

## Đóng gói lại (khi muốn lên bản SDK mới)

Làm theo hướng dẫn trong `nhat-ky-calo/vendor/README.md` (có kèm công cụ `tests/patch-sdk.mjs` ở app đó), rồi chép
file kết quả sang đây. Sau đó chạy `npm test` trong thư mục app này: bài kiểm tra vỏ app sẽ báo lỗi nếu trong gói còn
cú pháp iPhone đời cũ không đọc được. Cuối cùng tăng `VERSION` trong `sw.js` và `APP_VERSION` trong
`js/views/settings.js` để máy đã cài nhận bản mới.
