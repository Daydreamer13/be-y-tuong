// ban-do-du-lieu.js — các bộ ý tưởng THỬ (đúng khuôn dữ liệu của app) để soi bộ tự xếp bản đồ với kho lớn nhỏ khác nhau.
// Logic thuần, chạy được trong Node.

const DAY = 86_400_000;
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const POOL = [
  ["sangtao", "Kênh video nấu ăn 60 giây", ["Viết danh sách 10 món dễ quay", "Quay thử một món bằng điện thoại", "Dựng bản 60 giây đầu tiên", "Chốt nhạc và kiểu chữ", "Đăng đều 4 tuần"]],
  ["kinhdoanh", "Combo gia vị kèm thẻ công thức", ["Chọn 3 món bán thử", "Tính giá vốn từng gói", "Làm 20 gói mẫu tặng người quen", "Mở trang đặt hàng", "Bán 30 gói cho người lạ"]],
  ["congnghe", "App nhắc uống nước theo cân nặng", ["Viết công thức tính lượng nước", "Vẽ ba màn hình chính", "Dựng bản chạy được", "Tự dùng hai tuần"]],
  ["suckhoe", "Chạy 5 km trước 6 giờ sáng", ["Chọn ba buổi cố định", "Chạy thử 2 km", "Tăng dần lên 5 km", "Giữ đủ một tháng"]],
  ["hoctap", "Tiếng Nhật 20 phút mỗi sáng", ["Thuộc bảng hiragana", "Thuộc bảng katakana", "Học 100 từ về đồ ăn", "Đọc hết một thực đơn thật"]],
  ["taichinh", "Quỹ du lịch tự trích lương", ["Mở tài khoản riêng", "Đặt lệnh chuyển tự động", "Thống nhất quy tắc dùng quỹ"]],
  ["giadinh", "Cả nhà đi Đà Lạt dịp hè", ["Hỏi cả nhà chọn tuần đi", "So giá ba homestay có bếp", "Đặt chỗ ở và vé xe", "Lên lịch trình từng ngày", "Đi và chụp ảnh cả nhà"]],
  ["congviec", "Quy trình bàn giao dự án", ["Liệt kê những thứ hay bị quên", "Viết danh sách kiểm một trang", "Dùng thử với một dự án"]],
  ["sangtao", "Podcast phỏng vấn người làm nghề lạ", ["Lập danh sách 10 nghề", "Mời 3 khách đầu tiên", "Thu thử một tập", "Dựng nhạc hiệu", "Đăng 3 tập đầu"]],
  ["kinhdoanh", "Quán cà phê sách cuối tuần", ["Khảo sát 5 quán quanh nhà", "Tính vốn tối thiểu", "Thuê thử mặt bằng một tháng", "Chọn 200 đầu sách", "Mở cửa thử hai cuối tuần", "Đủ khách quen để hoà vốn"]],
  ["congnghe", "Bảng chi tiêu tự nhập từ tin nhắn ngân hàng", ["Gom mẫu tin nhắn của 3 ngân hàng", "Viết bộ đọc số tiền", "Đổ vào bảng tính", "Thêm biểu đồ theo tuần"]],
  ["hoctap", "Đọc 24 cuốn sách một năm", ["Chọn 24 cuốn", "Đặt giờ đọc cố định", "Viết ba dòng sau mỗi cuốn", "Đọc xong cuốn thứ 12", "Đọc xong cuốn thứ 24"]],
  ["suckhoe", "Ngủ trước 11 giờ đêm", ["Cất điện thoại ngoài phòng ngủ", "Đặt chuông nhắc 10 rưỡi", "Giữ được 7 đêm liền", "Giữ được 30 đêm"]],
  ["giadinh", "Album ảnh giấy cho bố mẹ", ["Chọn 100 tấm ảnh", "Sắp theo từng năm", "Đặt in thử một cuốn", "Tặng dịp sinh nhật mẹ"]],
  ["taichinh", "Bảng cân đối tài sản cá nhân", ["Liệt kê mọi tài khoản", "Ghi các khoản nợ", "Cập nhật mỗi cuối tháng", "Xem lại sau 6 tháng"]],
  ["congviec", "Mẫu báo cáo tuần một trang", ["Hỏi sếp cần đọc gì nhất", "Phác mẫu một trang", "Dùng thử 4 tuần", "Chia sẻ cho cả nhóm"]],
  ["sangtao", "Truyện tranh ngắn về con mèo nhà", ["Phác 5 tình huống", "Vẽ thử nhân vật", "Hoàn thành tập đầu 8 trang", "Đăng lên trang cá nhân", "Gom đủ 10 tập"]],
  ["kinhdoanh", "Dịch vụ dọn tủ quần áo tại nhà", ["Dọn thử cho 3 người quen", "Chụp ảnh trước và sau", "Đặt bảng giá", "Có 5 khách trả tiền"]],
  ["congnghe", "Tiện ích tóm tắt cuộc họp", ["Thu thử 3 cuộc họp", "Chuyển giọng nói thành chữ", "Viết mẫu tóm tắt", "Cho cả nhóm dùng thử", "Sửa theo góp ý"]],
  ["hoctap", "Khoá vẽ màu nước cơ bản", ["Mua bộ màu và giấy", "Học 8 bài đầu", "Vẽ 10 bức nhỏ", "Vẽ một bức tặng bạn"]],
  ["suckhoe", "Tự nấu cơm trưa mang đi làm", ["Lên thực đơn 5 ngày", "Mua hộp đựng", "Nấu trước vào chủ nhật", "Giữ được trọn một tháng"]],
  ["giadinh", "Vườn rau ban công", ["Đo nắng ban công", "Mua 6 chậu và đất", "Gieo rau cải và húng", "Thu lứa đầu tiên"]],
  ["taichinh", "Học đầu tư chỉ số dài hạn", ["Đọc hai cuốn nhập môn", "Mở tài khoản", "Đặt lệnh mua định kỳ", "Xem lại sau một năm"]],
  ["congviec", "Thư viện mẫu thiết kế dùng chung", ["Gom mẫu của 10 dự án cũ", "Phân loại theo mục đích", "Đặt quy tắc đặt tên", "Cả nhóm dùng trong dự án mới"]],
  ["sangtao", "Bộ ảnh phố cũ lúc 5 giờ sáng", ["Chọn 6 con phố", "Chụp thử một buổi", "Chọn 30 tấm đẹp nhất", "In thành tập nhỏ"]],
  ["kinhdoanh", "Bán mẫu kế hoạch tuần dạng in", ["Thiết kế 3 mẫu", "In thử 50 bản", "Bán ở hội chợ cuối tuần", "Mở gian hàng trên mạng", "Bán được 200 bản"]],
  ["congnghe", "Trang web cá nhân kể chuyện nghề", ["Viết 3 bài đầu", "Chọn giao diện đơn giản", "Đưa lên mạng", "Mỗi tháng một bài"]],
  ["hoctap", "Chứng chỉ quản lý dự án", ["Chọn chứng chỉ phù hợp", "Đăng ký lớp ôn", "Làm 3 đề thi thử", "Đi thi"]],
  ["suckhoe", "Thiền 10 phút mỗi tối", ["Chọn một bài dẫn", "Ngồi đủ 7 tối", "Ngồi đủ 30 tối"]],
  ["giadinh", "Bữa tối không điện thoại", ["Bàn với cả nhà", "Đặt hộp cất máy", "Giữ được hai tuần"]],
  ["congviec", "Họp ngắn 15 phút đầu ngày", ["Thử với nhóm nhỏ một tuần", "Chốt ba câu hỏi cố định", "Áp dụng cho cả phòng"]],
  ["sangtao", "Viết thư tay cho mười người bạn cũ", ["Lập danh sách mười người", "Mua giấy và tem", "Viết ba lá đầu", "Gửi đủ mười lá"]],
];
const WHY_SAME = ["cùng một mảng, làm cái này thì cái kia dễ hơn", "dùng chung thời gian và công sức", "bước đầu của hai việc gần như trùng nhau", "cái này là bàn đạp cho cái kia"];
const WHY_DIFF = ["cái này nuôi cái kia", "cùng phục vụ một mục tiêu lớn hơn", "kết quả của bên này dùng được cho bên kia", "làm chung một buổi trong tuần được"];

