# Rankev Web

Mạng xã hội bình chọn/xếp hạng: Rankie (bình chọn, đối đầu, giải đấu), Path (truyện rẽ nhánh), Survey, Exam.

## Cách làm việc với chủ dự án
- Trả lời bằng tiếng Việt, ngắn gọn, trực tiếp, tránh thuật ngữ; không liệt kê từng bước đã làm.
- Đọc mục "Trạng thái" bên dưới và `git log` trước khi hỏi lại. Việc nào tự quyết được thì làm luôn.
- Đẩy lên `main` là Vercel cập nhật ngay web đang chạy: 24/12/2026 chủ dự án cho phép Claude tự gộp và tự đẩy, không cần hỏi từng lần; vẫn phải thử đủ trước khi đẩy.
- Xong một đợt việc thì cập nhật mục "Trạng thái".

## Kỹ thuật
- Vite + React 18, app điện thoại bằng Capacitor (`android/`, `ios/`). Backend ở repo riêng `rankev-backend` (Fastify + Postgres, chạy trên Render); ghi chú của nó nằm trong `PROGRESS.md`.
- `src/rankev_app.jsx`: gần như toàn bộ giao diện (hơn 20.000 dòng). Dùng tìm kiếm, đừng đọc cả tệp.
- `src/api.js`: gọi API, làm mới phiên đăng nhập, WebSocket. `src/native.js`: cầu nối điện thoại. `src/push.js`: thông báo đẩy.
- Lệnh: `npm ci`, `npm run dev` (cổng 5173, cần backend ở cổng 3000), `npm run build`. Repo này chưa có test tự động.
- Đẩy `main` của backend là Render tự cập nhật (khoảng 1–2 phút). Đợt đổi cả hai thì gộp backend trước, kiểm tra `https://rankev-backend.onrender.com` rồi mới gộp web.
- Dữ liệu API đi qua `apiSummaryToProto` / `apiRankieToProto` / `apiPathToProto` / `apiDeckToProto`. Bài thật có id dạng UUID.
- Màu biểu đồ phải là mã hex, không dùng biến CSS (`C.gold`…).
- `FeedRow` chỉ vẽ lại khi `rowDeps` đổi: thêm dữ liệu mới vào thẻ feed thì phải thêm vào `rowDeps`.
- Không hiện số liệu hay người tham gia giả cho bài thật.

## Hướng thiết kế (chủ dự án giao Claude tự quyết, 24/12/2026)
- Giữ ý tưởng lõi (Rankie, Path, Survey, Exam); được tự do sắp xếp lại giao diện, không cần hỏi từng chi tiết.
- Người mới phải hiểu ngay: nút và số liệu quan trọng có chữ, không chỉ biểu tượng.
- Mở màn không báo đỏ; bấm Đăng khi còn thiếu mới nêu lỗi (`SubmitButton`).
- Thứ người xem không dùng được thì ẩn, không hiện dạng khoá đỏ.
- Giao diện hiện tại (28/12/2026, thay hướng nhiều màu "Sân chơi"): nền xám nhạt, thẻ trắng, mực đen (`STAGE`), bo góc lớn, chữ Lexend. Màu chỉ có nghĩa: vàng = "của bạn"/nút chính, xanh lá và đỏ (`SIDE`) = hai phe đối đầu. Đừng tô thêm khối màu theo loại bài. Form soạn bài là các hàng "nhãn + giá trị" (`SettingRows`), không dùng thanh biểu tượng.
- "Màn hình lớn" (`BigScreen`) giữ nguyên màu `DUEL` cũ, đừng đổi theo.

## Trạng thái (28/12/2026)
Đã thử với bản sao máy chủ thật chạy tại chỗ (Postgres + `rankev-backend`, dữ liệu mẫu) và máy giả lập; chưa thử trên điện thoại thật.
Chủ dự án (24/12/2026): Claude tự thử hết, họ chỉ kiểm tra khi sản phẩm hoàn thiện; chưa ra mắt nên giữ máy chủ gói miễn phí, không phát sinh chi phí.

