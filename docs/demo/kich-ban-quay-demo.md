# Kịch bản quay demo ứng dụng

Video dài khoảng 6–7 phút. Script `scripts/demo-video/` tự bấm theo kịch bản này và đọc lời thoại bằng giọng edge-tts.
Ở mỗi chỗ có **🎙**, script tự bấm ghi âm rồi dừng chờ: bạn nói vào micro, nói xong thì **bấm nút dừng ghi âm** trên màn hình.

Mỗi lời thoại có một mã `<!-- say:… -->`, dùng để script tìm và đọc đúng câu. Bạn có thể sửa câu chữ, nhưng giữ nguyên mã.

## Cách chạy

1. Chạy `npm run dev` và `npm run worker`.
2. Cài một lần: `python -m pip install edge-tts soundcard numpy`.
3. Chạy `npm run demo:video`. Trình duyệt mở toàn màn hình và bắt đầu quay.
4. Video thành phẩm nằm ở `demo-video/out/demo.mp4`.

Chạy thử không cần nói (micro giả, không quay video): `npm run demo:video -- --test`.

---

## 1. Mở đầu
Màn hình đăng nhập.
<!-- say:intro -->
> Em xin chào mọi người. Đây là ứng dụng luyện nói tiếng Anh với AI: luyện theo chủ đề, nhận nhận xét ngay và học theo lộ trình riêng.

## 2. Đăng ký
Nhập email, mật khẩu, bấm **Tạo tài khoản**.
<!-- say:signup -->
> Đầu tiên em tạo tài khoản bằng email và mật khẩu.

## 3. Thiết lập ban đầu
**Về bạn:** nhập tên, chọn **Tôi chưa biết trình độ**.
<!-- say:ob-about -->
> Ứng dụng hỏi tên và trình độ. Em chưa biết trình độ nên sẽ làm bài nói thử.

**Mục tiêu:** chọn nhu cầu học.
<!-- say:ob-goal -->
> Tiếp theo em chọn mục tiêu học tiếng Anh.

**Nhịp học:** chọn số phút mỗi ngày và chủ đề yêu thích.
<!-- say:ob-rhythm -->
> Rồi chọn thời gian học mỗi ngày và chủ đề em thích.

**Luyện nói thử:** 3 câu hỏi. 🎙 ×3
<!-- say:ob-check -->
> Bài nói thử có 3 câu ngắn. AI đọc câu hỏi, em trả lời tự nhiên.

Chờ chấm bài (cắt khỏi video), rồi hiện kết quả.
<!-- say:ob-result -->
> Đây là kết quả: AI gợi ý trình độ, nhận xét điểm mạnh và chỗ cần cải thiện, dựa đúng trên câu em đã nói.

## 4. Trang chủ và lộ trình
<!-- say:home -->
> Trang chủ cho em biết hôm nay nên học gì, cùng với XP và chuỗi ngày học.

Bấm **Tạo lộ trình** → **Xem lộ trình đề xuất** → **Tạo lộ trình**.
<!-- say:roadmap -->
> Ứng dụng đề xuất lộ trình theo mục tiêu và trình độ của em. Em xem trước rồi tạo.

## 5. Học một bước
<!-- say:step -->
> Mỗi bước có ba việc: từ vựng, ngữ pháp và luyện nói.

Từ vựng: làm vài câu trắc nghiệm.
<!-- say:step-vocab -->
> Phần từ vựng là câu hỏi nhanh: nhìn nghĩa hoặc nghe rồi chọn từ đúng.

Ngữ pháp: đọc lướt bài.
<!-- say:step-grammar -->
> Phần ngữ pháp là một bài ngắn, có ví dụ.

Luyện nói: trả lời 1 câu. 🎙
<!-- say:step-speaking -->
> Cuối cùng em luyện nói theo chủ đề của bước. Bài được chấm ngầm, có kết quả sau ít phút.

## 6. Luyện phát âm từ vựng
Vào **Từ vựng**, chọn chủ đề, bấm **Chỉ luyện phát âm**, đọc 1 từ. 🎙
<!-- say:pronounce -->
> Ở mục Từ vựng, em có thể luyện phát âm. Em đọc từ, AI chấm từng âm.

## 7. Hội thoại với AI
Chọn một tình huống, nói 3 lượt 🎙 ×3 (cần ít nhất 3 lượt mới có nhận xét), bấm **Kết thúc**.
<!-- say:conversation -->
> Phần hội thoại AI: em chọn một tình huống thực tế, AI đóng vai và trả lời bằng giọng nói.

<!-- say:conversation-end -->
> Kết thúc, em nhận được nhận xét và gợi ý cách nói tự nhiên hơn.

## 8. Luyện thi IELTS
Bắt đầu phiên, trả lời 1 câu. 🎙
<!-- say:ielts -->
> Với IELTS, giám khảo AI hỏi theo đúng các Part của đề thi và chấm band điểm theo tiêu chí.

## 9. Hồ sơ, lịch sử, bảng xếp hạng
<!-- say:profile -->
> Trang hồ sơ cho thấy trình độ từng kỹ năng. Lịch sử lưu mọi phiên đã luyện.

<!-- say:leaderboard -->
> Và bảng xếp hạng tuần giúp em có thêm động lực.

## 10. Kết thúc
<!-- say:outro -->
> Mỗi ngày một bước nhỏ, tự tin hơn mỗi ngày. Em cảm ơn mọi người đã theo dõi.