/** n ý tưởng thử. `pLink`: xác suất một ý tưởng mới có nối với ý tưởng cũ. */
export function testIdeas(n, seed = 1, now = Date.now(), pLink = 0.55) {
  const R = rng(seed * 7919 + n * 31), pool = [...POOL];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const ideas = [];
  let created = now - (n * 5 + 20) * DAY;
  for (let i = 0; i < n; i++) {
    const [cat, t0, texts] = pool[i % pool.length], title = i < pool.length ? t0 : `${t0} (đợt ${Math.floor(i / pool.length) + 1})`;
    created += (2 + R() * 6) * DAY;
    const draft = R() < 0.1, roll = R(), len = draft ? 0 : texts.length;
    let done = 0, dragonAt = 0, touched = now - Math.floor(R() * 6) * DAY;
    if (len) {
      if (roll < 0.12) { done = len; dragonAt = now - Math.floor(3 + R() * 30) * DAY; touched = dragonAt; }
      else if (roll < 0.2) done = len;
      else if (roll < 0.36) done = 0;
      else done = 1 + Math.floor(R() * (len - 1));
      if (!dragonAt && done && done < len && R() < 0.18) touched = now - Math.floor(15 + R() * 25) * DAY;   // tàu nằm ga
    }
    touched = Math.max(touched, created);
    const steps = texts.slice(0, len).map((text, k) => ({ id: `s${k + 1}`, text, done: k < done, doneAt: k < done ? touched - (done - 1 - k) * 4 * DAY : 0 }));
    const links = [];
    if (i > 0 && R() < pLink) {
      const want = R() < 0.68 ? 1 : R() < 0.75 ? 2 : 3;
      for (let k = 0; k < want; k++) {
        const same = ideas.filter((o) => o.cat === cat && !links.some((l) => l.to === o.id));
        const from = same.length && R() < 0.6 ? same : ideas.filter((o) => !links.some((l) => l.to === o.id));
        if (!from.length) break;
        const o = from[Math.floor(R() * from.length)];
        links.push({ to: o.id, why: (o.cat === cat ? WHY_SAME : WHY_DIFF)[Math.floor(R() * 4)] });
      }
    }
    ideas.push({ id: `t-${String(i + 1).padStart(2, "0")}`, raw: title, title, summary: "", cat, tags: [], steps, links, notes: [], question: "", ai: draft ? "none" : "done", aiErr: "", aiTries: 0, mine: [],
      status: "active", created, touched, dragonAt, seed: Math.floor(R() * 1e9), sample: true });
  }
  return ideas;
}