Đã lên `main` (`925783c`): bảng tin tải thêm khi cuộn; giữ phiên khi mất mạng; bình chọn lỗi thì hoàn lại; tự lưu bản nháp; đăng xuất sạch dữ liệu; trình chiếu dùng QR và số liệu thật.

Đã lên `main` (`480ebd8`), chủ dự án duyệt gộp 24/12/2026:
- Sửa sập màn khi bấm "Bắt đầu" lúc câu hỏi chưa tải xong (Survey/Exam/Path); tải lỗi tự thử lại.
- "Tạo mới" thành một danh sách, chạm là soạn luôn; thanh công cụ và hồ sơ có chữ; nút Đăng nêu rõ còn thiếu gì.
- Thẻ Path/Survey/Exam có nút Chơi/Trả lời/Làm bài; ảnh bìa bài bình chọn tối đa khung vuông.
- Sửa bài lỗi mạng không mất nội dung; bỏ bình luận mẫu ở Path thật; bỏ bước chấm sao trong phần giới thiệu.

Đã lên `main` (`a33b4e6`), chủ dự án duyệt gộp 24/12/2026:
- Nộp bài Survey/Exam lỗi thì giữ câu trả lời để nộp lại; không còn điểm/thứ hạng tự bịa.
- Bình luận: gửi lỗi không mất chữ, chặn gửi hai lần, đính ảnh thật (trước chỉ là ô màu), tải lỗi có nút Thử lại.
- Tin nhắn, đánh dấu, RankUp, kết thúc phiên thi: lỗi thì báo và hoàn lại, không im lặng.
- Phần giới thiệu còn 6 bước; ngày sinh/giới tính/nghề gộp một màn không bắt buộc.
- Mở bài từ link/hồ sơ/thông báo/lịch sử không còn rơi về bài mẫu số liệu giả (`postStub`, `pathFor`, `deckFor`); bài đã xoá thì báo rõ.
- Phòng thi: điểm quy về thang 10 (trước 2/2 câu đúng hiện "2/10, Chưa đạt"); máy dự thi hỏi máy chủ thưa hơn để lớp đông chung Wi-Fi không bị chặn.
- Chơi xong Path tải được bình luận ngay; chạm tên tác giả trong bài mở được hồ sơ.

Đã lên `main` (giao diện mới), chủ dự án duyệt gộp 24/12/2026:
- Dựng giao diện theo ảnh mẫu chủ dự án gửi (5 màn): thẻ bo góc, nền xanh đậm, nút vàng; đối đầu có nút "Chọn" từng bên, giấu tỉ lệ tới khi chọn; Path có thanh tiến độ và màn "Kết quả của bạn"; hồ sơ có nút Sửa/Chia sẻ/Cài đặt.
- Tạo Path thành 3 bước (Mở đầu, Câu hỏi, Kết thúc), có Xem thử và sơ đồ câu chuyện.
- Khách mở link bài xem được ngay (`GuestPostView`), chơi được Path; bình chọn/làm bài/bình luận mới cần đăng nhập. Giải đấu vẫn cần đăng nhập.
- Màu: chữ vàng dùng `C.gold`, nền nút vàng dùng `C.goldFill`; bài hai phương án dùng cặp màu `DUEL`.

Đợt trình chiếu (web `f2a64ed`, backend `fdc1f1a`), đã lên `main` cả hai repo, chủ dự án duyệt gộp 24/12/2026:
- Trình chiếu Rankie/Path: người trong phòng quét QR hoặc nhập mã là tham gia, không cần tài khoản (`useQuickSession`, `LiveVote`, `LiveJoinView`). Phiếu chỉ tính trong phiên, không cộng vào số công khai.
- "Màn hình lớn" cho máy chiếu/tivi (`BigScreen`); nút "Có mã phiên? Vào phòng" ở màn đăng nhập và Tạo mới.
- Lịch sử trình chiếu lấy từ máy chủ (`loadHosted`), xem/đổi tên/xoá/xuất CSV từng phiên; đã bỏ phần bịa người tham gia. Phiên bị bỏ quên tự đóng sau 12 giờ.
- "Nhân bản" tạo bài thật (để "Chỉ mình tôi"); bỏ mục chia sẻ lên hồ sơ (chỉ lưu trên máy). Khách xem được giải đấu từ link.
- Nhận diện chủ bài dùng chung `isMyPost` (trước đây mở bài mình từ link/bảng tin bị mất nút Trình chiếu).

