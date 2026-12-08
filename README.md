# Bể Ý Tưởng

Kho ý tưởng vẽ thành bản đồ tuyến tàu. Mỗi ý tưởng là một tuyến, mỗi bước là một ga, làm xong bước nào thì tàu
chạy tới ga đó; hai ý tưởng liên quan thì nối ray với nhau. Claude đặt tên, tìm mối nối và vạch sẵn các ga; làm
xong cả tuyến thì cắt băng thông tuyến.

**Mở app: https://daydreamer13.github.io/be-y-tuong/**

- PWA tĩnh, ES module thuần, không build. Dữ liệu nằm trên máy người dùng.
- Bản đồ do app tự xếp từ kho ý tưởng (`js/layout.js`) và vẽ bằng SVG (`js/map.js`), không dùng thư viện hay ảnh nào.
- Mở thử: `node tools/serve.mjs` rồi vào http://localhost:8797
- Kiểm thử: `npm test`
- Hướng dẫn đầy đủ: [HUONG-DAN.md](HUONG-DAN.md)

Làm bởi Dreamer.
