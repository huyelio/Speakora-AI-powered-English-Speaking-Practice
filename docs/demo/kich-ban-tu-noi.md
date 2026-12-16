# Kịch bản quay demo (tự thuyết minh)

Video dài khoảng 8–10 phút. Bạn vừa thao tác vừa nói, quay bằng phần mềm ghi màn hình có thu micro (OBS, Xbox Game Bar `Win + Alt + R`…).

Mỗi cảnh có ba phần:
- **Thao tác:** bấm gì trên màn hình.
- **Lời nói:** câu gợi ý, không cần đọc thuộc. Nói tự nhiên theo ý mình là được.
- **Mẹo:** chỗ dễ vấp.

Ký hiệu 🎙 là chỗ bạn trả lời bằng tiếng Anh vào micro.

---

## 0. Chuẩn bị trước khi quay

- [ ] Chạy `npm run dev` và `npm run worker`. Thiếu worker thì bài nói sẽ không bao giờ có kết quả.
- [ ] Mở trình duyệt ở chế độ ẩn danh (chưa đăng nhập), vào `http://localhost:3000/auth/sign-in`, bấm `F11` cho toàn màn hình.
- [ ] Phóng to trang 100–110% (`Ctrl +`) cho chữ dễ đọc khi xem video.
- [ ] Chọn sẵn một email mới chưa dùng, ví dụ `demo.minhanh@gmail.com`, mật khẩu ít nhất 8 ký tự.
- [ ] Chuẩn bị sẵn 3–4 câu trả lời tiếng Anh ngắn (gợi ý ở cuối file) để không bị khựng.
- [ ] Tắt thông báo Windows (Focus assist), tắt các tab khác.
- [ ] Nói thử 10 giây rồi nghe lại để chỉnh âm lượng micro.

**Mẹo chung:** những đoạn phải chờ AI chấm (10–40 giây) bạn có thể tạm dừng quay rồi quay tiếp, hoặc nói lấp bằng phần giải thích "AI đang làm gì".

---

## 1. Mở đầu (~30 giây)

**Thao tác:** để yên ở màn hình đăng nhập.

**Lời nói:**
> Em xin chào thầy cô và các bạn. Em xin giới thiệu đồ án "Hệ thống học nói tiếng Anh sử dụng trí tuệ nhân tạo".
>
> Nhiều người học tiếng Anh nhiều năm nhưng vẫn ngại nói, vì thiếu môi trường luyện tập và không có ai sửa lỗi cho mình. Ứng dụng này giải quyết điều đó: người học được luyện nói theo chủ đề, trò chuyện với AI theo tình huống thực tế, nhận nhận xét chi tiết ngay sau mỗi bài, và được gợi ý một lộ trình học phù hợp với mục tiêu của mình.
>
> Sau đây em sẽ đi qua toàn bộ trải nghiệm, bắt đầu từ lúc một người dùng mới đăng ký tài khoản.

---

## 2. Đăng ký tài khoản (~30 giây)

**Thao tác:**
1. Bấm **Bắt đầu miễn phí**.
2. Nhập email, mật khẩu.
3. Bấm **Tạo tài khoản**.

**Lời nói:**
> Đầu tiên em bấm "Bắt đầu miễn phí" để tạo tài khoản. Em chỉ cần email và mật khẩu từ tám ký tự trở lên.
>
> Phần tài khoản dùng dịch vụ xác thực của Supabase, mật khẩu không lưu trong cơ sở dữ liệu của ứng dụng. Tạo xong, ứng dụng chuyển thẳng sang bước thiết lập hồ sơ.

---

## 3. Thiết lập hồ sơ ban đầu (~1 phút 30 giây)

### 3.1. Về bạn

**Thao tác:** nhập tên hiển thị, chọn **Tôi chưa biết trình độ**, bấm Tiếp.

**Lời nói:**
> Ở bước đầu, ứng dụng hỏi tên và trình độ hiện tại. Nếu đã biết mình ở mức A2 hay B1 thì có thể chọn luôn. Em chọn "Tôi chưa biết trình độ" để ứng dụng tự đánh giá qua một bài nói ngắn ở cuối phần thiết lập.

### 3.2. Mục tiêu

**Thao tác:** chọn 1–2 mục tiêu, ví dụ *Giao tiếp hằng ngày* và *Công việc*.