Đợt tinh chỉnh (web `14eac5a`, backend `19e0c39`), đã lên `main` cả hai repo, chủ dự án duyệt gộp 24/12/2026:
- Tên hiển thị tiếng Việt: Rankie → Bình chọn, Path → Câu chuyện, Survey → Khảo sát, Exam → Bài thi (mã nguồn và API giữ tên cũ).
- "Câu hỏi hôm nay" đầu bảng tin (`GET /feed/daily`), chung cho mọi người, đổi mỗi ngày.
- RankUp 3 tầng gọn thành "Theo dõi" + bật báo bài mới (`FollowButton`; máy chủ vẫn lưu bậc 0–3).
- Tin nhắn riêng: từng ẩn 24/12, chủ dự án cho bật lại 29/12/2026 (`CHAT_ENABLED = true`).
- "Ảnh mời" trong bảng Chia sẻ (`inviteCard`), không lộ tỉ lệ.

Đợt giao diện nhiều màu (backend gộp trước, web gộp sau), đã lên `main` 24/12/2026:
- Mỗi loại bài một màu (`TYPE_HUE`, `TypeArt`, `TypeBanner`): thẻ, ô khám phá, hồ sơ, màn mở đầu. Bộ lọc bảng tin là hàng nút màu, không còn nút lọc ẩn.
- "Câu hỏi hôm nay" có khung xanh đậm riêng (`.rk-daily`); thẻ giải đấu luôn nền tối.
- Sửa lỗi tải lại app thì bảng tin quên phiếu đã chọn; "Đã tham gia" có cả bài bình chọn (`GET /users/me/history` trả thêm `rankie`).
- Màn trả lời Khảo sát/Bài thi: thẻ có tiến độ, ô A/B/C theo màu loại bài; kết quả bài thi có nhãn chữ, chỉ hiện "Top %" khi ≤ 50.
- Điện thoại lớn phủ kín màn (`PAGE_W`). Chủ dự án dùng nền SÁNG trên iPhone cỡ lớn: luôn thử nền sáng, bề ngang 440.

Đã lên `main` 25/12/2026, chủ dự án báo lỗi "nút Ảnh không hoạt động":
- Bảng chọn ảnh bìa bị đóng ngay khi chạm (bộ nghe "bấm ra ngoài" của thanh công cụ). Bảng nào vẽ bằng portal thì phải loại khỏi bộ nghe đó. Khi thử màn tạo bài phải chọn tệp thật, cả chuột lẫn chạm.
- Ảnh lớn tự thu về 2000px trước khi gửi (`shrinkImage`); đang tải ảnh thì khoá nút Đăng/Lưu (`useUploading`); tải lỗi thì bỏ ảnh xem trước và báo.
- Màn trình chiếu dọc vẽ đúng biểu đồ của bài gốc (`PostChart`), hiện % trước. "Màn hình lớn" (ngang) giữ dạng thanh: chủ dự án đã ưng, đừng đổi.
- Câu chuyện: bấm "Kết quả" khi bài chưa tải xong không còn sập màn (`lost` trong `PathView`). Thử màn chi tiết phải thử cả mạng chậm (hoãn `GET /posts/:id`).
- Mỗi kết thúc có "Lời nhắn" tuỳ chọn (cột `comment` của kết thúc, không phải bình luận); câu tự điền "Hãy là người đầu tiên bình luận!" ở bài cũ bị ẩn (`endingMessage`).

