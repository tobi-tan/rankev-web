# Rankev Web

Mạng xã hội bình chọn/xếp hạng: Rankie (bình chọn, đối đầu, giải đấu), Path (truyện rẽ nhánh), Survey, Exam.

## Cách làm việc với chủ dự án
- Trả lời bằng tiếng Việt, ngắn gọn, trực tiếp, tránh thuật ngữ; không liệt kê từng bước đã làm.
- Đọc mục "Trạng thái" bên dưới và `git log` trước khi hỏi lại. Việc nào tự quyết được thì làm luôn.
- Đẩy lên `main` là Vercel cập nhật ngay web đang chạy: chỉ gộp khi chủ dự án đồng ý.
- Xong một đợt việc thì cập nhật mục "Trạng thái".

## Kỹ thuật
- Vite + React 18, app điện thoại bằng Capacitor (`android/`, `ios/`). Backend ở repo riêng `rankev-backend` (Fastify + Postgres, chạy trên Render); ghi chú của nó nằm trong `PROGRESS.md`.
- `src/rankev_app.jsx`: gần như toàn bộ giao diện (hơn 20.000 dòng). Dùng tìm kiếm, đừng đọc cả tệp.
- `src/api.js`: gọi API, làm mới phiên đăng nhập, WebSocket. `src/native.js`: cầu nối điện thoại. `src/push.js`: thông báo đẩy.
- Lệnh: `npm ci`, `npm run dev` (cổng 5173, cần backend ở cổng 3000), `npm run build`. Repo này chưa có test tự động.
- Dữ liệu API đi qua `apiSummaryToProto` / `apiRankieToProto` / `apiPathToProto` / `apiDeckToProto`. Bài thật có id dạng UUID.
- Màu biểu đồ phải là mã hex, không dùng biến CSS (`C.gold`…).
- `FeedRow` chỉ vẽ lại khi `rowDeps` đổi: thêm dữ liệu mới vào thẻ feed thì phải thêm vào `rowDeps`.
- Không hiện số liệu hay người tham gia giả cho bài thật.

## Trạng thái (24/12/2026)
Đã xong, đã lên `main` (`925783c`), mới thử với máy chủ giả lập, chưa thử trên điện thoại thật:
- Bảng tin tải thêm khi cuộn; báo lỗi + Thử lại; giữ phiên khi mất mạng; WebSocket tự nối lại.
- Bình chọn lỗi thì hoàn lại; "không giới hạn" lưu phiếu thật.
- Tự lưu bản nháp; đăng lỗi không mất bài; đăng xuất không lộ dữ liệu cho tài khoản sau.
- Trình chiếu Rankie/Path dùng QR và số liệu thật; phòng thi tải lại trang vẫn giữ bài làm.

Đề xuất, chờ chủ dự án chọn:
1. Nâng gói máy chủ Render nếu còn dùng gói miễn phí (loại này ngủ khi vắng khách, lần mở đầu chậm).
2. Cho người quét QR tham gia trình chiếu Path/Rankie mà không cần đăng nhập (cần sửa backend).
3. Lưu lịch sử trình chiếu Path/Rankie lên máy chủ (hiện mất khi tải lại trang).
4. Thêm nhãn chữ cho các số liệu chỉ có biểu tượng; bỏ khung trống ở phương án không có ảnh.