**Lời nói:**
> Tiếp theo là mục tiêu học. Ứng dụng có chín mục tiêu như giao tiếp hằng ngày, du lịch, công việc, phỏng vấn, du học… Em chọn giao tiếp hằng ngày và công việc. Mục tiêu này sẽ quyết định nội dung trong lộ trình em được đề xuất.

### 3.3. Nhịp học

**Thao tác:** chọn **15 phút** mỗi ngày, chọn 2 chủ đề yêu thích.

**Lời nói:**
> Em chọn mỗi ngày học 15 phút và vài chủ đề em quan tâm. Thời gian này được dùng để chia bài học mỗi ngày, để em không bị giao quá nhiều hay quá ít.

### 3.4. Bài kiểm tra nói nhanh 🎙 ×3

**Thao tác:**
1. Bấm **Kiểm tra nhanh**.
2. Ở mỗi câu: nghe AI đọc câu hỏi, bấm **Bắt đầu ghi âm**, trả lời 15–30 giây, bấm dừng, bấm **Gửi câu trả lời**.
3. Lặp lại đủ 3 câu.

**Lời nói (trước câu đầu):**
> Vì em chưa biết trình độ nên ứng dụng cho em làm bài kiểm tra nói nhanh gồm ba câu hỏi ngắn. Câu hỏi được đọc bằng giọng AI, em trả lời bằng giọng nói của mình.

**Lời nói (sau khi gửi câu đầu, nếu cần lấp):**
> Mỗi câu trả lời được tải lên và đưa vào hàng đợi xử lý. Một tiến trình chạy nền sẽ chuyển giọng nói thành văn bản, nên em có thể sang câu tiếp theo ngay mà không phải chờ.

**Mẹo:** trả lời đủ dài (2–3 câu). Trả lời quá ngắn thì AI có ít căn cứ để đánh giá.

### 3.5. Kết quả trình độ

**Thao tác:** chờ kết quả hiện ra (có thể cắt đoạn chờ), cuộn chậm qua phần nhận xét.

**Lời nói:**
> Sau khi em nộp đủ ba câu, AI đọc lại bản chép lời và ước lượng trình độ theo khung CEFR. Ở đây em được xếp mức… [đọc mức trên màn hình].
>
> Bên dưới là nhận xét và gợi ý học tiếp. Nhận xét chỉ dựa trên những gì em thực sự nói. Hệ thống có bước kiểm tra để AI không tự bịa ví dụ không có trong bài.

**Thao tác:** bấm **Bắt đầu học**.

---

## 4. Trang chủ (~30 giây)

**Thao tác:** di chuột qua các khối trên trang chủ.

**Lời nói:**
> Đây là trang chủ. Phía trên là điểm kinh nghiệm XP và chuỗi ngày học liên tiếp để tạo động lực. Khối "Hôm nay học gì?" cho em biết việc nên làm hôm nay. Bên dưới là lối vào các chức năng: luyện nói, từ vựng, IELTS và hội thoại với AI.

---

## 5. Tạo lộ trình học (~1 phút)

**Thao tác:**
1. Bấm **Tạo lộ trình**.
2. Kiểm tra lại mục tiêu, trình độ, số phút (đã điền sẵn từ hồ sơ).
3. Bấm **Xem lộ trình đề xuất**.
4. Cuộn qua danh sách các bước.
5. Bấm **Tạo lộ trình**.

**Lời nói:**
> Em vào phần lộ trình. Ứng dụng điền sẵn mục tiêu, trình độ và thời gian học từ hồ sơ của em.
>
> Bấm xem đề xuất, ứng dụng ghép các bước học phù hợp, thường từ ba đến mười bước. Mỗi bước gắn với một tình huống giao tiếp cụ thể như giới thiệu bản thân hay gọi đồ uống, và có ghi lý do vì sao bước đó được chọn.
>
> Việc chọn bước dựa trên quy tắc rõ ràng: đúng mục tiêu, đúng mức độ, bỏ qua phần em đã học rồi. Nhờ vậy lộ trình luôn giải thích được. Em xem trước thấy ổn thì bấm tạo.

---

## 6. Học một bước trong lộ trình (~2 phút)

**Thao tác:** trên trang lộ trình, mở bước hiện tại.

**Lời nói:**
> Mỗi bước gồm ba phần: từ vựng, ngữ pháp và luyện nói. Hoàn thành đủ ba phần thì bước được tính là xong và em được cộng thêm XP.