Đợt tốc độ (web + backend `74f59a7`), đã lên `main` 25/12/2026:
- Đo máy chủ thật: mỗi vòng máy chủ ↔ Postgres tốn khoảng 0,17 giây, nên số vòng hỏi nối tiếp quyết định độ trễ. Mở bài còn khoảng 0,3 giây (trước 0,85); bình luận 0,33 (trước 0,5); bảng tin vẫn khoảng 0,7. Thêm truy vấn thì phải chạy song song, đừng nối tiếp (`readWithAccess`).
- Mở app hiện ngay bảng tin lần trước (`bootCache` trong `src/api.js`, gắn theo tài khoản, xoá khi đăng xuất).
- `Pic` chỉ tải ảnh khi sắp thấy; chỗ hiện nhỏ thì truyền `w` (dùng 160 / 400 / 1080, đừng thêm cỡ mới).

Đợt giao diện "Sân chơi" (chỉ web), đã lên `main` 25/12/2026:
- Thanh dưới có chữ: Sân chơi / Tạo mới / Của tôi. Bảng tin: Câu hỏi hôm nay, "Chơi gì tiếp?" (ô màu, ưu tiên bài chưa chơi, bài ở ô không lặp bên dưới), rồi "Mới đăng".
- Đối đầu: chạm nguyên khối màu để chọn; chọn xong hiện "Bạn thuộc phe X" và cột cao thấp (`VersusSplit`, `DuelStage`). Kết quả bài nào cũng có "Chơi tiếp" (`PlayNext`).
- Tạo mới là lưới ô màu; cài đặt bài (ảnh bìa, mô tả, cách chọn, ai xem được, thời hạn, hẹn giờ) gom thành hàng.

Rút gọn bảng đính kèm (chủ dự án góp ý bảng emoji/ảnh/GIF rườm rà), đã lên `main` 26/12/2026:
- Ảnh bìa, hình câu hỏi/đáp án: còn trống thì chạm là mở thẳng thư viện của máy (`MEDIA_ACCEPT`). Lựa chọn/đấu thủ/kết thúc: bảng gọn (`MediaPickerSheet`) một nút "Chọn ảnh, video, GIF" + vài emoji + ô gõ emoji bằng bàn phím máy (dán link GIF cũng được). Đừng dựng lại bảng emoji riêng.

Ưu tiên hình ảnh (chủ dự án góp ý), đã lên `main` 26/12/2026:
- Ảnh luôn rõ màu, không phủ màu/làm mờ; màu của phe chỉ làm viền. Đối đầu chọn xong giữ nguyên cỡ ảnh hai bên (kể cả 0%), tỉ lệ nằm dưới ảnh và ở thanh chia đôi (`VersusSplit`, thay kiểu cột cao thấp).
- Bục vinh danh: ảnh đứng trên bệ, bệ cao thấp theo phiếu (`PodiumViz`). Thẻ xếp hạng ngoài bảng tin có ảnh nhỏ từng lựa chọn.
- Tạo giải đấu cùng bố cục với Tạo xếp hạng: hàng ảnh + tên, "Ai đi tiếp" nằm trong hàng cài đặt, dòng trống không tính là đấu thủ.

Đợt kiểm tra độ mượt (web + backend), đã lên `main` 26/12/2026:
- Đo trên máy giả lập yếu (chậm 4 lần): bấm vote hiện kết quả khoảng 0,1 giây, chuyển tab dưới 0,1, cuộn hầu như không rớt khung hình. Máy chủ ghi phiếu 2,1 → 0,53 giây (hàm SQL `rk_set_vote`), giải đấu 1,04 → 0,35.
- Đổi ý khi phiếu trước còn đang gửi không còn bị bỏ qua: phiếu cùng một bài gửi lần lượt (`queueVote`), lần chọn sau cùng được lưu.
- Ô ảnh nhỏ dùng `w` 160/400; `vercel.json` cho máy giữ lại tệp `/assets`. Chữ dùng thống nhất "Lựa chọn" (không "Phương án"), "Đã chọn" (không "VOTED").
- Chỗ chậm lớn còn lại: máy chủ miễn phí ngủ khi vắng khách, lần mở đầu chờ khoảng 16 giây.

Hướng sản phẩm chủ dự án chốt 27/12/2026 (đọc trước khi thêm tính năng):
- Rankev là nơi mọi người cùng XẾP HẠNG và tranh luận. Giữ: Xếp hạng, Đối đầu, Giải đấu, Câu chuyện. Khảo sát và Bài thi tạm ẩn (`QUIZ_ENABLED = false`; bài cũ vẫn mở được từ link/hồ sơ).
- KHÔNG làm chuỗi ngày (họ thấy nặng nề). Đồng ý: so kết quả với bạn bè; bỏ bớt kiểu biểu đồ (dạng hiển thị tự chọn theo số lựa chọn).
- Màn vote/kết quả phải đẹp, giữ chân người xem; giao diện nhiều màu hiện tại bị chê rối. Đang thử bằng bản bấm riêng: 5 phim, đối đầu, 10 lựa chọn, "Top 5 của tôi" (xếp cả danh sách, hạng 1 được nhiều điểm nhất, so với top chung), Câu chuyện chạm chọn ngay trên ảnh. Họ ưng rồi mới đưa vào app.
- Góp ý vòng 2 (27/12/2026): không dùng đường nối chằng chịt để so hai bảng (thay bằng nút đổi "Top của mọi người / Top của bạn", ảnh tự chạy về chỗ, và bảng ô đậm nhạt); lựa chọn trong Câu chuyện không được che ảnh (trên ảnh chỉ có số nhỏ, chữ nằm ở khung dưới). Giao diện đơn giản, đủ thông tin; kết quả phải nhiều hơn con số %: cách biệt, số lần đổi ngôi, cuộc đua 7 ngày xem lại được, mỗi nhóm chọn ai.
- Bản bấm thử: https://claude.ai/artifact/D7y1dgLCZkQakvf5TrcLMq

Đợt kết quả mới (web + backend), chủ dự án duyệt bản bấm thử ("làm đi"), đã lên `main` 28/12/2026:
- Chọn trên bức tường ảnh (`PickWall`), kết quả là bảng xếp hạng ảnh (`RankBoard`, `BoardResults`), kèm cách biệt, số lần đổi ngôi, "Cuộc đua 7 ngày" (`RaceReplay`), từng nhóm chọn ai. Số liệu thật từ `GET /rankies/:id/insights` (tính từ `vote_events`); nhóm dưới 10 người thì ẩn.
- Đối đầu có ảnh: hai ảnh cắt chéo + thanh kéo co (`DuelPhoto`, `TugBar`, `DuelInsights`).
- Kiểu mới "Top 5 của tôi" (`votingType: "ranking"`): xếp tối đa 5 hạng, hạng 1 nhiều điểm nhất, so với top chung (`RankingResults`). Khi trình chiếu, mỗi người chỉ chọn hạng 1.
- Câu chuyện (`StoryScene`): ảnh không bị che, trên ảnh chỉ có số, chữ nằm khung dưới; người soạn chạm ảnh để đặt số.
- Soạn bài không còn chọn kiểu biểu đồ; xem trước đúng màn người xem thấy, không số giả.

So kết quả với bạn bè (web + backend), đã lên `main` 28/12/2026:
- Chọn xong bấm "Rủ bạn bè so kết quả" → gửi link có `?so=<mã>`; bạn chọn xong thì hai người thấy lựa chọn của nhau ở bài đó (`useFriends`, `FriendInvite`, `FriendsBlock`, `FriendRow`). Người chưa đăng nhập vẫn thấy ai rủ; mã giữ qua bước đăng nhập (`stashInvite`).
- Riêng tư: chỉ cặp đã mời/nhận lời mới thấy phiếu của nhau, có nút "Thôi so"; ai đã chọn từ trước thì phải bấm "So ngay". Đừng mở rộng thành tự hiện phiếu của người theo dõi.
- Chủ dự án (28/12/2026): được dùng Canva phụ việc khi cần đồ hoạ (ảnh giới thiệu, ảnh kho ứng dụng, ảnh bìa mẫu).