### 6.1. Từ vựng

**Thao tác:**
1. Bấm **Học từ vựng**, lướt qua danh sách từ.
2. Bấm **Luyện N từ này**.
3. Làm 3–4 câu trắc nghiệm.

**Lời nói:**
> Phần từ vựng có các từ của chủ đề, kèm nghĩa và ví dụ. Sau đó em làm câu hỏi nhanh: có câu nhìn nghĩa chọn từ, có câu nghe phát âm rồi chọn từ đúng. Câu nào sai sẽ được đưa lại cuối lượt cho đến khi em làm đúng hết.

### 6.2. Ngữ pháp

**Thao tác:** mở bài ngữ pháp, cuộn chậm, bấm **Mình đã học xong**.

**Lời nói:**
> Phần ngữ pháp là một bài ngắn: cấu trúc câu, ví dụ có dịch nghĩa và các lỗi hay gặp. Đọc xong em bấm "Mình đã học xong" để ghi nhận.

### 6.3. Luyện nói 🎙

**Thao tác:** bấm **Luyện nói**, trả lời 1 câu, gửi.

**Lời nói:**
> Cuối cùng là bài luyện nói theo đúng chủ đề của bước. Bài này được chấm ngầm phía sau. Khi có kết quả, lộ trình tự đánh dấu hoàn thành. Nếu AI phát hiện em hay mắc một loại lỗi qua nhiều bài, lộ trình sẽ gợi ý ôn lại đúng phần đó.

**Mẹo:** không cần chờ kết quả ở đây, phần kết quả sẽ xem ở mục 9.

---

## 7. Luyện phát âm từ (~1 phút) 🎙

**Thao tác:**
1. Vào **Từ vựng**, chọn một chủ đề.
2. Bấm **Chỉ luyện phát âm**.
3. Bấm **Nghe phát âm mẫu**.
4. Bấm ghi âm, đọc từ, dừng.
5. Xem kết quả, bấm vào từng âm.

**Lời nói:**
> Ngoài lộ trình, em có thể luyện riêng phát âm. Mỗi từ có phiên âm IPA và giọng đọc mẫu.
>
> Em đọc thử. Phần chấm phát âm dùng Azure Speech, phân tích tới từng âm tiết và từng âm. Âm nào chưa chuẩn được tô màu, nên em biết chính xác cần sửa chỗ nào thay vì chỉ nhìn một con số. Những từ phát âm chưa tốt sẽ được gom lại để luyện lại sau.

---

## 8. Hội thoại với AI (~2 phút) 🎙 ×3

**Thao tác:**
1. Vào **Hội thoại**, chọn một tình huống, ví dụ gọi đồ uống ở quán cà phê.
2. Đọc mô tả vai trò và mục tiêu, bấm **Bắt đầu hội thoại**.
3. Nói ít nhất **3 lượt**: bấm nút micro, nói, bấm dừng để gửi, nghe AI trả lời.
4. Bấm **Kết thúc**.
5. Chờ phần **Nhận xét chung**, cuộn qua.

**Lời nói (khi chọn tình huống):**
> Đây là phần em thấy thú vị nhất: hội thoại theo tình huống. Mỗi tình huống có vai trò, bối cảnh và các mục tiêu giao tiếp. Ví dụ ở quán cà phê, em cần gọi món, hỏi giá và thanh toán.

**Lời nói (trong lúc hội thoại):**
> AI đóng vai nhân viên quán và trả lời bằng giọng nói. Mỗi lượt em nói được chuyển thành văn bản trước, rồi AI mới dựa vào lịch sử trò chuyện để đáp lại. Các mục tiêu em đã hoàn thành được đánh dấu dần ở bên cạnh.

**Lời nói (sau khi kết thúc):**
> Kết thúc phiên, em nhận được nhận xét về cách tổ chức ý, từ vựng, ngữ pháp và khả năng tương tác, kèm gợi ý cách nói tự nhiên hơn cho chính những câu em vừa nói.

**Mẹo:** phải có ít nhất 3 lượt nói thì mới có nhận xét.

---

## 9. Kết quả bài luyện nói (~1 phút)

**Thao tác:** vào **Lịch sử**, mở bài luyện nói ở mục 6.3 (lúc này đã chấm xong), cuộn chậm.

**Lời nói:**
> Quay lại bài luyện nói lúc nãy, giờ đã có kết quả. Ở trên là nhận xét tổng quan. Bên dưới là nhận xét theo từng tiêu chí: độ trôi chảy và mạch lạc, từ vựng, ngữ pháp. Mỗi tiêu chí có ví dụ trích nguyên văn câu em đã nói, kèm câu sửa.
>
> Em có thể nghe lại bản ghi của mình và xem bản chép lời. Với bài tiếng Anh tổng quát, ứng dụng không chấm band IELTS, vì mục đích ở đây là giao tiếp chứ không phải thi.

---

## 10. Luyện thi IELTS Speaking (~1 phút) 🎙

**Thao tác:**
1. Vào **IELTS**, bấm **Bắt đầu phiên luyện**.
2. Trả lời 1 câu Part 1.
3. Nếu muốn, bấm sang Part 2 để cho thấy cue card.
4. Mở sẵn một bài IELTS đã chấm trước đó để cho xem kết quả.

**Lời nói:**
> Với người cần thi IELTS, ứng dụng mô phỏng đúng cấu trúc đề thi: hai câu Part 1, một cue card Part 2 có thời gian chuẩn bị, và hai câu Part 3 liên quan.
>
> Kết quả gồm band điểm ước lượng và nhận xét theo tiêu chí của IELTS. Điểm này chỉ để tham khảo khi tự luyện, không thay thế điểm thi chính thức.

**Mẹo:** nên làm sẵn một phiên IELTS đầy đủ trước khi quay để có kết quả mở ra ngay.

---

## 11. Hồ sơ, lịch sử, bảng xếp hạng (~45 giây)

**Thao tác:** mở **Hồ sơ**, cuộn qua mức kỹ năng; mở **Lịch sử**; mở **Bảng xếp hạng**.

**Lời nói:**
> Trang hồ sơ cho thấy trình độ ước lượng của từng kỹ năng, tổng hợp từ các bài em đã làm gần đây. Kỹ năng chưa đủ dữ liệu thì ghi là chưa đánh giá, không tự cho điểm thấp.
>
> Trang lịch sử lưu lại mọi phiên luyện nói và hội thoại để em xem lại bất cứ lúc nào. Còn bảng xếp hạng tuần tính theo XP, giúp em có thêm động lực học đều mỗi ngày.

---

## 12. (Tùy chọn) Khu quản trị (~1 phút)

**Thao tác:** đăng xuất, đăng nhập tài khoản admin, vào `/admin`, lướt qua: Tổng quan → Câu hỏi → Từ vựng → Người học → Nhật ký.

**Lời nói:**
> Ngoài người học, hệ thống có khu quản trị cho admin. Admin quản lý ngân hàng câu hỏi, chủ đề, kho từ vựng và bài ngữ pháp, có thể nhập dữ liệu hàng loạt từ tệp CSV với bước xem trước.
>
> Admin cũng có thể khóa tài khoản vi phạm và theo dõi các tác vụ xử lý bị lỗi. Mọi thao tác đều được ghi vào nhật ký. Admin không được xem bản ghi âm riêng tư của người học.

---

## 13. Kết thúc (~20 giây)

**Thao tác:** quay về trang chủ.

**Lời nói:**
> Tóm lại, ứng dụng giúp người học luyện nói mỗi ngày với phản hồi cụ thể từ AI, có lộ trình riêng theo mục tiêu và theo dõi được tiến bộ của mình.
>
> Phần demo của em đến đây là kết thúc. Em xin cảm ơn thầy cô và các bạn đã theo dõi.

---

## Gợi ý câu trả lời tiếng Anh

Dùng khi bị khựng. Nói chậm, rõ, đủ 2–3 câu.

- **Giới thiệu bản thân:** *My name is Minh Anh. I'm a final-year student majoring in software engineering. In my free time, I like reading and playing badminton.*
- **Cuối tuần / sở thích:** *I usually spend my weekends with my family. We often go to the park or cook together. It's a great way to relax after a busy week.*
- **Công việc / học tập:** *I'm working on my graduation project. It's an app that helps people practise speaking English with AI.*
- **Quán cà phê (hội thoại):**
  - *Hi, can I get an iced latte, please?*
  - *How much is it?*
  - *Can I pay by card?*
- **IELTS Part 1:** *I live in Hanoi. It's a busy city, but I love the food and the old streets. I've lived there for about four years.*