Đợt "xếp hạng mọi thứ" (web + backend), đã lên `main` 28/12/2026:
- Ảnh không còn bị cắt: `Face` nhận `ratio` theo ảnh thật (`useRatios`), giữ tay để xem to. Kết quả có thêm "Mảng ảnh" (`PhotoMap`) và "100 người" (`Hundred`).
- So 2 video chạy khớp nhau, tua chung, xem chậm, phóng to (`usePairVideo`, `CompareSheet`).
- Giải đấu: thẻ vô địch lớn (`ChampionCard`), trận hiện trọn ảnh hai bên, "Mở cả vòng" (`OpenRoundCard`), sơ đồ (`BracketMap`). Bộ bài có màn riêng (`SeriesView`).
- Bảng xếp hạng bài, bình luận, người chơi (`RanksView`); từ đó hoặc từ phần bình luận tạo được bài bình chọn/giải đấu.
- "Vote cùng nhóm" (`GroupSheet`, `GroupRoom`): phòng riêng từ bất kỳ bài bình chọn nào, vào bằng link/QR/mã, không cần tài khoản, thấy ai chọn gì; phiếu không cộng vào số công khai.
- Đã gỡ bài thử của chủ dự án (bài khôi phục được, giải có bản sao). Bài mẫu mới nằm ở backend `demo.ts`, ảnh ở `public/classics/mau`; không cài phiếu giả.

Đợt làm gọn bình luận (web + backend), đã lên `main` 28/12/2026, chủ dự án góp ý "quá nhiều thông tin, làm đơn giản như ô chat":
- Ô bình luận là một viên: nút + (ảnh), ô chữ tự cao, nút gửi tròn (`CommentComposer`, lớp `.rk-say`). Không bảng emoji, không hàng chọn phe (tự gắn phe đã chọn, bỏ được khi đang gõ), không câu "chưa có bình luận". Sắp xếp chỉ hiện khi trên 3 bình luận. Đừng thêm lại.
- Chạm ảnh trong bình luận để xem to. Bấm gửi là bình luận hiện ngay, gửi ngầm phía sau; lỗi thì có "Gửi lại / Xoá" (`deliver`, `sendingPics`). Ảnh thu về 1600px và luôn đổi sang JPEG (PNG chụp màn hình từng làm gửi mất 5 giây), gửi thẳng lên Cloudinary bằng chữ ký từ `POST /uploads/sign` (`prepareUpload`, `sendDirect`), hỏng thì về đường cũ qua máy chủ.
- "Chơi tiếp" chỉ một bài, có ảnh và biểu đồ từ phiếu thật (`PlayNext`, `NextVisual`). Chủ dự án khen bố cục bài phim (`RankBoard`) và ảnh chia sẻ kết quả: giữ nguyên.
- Bài "bấm không giới hạn" có ảnh hai bên; nút lọc "Giải đấu" ở bảng tin; thêm mẫu: Món Việt vô địch, Đấu trường video, Trà sữa hay Chè, Mai vàng hay Hoa đào. Bài phim của chủ dự án đã khôi phục (migration 0044).

Đợt thử lại toàn app (web + backend), đã lên `main` 28/12/2026:
- Mở hồ sơ người khác phải hỏi máy chủ lấy đủ bài (`openAuthorWall` → `addAuthorPosts`); trước đây chỉ hiện bài đã tải ở bảng tin.
- Bài không có ảnh bìa thì ô Khám phá/hồ sơ ghép ảnh các lựa chọn, giải đấu dùng `faces` của `GET /tournaments` (`facesOf`, `FaceMosaic`).
- Chủ bài: "Đóng bình chọn" (có hỏi lại) và "Hẹn giờ đóng / Gia hạn" chọn từ danh sách, thay ô gõ "00:30".

Góp ý 29/12/2026 (web + backend), đã lên `main`:
- KHÔNG viết câu diễn giải điều biểu đồ đã cho thấy ("Bạn thuộc phe…", "Bạn là người đầu tiên…", "đang dẫn…", "cùng ý với X%"). Số phụ (cách biệt, đổi ngôi) chỉ hiện từ 5 phiếu.
- Bỏ "Chơi tiếp" trong màn chi tiết (gây sao nhãng khi đọc bình luận). "Câu hỏi hôm nay" dùng thẻ như bài thường. Tab đầu tên "Trang chủ" (không "Sân chơi").
- Giải đấu: hàng số liệu (`BracketStatus`), trận tô vàng bên mình chọn, sơ đồ có % và người đang dẫn (chỉ ở trận đã chọn hoặc đã đóng).
- Quay lại từ trang giải từng đứng yên do ngăn xếp có hai bản trang giải (`replaceNavRef`).
- Bài mẫu phải có ảnh thật; đã gỡ iPhone/Android, Tom/Jerry, Doraemon/Conan (`RETIRED_MATCHUPS`).

Kiểu đối đầu (web + backend), đã lên `main` 29/12/2026:
- Người tạo chọn "Kiểu kết quả" (`DUEL_STYLES`, `DuelStylePicker`, `DuelViz`): Kéo co (mặc định), Thanh máu (mặc định của giải đấu), Cái cân, Đám đông, Thanh tỉ lệ (bài cũ). Đổi được ở bài đã đăng.
- Máy chủ lưu trong `chart_type` (`head_to_head`, `tug`, `hp`, `scale`, `crowd`); web tách thành `duelStyle` (`splitChart`). Giải đấu lưu `settings.duelStyle`. Ít phiếu thì mỗi hình người/chấm là một phiếu thật.
- Thanh dưới 4 nút (có Tin nhắn): biểu tượng trên, chữ dưới.

Thịnh hành (web + backend), đã lên `main` 29/12/2026:
- Đầu trang chủ có hai nút "Dành cho bạn / Thịnh hành" (`TrendingBoard`, `GET /trending`): xếp theo số người tham gia thật trong 7 ngày (dưới 10 bài thì 30 ngày), không tính chủ bài. Bốn cách xếp (`HOT_SORTS`). Nút "Bảng xếp hạng" nằm cuối Thịnh hành.
- Sửa lỗi đổi phe rồi mở lại app vẫn hiện phe cũ: phiếu mới nhất lưu trong `bootCache.votes`, dữ liệu máy chủ thay được bản lưu cũ.
- Thẻ bài trong tin nhắn (`ChatShareCard`): chưa chọn thì chỉ hiện ảnh và tên lựa chọn, không lộ tỉ lệ. Hộp thư hiện ảnh đại diện thật.

Đợt thử lại và nâng cấp (chỉ web), đã lên `main` 30/12/2026:
- Phần giới thiệu người mới còn 3 bước (`OnboardingFlow`): vote thử Phở/Bún chả bằng ảnh thật, bốn cách chơi, đôi nét về bạn. Bỏ số liệu nền tảng, trắc nghiệm tính cách, câu hỏi điều khoản. Máy mới theo sáng/tối của điện thoại.
- Bài/trận không có hình thì hiện thẳng tên, không hiện chữ cái đầu (`bare` trong `VersusSplit`, `MatchFaces`; `full` của `Face` trong sơ đồ giải). Ô Khám phá/hồ sơ không ảnh là thẻ trắng ghi tên lựa chọn, không khối màu, không lộ bên dẫn.
- Đăng xong mở luôn bài. Chủ bài có nút ⋯ trong bài để sửa, đổi ai xem được, thống kê, xoá (`OwnerMenu`, `PostManager`); nhấn giữ ở hồ sơ vẫn dùng được.
- "Thịnh hành" ở trang tìm kiếm dùng chung số liệu với trang chủ. Bảng xếp hạng mở vào Người chơi, tuần trống thì tự hiện từ trước tới nay.
- `--surfaceRaised` nền sáng đậm hơn (#E8EAE3): trước gần trùng màu nền nên nút, tin nhắn bị chìm.

Đề xuất, chờ chủ dự án chọn:
1. Trước khi ra mắt: nâng gói máy chủ Render (gói miễn phí ngủ khi vắng khách, lần mở đầu chậm).
