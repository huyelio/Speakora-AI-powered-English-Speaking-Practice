# ĐẶC TẢ CHỨC NĂNG — TRANG LỘ TRÌNH HỌC

**Phiên bản:** 1.1 — thu hẹp phạm vi đúng một tính năng  
**Ngày:** 05/11/2026  
**Phạm vi:** Trang **Lộ trình học** của hệ thống luyện nói tiếng Anh với AI  
**Đối tượng:** FE, BE, QA, người phụ trách nội dung, Codex  
**Trạng thái:** Đặc tả đề xuất để triển khai; cần audit repo để ánh xạ tên bảng/API thực tế.

> **Quan trọng:** Đây KHÔNG phải đặc tả lại toàn bộ hệ thống, không thay thế SRS chung. Các chức năng đăng nhập, onboarding/Quick Check, flashcard, luyện phát âm, luyện nói chủ đề, AI hội thoại, đánh giá AI và lịch sử **là các module độc lập**. Trang Lộ trình học chỉ **đọc dữ liệu, giới thiệu hoạt động, điều hướng và ghi nhận tiến độ liên quan đến lộ trình**. Nếu module nguồn chưa có chức năng tương ứng, phải hiện trạng thái chưa hỗ trợ hoặc dùng phương án nội dung nhẹ nêu trong tài liệu; không âm thầm mở rộng thành dự án LMS mới.

---

## 1. Mục tiêu và ranh giới

### 1.1 Người học đến trang này để làm gì?

1. Biết **nên học/luyện nội dung gì tiếp theo**, thay vì tự tìm chủ đề.
2. Nhìn thấy **lộ trình có thứ tự** phù hợp với mục tiêu giao tiếp, mức học tham chiếu và quỹ thời gian.
3. Với mỗi bước, biết cần chuẩn bị **từ vựng, mẫu câu/ngữ pháp, phát âm**, rồi thực hành nói như thế nào.
4. Thấy **hôm nay nên làm gì**, phần nào đã làm, phần nào chưa làm, bài nào nên luyện lại.
5. Từ lộ trình mở đúng trang luyện tập hiện có; khi quay lại, tiến độ được đồng bộ.
6. Có thể thay đổi mục tiêu/quỹ thời gian và tạo lại các bước **chưa học**, không xóa lịch sử đã làm.

**Mục tiêu của trang:** tổ chức và điều phối trải nghiệm học tập. **Không phải:** chấm lại bài nói, tự kết luận CEFR, hay tự tạo một kho học liệu/đề thi đầy đủ.

### 1.2 Trong phạm vi MVP

- Màn hình thiết lập lộ trình lần đầu.
- Sinh đề xuất lộ trình **dựa trên quy tắc**, từ danh mục bước học đã biên soạn.
- Màn tổng quan: mục tiêu, mức nội dung, tiến độ, bước hiện tại, các bước sắp tới, bài cần ôn.
- Chi tiết bước: mục tiêu giao tiếp, **preview từ vựng và mẫu câu/ngữ pháp ngắn**, các hoạt động liên quan (flashcard, phát âm, luyện nói theo chủ đề; AI hội thoại nếu có scenario phù hợp).
- Khối **Hôm nay học gì?** với danh sách 2–4 việc, ưu tiên ôn → tiếp tục → mới, tùy quỹ thời gian.
- Ghi nhận trạng thái từng hoạt động và bước; liên kết kết quả luyện nói đã xử lý với đúng hoạt động được giao.
- Gợi ý luyện lại **dựa trên lỗi/nhãn hiện có**, chỉ khi khớp với nội dung trong danh mục.
- Thay đổi cài đặt và cập nhật lộ trình chưa học.
- Các trạng thái trống, thiếu nội dung, đang chấm, lỗi xử lý, học tự do.

### 1.3 Ngoài phạm vi MVP của **trang này**

- Xây mới Quick Check v2, chuẩn hóa chấm 0–3, grader/rubric mới, hệ thống cấp CEFR.
- Xây mới hệ thống flashcard, phát âm, luyện nói, hội thoại AI hoặc CMS lớn.
- Tạo đề thi IELTS/TOEIC, quy đổi band/điểm thi.
- Hệ thống bài tập ngữ pháp có chấm tự động, SRS hoàn chỉnh, gamification/thông báo nhắc lịch phức tạp.
- Kiểm tra vượt bước, cổng thi cuối chặng, chứng nhận thành thạo hoặc thuật toán ML thích ứng.
- Lịch học cứng đặt sẵn nhiều tuần, bắt buộc học đúng ngày/giờ.

### 1.4 Mục tiêu demo khả thi

Một người học có mục tiêu **Giao tiếp hằng ngày**, mức nội dung **A1**, học **15 phút/ngày**: mở trang → nhận lộ trình → xem bước *Giới thiệu bản thân* → học từ và mẫu câu ngắn → mở luyện phát âm có sẵn → mở bài luyện nói → quay lại thấy hoạt động đã thực hiện, kết quả chờ chấm/đã có → ngày sau có bước tiếp theo và gợi ý ôn nếu có lỗi phù hợp.

**Phạm vi nội dung khuyến nghị:** phát hành một nhánh **Giao tiếp hằng ngày A1** có ít nhất 5–6 bước đầy đủ dữ liệu trước; thêm Du lịch/A2 khi đội nội dung và các module nguồn đã sẵn sàng. Các cấp/mục tiêu khác trong hồ sơ không bị xóa nhưng không được giả vờ có lộ trình nếu thiếu bài thực tế.

---

## 2. Các module hiện có mà trang Lộ trình tích hợp

| Module ngoài phạm vi trang | Trang Lộ trình cần gì từ module đó | Hành vi khi không có |
|---|---|---|
| Supabase Auth / User Profile | `userId`, trình độ tự khai báo, mục tiêu học (nếu có) | Yêu cầu đăng nhập hoặc cho người học bổ sung thông tin thiết lập |
| Onboarding / Quick Check | Kết quả mức ước lượng **nếu hiện có và hợp lệ**, ngày đánh giá | Dùng trình độ tự khai báo; ghi rõ `self_declared` thay vì nhận là đã đánh giá |
| Kho chủ đề / bài luyện nói | ID nội dung, mức, trạng thái publish, URL mở bài, kết quả attempt | Bỏ bước chưa có bài luyện hợp lệ khỏi catalog; báo thiếu nội dung |
| Flashcard / từ vựng | Có thể mở bộ từ có sẵn bằng ID/URL | Hiển thị danh sách từ xem nhanh ngay tại chi tiết bước |
| Luyện phát âm từ | Có thể mở từ/cụm từ phù hợp đã hỗ trợ | Chỉ hiển thị ví dụ, không tạo link giả |
| Hội thoại AI | Chỉ liên kết scenario **đã thực sự triển khai**, nếu phù hợp | Không hiện hoạt động hội thoại |
| Đánh giá bài nói (worker + AI) | Trạng thái chấm và các feedback/tag đã lưu | Hiển thị chờ/lỗi; không tự chấm hoặc tự hoàn thành thay bộ chấm |
| Lịch sử luyện tập | Tra attempt hợp lệ theo user + nội dung nguồn | Không kết luận đã thực hành nếu không có attempt hợp lệ |

**Không khẳng định tên API, schema hay mức độ hoàn thiện của module nguồn trước khi dev kiểm tra repository.** Các adapter sau audit phải được ánh xạ vào hợp đồng trang ở mục 9.

---

## 3. Khái niệm nghiệp vụ dùng RIÊNG cho trang

| Khái niệm | Ý nghĩa | Quy tắc |
|---|---|---|
| `RoadmapCatalogUnit` | Một **bước học được biên soạn** trong danh mục chung | Có mục tiêu giao tiếp, mức nội dung, thứ tự/tiên quyết và danh sách hoạt động |
| `RoadmapActivity` | Một việc nhỏ trong bước học | `VOCAB`, `GRAMMAR_TIP`, `PRONUNCIATION`, `SPEAKING`, `ROLEPLAY` (tùy có sẵn) |
| `LearnerRoadmap` | Lộ trình đang sử dụng của một người học | Mỗi user tối đa một bản `ACTIVE`; không cần LearningPathTemplate riêng |
| `LearnerRoadmapStep` | Bước được chọn cho người học | Tham chiếu `catalogUnitId`, thứ tự, lý do, trạng thái |
| `RoadmapActivityProgress` | Tiến độ thực hiện một hoạt động | Khác hoàn toàn kết luận về năng lực |
| `TodayPlan` | Danh sách việc gợi ý trên giao diện cho ngày hiện tại | Được tính từ tiến độ; không phải hệ thống đặt lịch cứng |
| `ReviewSuggestion` | Gợi ý luyện lại một nội dung | Có nguồn từ feedback/tag hợp lệ, không phải điểm số năng lực |

### 3.1 Phân biệt ba khái niệm quan trọng

- **Đã xem/đã học kiến thức:** học viên xem xong thẻ từ hoặc phần mẫu câu, hay đánh dấu đã đọc. Đây là tín hiệu *tham gia học*, không phải kết luận nhớ/biết dùng.
- **Đã thực hiện luyện nói:** có attempt hợp lệ của đúng bài nói liên kết với bước. Nếu AI chưa chấm xong, hiển thị **Đang đánh giá**.
- **Đạt mục tiêu giao tiếp:** chỉ được dùng khi module đánh giá cung cấp **kết quả đạt có cấu trúc và đã kiểm chứng**. MVP **không tự suy 'đạt'** từ nhận xét định tính, số lần nói hoặc việc xem hết các thẻ.

**Quyết định MVP:** trạng thái `COMPLETED` của bước trên trang có nghĩa **"Đã hoàn thành các hoạt động bắt buộc của bước"**, KHÔNG có nghĩa đạt trình độ CEFR hay đã thành thạo mục tiêu. Trong UI ghi **"Hoàn thành bước học"**, tránh ghi **"Đạt A1"**, **"Thông thạo"**.

### 3.2 Cấu trúc một bước học (không tạo LMS mới)

Ví dụ `UNIT_A1_INTRO` — *Giới thiệu bản thân*:

| Thứ tự | Hoạt động | Dữ liệu/điểm mở | Bắt buộc? | Điều kiện tính đã thực hiện |
|---|---|---|---|---|
| 1 | VOCAB | 5–8 từ/cụm từ gợi ý; nếu có bộ flashcard, liên kết sang đó | **Có** | Người học xác nhận đã học hoặc sự kiện hoàn thành từ module nguồn |
| 2 | GRAMMAR_TIP | 2–3 mẫu câu + ví dụ (hiển thị trực tiếp ở trang chi tiết) | **Có** | Người học bấm **Đã học** |
| 3 | PRONUNCIATION | 2–4 từ trọng tâm, link sang chức năng phát âm hiện có | Không | Event luyện phát âm có sẵn; nếu thiếu event, chỉ điều hướng, không tự nhận hoàn thành |
| 4 | SPEAKING | Topic/bài nói cụ thể đã tồn tại; nhiệm vụ giới thiệu tên, nơi ở, sở thích | **Có** | Có attempt ghi nhận hợp lệ, cùng ID bài, thuộc user; chờ chấm riêng |
| 5 | ROLEPLAY | Chỉ nếu có tình huống AI tương ứng | Không | Event hoàn thành scenario nếu hệ thống hỗ trợ |

Các số lượng trên là **dữ liệu biên soạn mẫu**, không phải giới hạn cứng. Bước MVP cần có tối thiểu **VOCAB, GRAMMAR_TIP và SPEAKING** với dữ liệu thật; thiếu một trong ba thì không publish cho lộ trình. Đây là cấu trúc bài học ngắn gọn, **không phải** một module LMS mới. Người học vẫn có thể mở bài nói trước khi đánh dấu đã học kiến thức; nhưng bước chỉ được tính `COMPLETED` khi ba hoạt động bắt buộc đều đã thực hiện. Việc bấm **Đã học** không chứng nhận thành thạo từ vựng/ngữ pháp.

**Vì sao không làm mới cả hệ thống học từ/ngữ pháp?** Vì mục tiêu của trang này là **đề xuất thứ tự và liên kết các tài nguyên đang có**. `GRAMMAR_TIP` là văn bản/JSON nhỏ gắn với bước, không phải module grammar quiz riêng; từ vựng phát âm ưu tiên tái sử dụng chức năng hiện hữu.

---

## 4. Trang và hành vi giao diện

Chỉ có **một mục điều hướng chính: “Lộ trình học”**. Các phần dưới là trạng thái/màn con của mục này, không phải các phân hệ sản phẩm mới.

### R01 — Thiết lập lộ trình lần đầu (`/learning-path/setup`, route minh họa)

Hiển thị khi user chưa có lộ trình ACTIVE.

**Thông tin hiển thị/đầu vào:**

1. Mức nội dung khởi đầu: tự khai báo hoặc mức ước lượng từ Quick Check nếu có. Nếu không rõ, cho chọn **Mới bắt đầu** (gợi ý A1); không bắt buộc đi làm placement mới.
2. Mục tiêu chính: chọn một mục tiêu **có nội dung roadmap được publish**; các mục tiêu khác được giữ trong hồ sơ nhưng không tạo lựa chọn giả.
3. Quỹ thời gian: 10 / 15 / 20 / 30 phút/ngày (có thể thay đổi sau).
4. Xác nhận: **Tạo lộ trình**.

**Kết quả:** hiển thị preview khoảng 3–5 bước đầu; kèm nhãn mức nội dung tham chiếu và lưu ý lộ trình có thể thay đổi sau khi học. Chỉ khi người học xác nhận mới đánh dấu lộ trình `ACTIVE`.

**Thiếu nội dung:** hiển thị rõ *“Chưa có đủ bài học cho mục tiêu và mức này”*; cho đổi lựa chọn hoặc mở luyện tập tự do. Không hạ nhãn C1 xuống A1/B2 một cách âm thầm.

### R02 — Tổng quan Lộ trình (`/learning-path`)

Khối thông tin theo thứ tự ưu tiên:

1. **Đầu trang:** mục tiêu, mức nội dung đang học (không khẳng định CEFR thật), thời lượng/ngày, nút **Điều chỉnh**.
2. **Hôm nay học gì?**: 2–4 hoạt động đề xuất, ước lượng tổng phút, nút **Tiếp tục học**.
3. **Bước đang học:** tên, mục tiêu giao tiếp, trạng thái, ước lượng việc còn lại, CTA xem chi tiết.
4. **Lộ trình:** các bước theo thứ tự `Chưa bắt đầu / Đang học / Hoàn thành bước học / Cần ôn`; cho mở xem mọi bước publish.
5. **Ôn tập đề xuất:** chỉ hiện khi có review suggestion hợp lệ.
6. **Tiến độ:** `số bước đã hoàn thành hoạt động bắt buộc / tổng số bước`, số lần thực hành; **không** ghi tăng CEFR dựa trên %.

### R03 — Chi tiết một bước (`/learning-path/steps/{id}`)

- Tiêu đề + mô tả mục tiêu giao tiếp (ví dụ: “Có thể tự giới thiệu bằng các câu đơn giản”). Đây là **mục tiêu bài**, không phải cam kết đã đạt sau một lần nói.
- Tóm tắt từ vựng; cấu trúc/mẫu câu; danh sách hoạt động theo thứ tự đề xuất.
- Mỗi hoạt động có tên, thời lượng dự kiến, trạng thái, nút **Học/Xem/Luyện**. Hoạt động `SPEAKING` điều hướng đúng bài luyện nguồn.
- Nút **Xem phản hồi** khi attempt đã có feedback; **Luyện lại** khi người học muốn.
- Đang chấm: trạng thái đang xử lý; cho chuyển sang học nội dung khác, không khẳng định đã hoàn thành khi chưa có kết quả xử lý hợp lệ. Nếu VOCAB/GRAMMAR_TIP chưa đánh dấu đã học thì bước cũng chưa hoàn thành dù đã nộp nói.
- Trường hợp module không có điểm nhận diện completion: dùng nút **Đã xem/Đã học** chỉ cho phần kiến thức nhẹ; không dùng nút tự xác nhận để đánh dấu SPEAKING đã thực hiện.

### R04 — Điều chỉnh (`/learning-path/settings`)

- Chỉnh mục tiêu trong tập có nội dung roadmap, mức nội dung được chọn và thời lượng/ngày.
- Hiển thị preview các bước sẽ thay đổi trước khi xác nhận.
- Khi xác nhận: **giữ nguyên lịch sử attempt và hoạt động đã thực hiện**; chỉ tính lại danh sách bước chưa làm hoặc đang làm theo quy tắc mục 6.
- Không đổi `estimated_cefr` trong hồ sơ từ trang này; chỉnh mức nội dung roadmap không phải cập nhật đánh giá năng lực.

### R05 — Các trạng thái hệ thống

- `EMPTY`: chưa thiết lập, CTA tạo lộ trình.
- `NO_CONTENT`: thiếu bài ở mục tiêu/mức yêu cầu, CTA chọn lại hoặc luyện tự do.
- `READY`: có bước tiếp theo.
- `PROCESSING`: có bài nói đang được chấm; hiển thị tiến trình tổng quát, không giả thời điểm hoàn tất.
- `ERROR`: không lấy được dữ liệu; cho thử tải lại, không mất tiến độ.
- `ALL_STEPS_DONE`: hoàn thành các bước được phát hành; gợi ý luyện lại/tự do, không tự tăng CEFR.

### 4.1 Wireframe chữ — trang tổng quan

```text
┌──────────────────── LỘ TRÌNH HỌC ────────────────────┐
│ Giao tiếp hằng ngày · Nội dung A1 · 15 phút/ngày    │
│                                   [Điều chỉnh]      │
├─────────────────────────────────────────────────────┤
│ HÔM NAY NÊN HỌC GÌ?                      12–15 phút  │
│ [1] Ôn 3 từ phát âm chưa tốt             3 phút      │
│ [2] Mẫu câu giới thiệu bản thân          2 phút      │
│ [3] Nói: Giới thiệu bản thân             7 phút      │
│                                   [Tiếp tục học]    │
├─────────────────────────────────────────────────────┤
│ BƯỚC ĐANG HỌC                                       │
│ 01. Giới thiệu bản thân                  Đang học    │
│ [Từ vựng] [Mẫu câu] [Phát âm] [Nói]                 │
├─────────────────────────────────────────────────────┤
│ LỘ TRÌNH: 1/6 bước hoàn thành hoạt động bắt buộc    │
│  ✓ Chào hỏi cơ bản                                   │
│  → Giới thiệu bản thân                               │
│  ○ Nói về gia đình                                  │
│  ○ Thói quen hằng ngày                              │
│  ...                                                │
└─────────────────────────────────────────────────────┘
```

*Các tên bài và phút trong wireframe chỉ để minh họa; chỉ hiển thị nội dung tồn tại trong catalog đã publish.*

---

## 5. Luồng nghiệp vụ trong ranh giới trang

### UC-L01 — Tạo lộ trình

**Actor:** Học viên. **Điều kiện:** đăng nhập, chưa có lộ trình ACTIVE hoặc đang tạo bản mới theo yêu cầu.

1. Mở trang → đọc hồ sơ và mức năng lực **nếu có**.
2. Chọn mục tiêu, mức nội dung và thời lượng.
3. BE đọc các bước đã publish, lọc theo mục tiêu + mức và sắp xếp theo tiên quyết.
4. Hiển thị **preview** và lý do chọn từng bước; không lưu ACTIVE khi mới xem preview.
5. Học viên xác nhận → lưu lộ trình và các bước; mở trang tổng quan.
6. Không đủ nội dung → trả `NO_CONTENT`, nêu lựa chọn thay thế có thực, không tự bịa bài.

### UC-L02 — Xem kế hoạch hôm nay

1. Học viên mở tổng quan; BE lấy bước đang học, các review suggestion hợp lệ, quỹ thời gian.
2. Sinh danh sách công việc ngắn từ những bước đã gán, không tạo nội dung mới bằng LLM.
3. Ưu tiên review có nguồn → phần đang học → bước mới.
4. Một hoạt động luyện nói không bị cắt đôi; nếu thời lượng không đủ, báo có thể vượt dự kiến hoặc để sang buổi khác.
5. Mở lại trang trong ngày với trạng thái không đổi → trả cùng danh sách; khi có completion/feedback mới thì tính lại phần **chưa hoàn thành**, giữ lịch sử phần đã làm.

### UC-L03 — Thực hiện hoạt động từ lộ trình

1. Học viên bấm **Luyện** trên một hoạt động.
2. Trang mở module nguồn bằng ID của tài nguyên và mang theo `roadmapStepId`, `roadmapActivityId` làm ngữ cảnh (chỉ khi tích hợp hỗ trợ; không tin query param client là bằng chứng).
3. Module nguồn lưu completion/attempt theo cơ chế sẵn có.
4. Người học quay lại trang → BE kiểm tra kết quả nguồn thuộc user, đúng resource và hợp lệ → ghi nhận tiến độ tương ứng.
5. Nếu bài nói chờ xử lý, hiển thị `PROCESSING`; không tự đánh dấu đã thực hiện cho tới khi có attempt đủ điều kiện.
6. Bước chuyển `COMPLETED` khi **tất cả hoạt động được đánh dấu `required=true`** đã thực hiện; MVP bắt buộc có `VOCAB`, `GRAMMAR_TIP`, `SPEAKING`. Người học có thể thực hành nói trước, nhưng bước chưa hoàn thành nếu thiếu phần kiến thức bắt buộc.

### UC-L04 — Nhận gợi ý ôn

1. Sau khi attempt đã có feedback hợp lệ, hệ thống đọc các nhãn lỗi **đang có** (`recommendation_tags` hoặc tương đương).
2. Chỉ tạo đề xuất khi nhãn lỗi có ánh xạ cấu hình tới một hoạt động/bước đang publish.
3. Trang hiển thị *“Nên luyện lại…”*, liên kết tới nguồn bài/hoạt động, kèm lý do và tham chiếu feedback.
4. **Không** dùng một lỗi đơn lẻ để tự kết luận yếu kỹ năng hoặc tăng/giảm CEFR; không tạo bài ôn ngữ pháp riêng nếu hệ thống chỉ có nhãn `language` chung.
5. Người học có thể luyện lại; gợi ý không khóa bước tiếp theo.

### UC-L05 — Cập nhật lộ trình

1. Học viên thay đổi mục tiêu/mức nội dung học/quỹ thời gian và xem preview.
2. Xác nhận → BE giữ attempt và completion đã ghi, xếp lại **những bước chưa hoàn thành**.
3. Các bước đã hoàn thành vẫn xem được trong lịch sử; không sao chép attempt thành bản ghi mới.
4. Lưu `revision` để xử lý FE đang xem dữ liệu cũ hoặc hai thiết bị cùng cập nhật.

---

## 6. Quy tắc chọn bài và kế hoạch ngày (thuật toán MVP)

### 6.1 Đầu vào

- `goalCode`: một mục tiêu roadmap được hỗ trợ, từ lựa chọn người học.
- `contentLevel`: A1/A2/... **là mức nội dung được chọn**, không tự xem là chứng nhận năng lực.
- `minutesPerDay`: một trong 10/15/20/30; hiển thị thời lượng **ước tính**.
- `catalogUnits`: dữ liệu cấu hình/biên soạn đã publish, có các ID module nguồn.
- `completedActivityIds`, `completedUnitIds`: tiến độ đã lưu.
- `reviewCandidates`: nguồn feedback và nhãn đã ánh xạ (nếu có).

### 6.2 Quy tắc tạo lộ trình

| Mã | Quy tắc |
|---|---|
| LP-01 | Chỉ chọn `RoadmapCatalogUnit` đã `PUBLISHED` và có **SPEAKING source** có thể mở được. |
| LP-02 | Mức nội dung phải trùng `contentLevel` đã chọn. Không âm thầm lấy bài ở mức cao rồi gắn nhãn thấp. |
| LP-03 | Ưu tiên đơn vị phù hợp `goalCode`; đơn vị CORE dùng chung được phép nếu đã biên soạn phù hợp. |
| LP-04 | Thực hiện sắp xếp theo thứ tự/quan hệ tiên quyết do nội dung định nghĩa; không sinh vòng phụ thuộc. |
| LP-05 | Bước đã hoàn thành giữ lịch sử; trong danh sách đề xuất mới chỉ còn bước chưa hoàn thành (có thể hiển thị bước đã hoàn thành ở cuối danh sách). |
| LP-06 | Dùng `unitId` làm tie-break để kết quả ổn định; lưu `selectionReason`: `GOAL_MATCH`, `CORE_FOUNDATION`, `CONTINUE`, `REVIEW`. |
| LP-07 | Nếu kho chưa đủ bước để tạo một lộ trình có ý nghĩa (đề xuất **ít nhất 3 bước**), báo `NO_CONTENT`/`LIMITED_CONTENT`, không tạo chuỗi giả. |
| LP-08 | Lộ trình không tự đổi `contentLevel` theo lượt nói, XP, streak hoặc % hoàn thành. |
| LP-09 | Kiến thức tiên quyết giúp sắp xếp đề xuất; **không khóa cứng** quyền mở bài khác trong MVP. |

**Giả mã:**

```text
buildRoadmap(user, goal, contentLevel):
  units = catalog.filter(published && hasValidSpeakingSource)
  units = units.filter(level == contentLevel && (goal == selected || goal == CORE))
  units = topologicalSort(units, prerequisites, orderIndex, unitId)
  units = deduplicate(units)
  if units.length < 3:
    return NO_CONTENT / LIMITED_CONTENT with available choices
  preserve user completions by stable unitId and activityId
  return steps with orderIndex and selectionReason
```

### 6.3 Quy tắc chọn việc hôm nay

| Ưu tiên | Nguồn | Hạn chế |
|---|---|---|
| 1 | Review suggestion đã có nguồn feedback rõ | Tối đa **1 việc review** trên danh sách hôm nay trong MVP |
| 2 | Hoạt động chưa làm thuộc bước `IN_PROGRESS` | Ưu tiên hoạt động được biên soạn theo thứ tự |
| 3 | Hoạt động của bước tiếp theo | Ưu tiên 1–2 việc kiến thức + 1 việc luyện nói khi phù hợp ngân sách |

- Tối đa **4 hoạt động gợi ý** mỗi lần, nhằm giữ UI gọn.
- Thời lượng tổng <= `minutesPerDay` nếu có thể; hoạt động SPEAKING lớn hơn phần ngân sách còn lại thì **không cắt**; chuyển phiên sau hoặc cho người học chủ động tiếp tục vượt dự kiến.
- Không đặt số ngày cố định cho từng bước; một bước có thể học nhiều buổi hoặc hoàn thành trong một buổi.
- Khi mở lại trong cùng ngày, giao diện giữ những mục đã làm và cập nhật các mục chưa làm; một lần GET không tự ghi thành hoàn thành.
- Chỉ hiển thị từ vựng/ngữ pháp/phát âm **nếu có dữ liệu nguồn tương ứng**; không tạo nội dung giả bằng AI trong bước lập kế hoạch.

---

## 7. Trạng thái tiến độ và sự kiện

### 7.1 Lộ trình cá nhân

- `DRAFT`: preview, chưa bắt đầu.
- `ACTIVE`: đang dùng; một user tối đa một bản ACTIVE.
- `ARCHIVED`: bản cũ sau khi người học đổi mục tiêu hoặc dừng sử dụng.

**MVP không cần cổng chuyển chặng hoặc state PAUSED phức tạp.**

### 7.2 Hoạt động

- `NOT_STARTED` → `DONE` cho kiến thức nhẹ (`VOCAB`, `GRAMMAR_TIP`), khi người học chủ động xác nhận hoặc module nguồn báo completion.
- `NOT_STARTED` → `IN_PROGRESS` → `DONE` cho hoạt động có sự kiện nguồn đáng tin cậy (`PRONUNCIATION`, `SPEAKING`, `ROLEPLAY`).
- Với SPEAKING có trạng thái hiển thị phụ: `WAITING_ASSESSMENT`, `ASSESSMENT_AVAILABLE`, `ASSESSMENT_FAILED`; các trạng thái này đến từ **module chấm hiện có**.
- Nếu có attempt hợp lệ nhưng chưa có feedback và module nguồn đã xác nhận nộp thành công, hiển thị **Đã nộp, đang đánh giá**, không gán `DONE` cho đến khi đã có tín hiệu xử lý hợp lệ.
- Retry lỗi AI không tạo hoạt động hoàn thành trùng; người học có thể thực hiện attempt mới khi cần.

### 7.3 Bước lộ trình

- `NOT_STARTED`: chưa có hoạt động bắt đầu.
- `IN_PROGRESS`: đã có ít nhất một hoạt động bắt đầu hoặc hoàn thành, nhưng chưa hoàn thành mọi hoạt động bắt buộc.
- `COMPLETED`: tất cả hoạt động bắt buộc `DONE` (mặc định ít nhất một SPEAKING). **Chỉ mang nghĩa hoàn thành bước học.**
- `REVIEW_SUGGESTED`: có feedback gợi ý luyện lại; **không xóa cờ từng hoàn thành**. Nếu muốn đơn giản DB, lưu review flag riêng và tính trạng thái hiển thị, không chuyển `COMPLETED` ngược lại.

### 7.4 Sự kiện quan trọng

```text
RoadmapConfirmed(userId, roadmapId)
ActivityViewedOrAcknowledged(userId, activityId)    # chỉ cho input nhẹ
ExistingPracticeAttemptCompleted(userId, sourceId, attemptId)
ExistingAssessmentAvailable(userId, attemptId, feedbackId)
RoadmapSettingsChanged(userId, roadmapId, revision)
```

**Bất biến:**

1. Cùng `(userId, activityId, sourceAttemptId)` chỉ được áp dụng **một lần**.
2. Event trùng hoặc worker retry không tăng tiến độ lần hai.
3. Không tin `userId`, `sourceAttemptId`, `status` do client tự khai nếu chưa đối chiếu Auth và bảng nguồn.
4. Hoạt động đã hoàn thành không bị hủy khi refresh, điều chỉnh mục tiêu hoặc chấm lại cùng attempt.
5. Không có dữ liệu nguồn → không đánh dấu SPEAKING/PRONUNCIATION đã thực hiện bằng nút tùy ý.
6. Attempt có feedback nhưng **không khớp ID nội dung** của bước → không tự hoàn thành bước đó.

---

## 8. Dữ liệu cần cho riêng trang Lộ trình học

**Mô hình logic đề xuất, không phải yêu cầu tạo đúng các bảng dưới đây.** Nếu repository đã có `learning_path`, `learning_path_step`, `lesson` hoặc mô hình tương đương, **mở rộng và tái sử dụng**; tuyệt đối không triển khai song song hai hệ thống.

| Đối tượng logic | Trường quan trọng | Ghi chú |
|---|---|---|
| `roadmap_unit_catalog` | `id`, `goal_code`, `content_level`, `title`, `objective`, `order_index`, `prerequisite_unit_ids`, `estimated_minutes`, `status`, `version` | Có thể là JSON/seed cấu hình, không bắt buộc bảng riêng |
| `roadmap_activity_catalog` | `id`, `unit_id`, `type`, `title`, `order_index`, `estimated_minutes`, `required`, `content_preview_json`, `source_type`, `source_id`, `source_url_key` | `source_id` phải đối chiếu module nguồn; `GRAMMAR_TIP` có thể chỉ dùng `content_preview_json` |
| `learner_roadmap` | `id`, `user_id`, `goal_code`, `content_level`, `minutes_per_day`, `status`, `revision`, `created_at`, `updated_at` | Unique ACTIVE trên mỗi user |
| `learner_roadmap_step` | `id`, `roadmap_id`, `unit_id`, `order_index`, `selection_reason` | Tiến độ bước có thể dẫn xuất từ activity progress |
| `roadmap_activity_progress` | `id`, `user_id`, `activity_id`, `state`, `source_attempt_id` nullable, `completed_at` | Unique theo user và activity; không ghi đè nguồn completion không hợp lệ |
| `roadmap_review_suggestion` (tùy chọn) | `id`, `user_id`, `target_activity_id`, `source_feedback_id`, `tag`, `state`, `created_at` | Chỉ cần nếu muốn lưu bỏ qua/đã xem, có thể dẫn xuất từ feedback trước |

### 8.1 Quan hệ logic

```text
RoadmapCatalogUnit 1 -- N RoadmapActivityCatalog
Learner 1 -- N LearnerRoadmap (tối đa 1 ACTIVE)
LearnerRoadmap 1 -- N LearnerRoadmapStep
LearnerRoadmapStep N -- 1 RoadmapCatalogUnit
Learner 1 -- N RoadmapActivityProgress
RoadmapActivityProgress N -- 1 RoadmapActivityCatalog
Feedback/Attempt (hệ thống hiện tại) -- tham chiếu tùy chọn --> RoadmapActivityProgress
```

Không cần tạo bảng `LearningPathTemplate`, `LearningStage`, `UnitMastery`, `CriterionEvidence`, `LearningEvidence` hay bảng trung gian N–N chỉ để làm trang MVP. Nếu những đối tượng đó đã có trong repo, dev lập bảng ánh xạ sử dụng lại thay vì xóa/sửa tùy tiện.

### 8.2 Nguồn dữ liệu và phạm vi bảo mật

- Chỉ backend được phép nhận `sourceAttemptId` và xác minh attempt thuộc user và đúng bài luyện.
- Dữ liệu nội dung chỉ xuất từ catalog **PUBLISHED**.
- `content_preview_json` là học liệu đã biên soạn, không được tạo mới tùy ý mỗi lần render.
- Khi content sửa, giữ ID ổn định hoặc version để không mất tiến độ cũ.
- Thời lượng ngày tính theo timezone hệ thống/ hồ sơ hiện có; không bắt người dùng nhập lại timezone trong thiết lập lộ trình.

---

## 9. Hợp đồng API tối thiểu cho trang (đề xuất)

> **Không bắt buộc đúng đường dẫn.** Dev phải xem router/actions hiện có rồi chọn Server Actions hoặc API Routes tương thích. Những API dưới đây chỉ là *hợp đồng hành vi* giữa FE và BE của trang Lộ trình; không tạo lại API của flashcard, phát âm, speaking, grader.

| Endpoint gợi ý | Vai trò | Dữ liệu chính |
|---|---|---|
| `GET /api/roadmap` | Lấy trạng thái và tổng quan | settings, progress, steps, today, reviews, supportedGoals |
| `POST /api/roadmap/preview` | Xem đề xuất trước khi lưu | `goalCode`, `contentLevel`, `minutesPerDay` |
| `POST /api/roadmap/confirm` | Xác nhận lộ trình | `previewToken` hoặc đầu vào đã validate server-side |
| `GET /api/roadmap/steps/{id}` | Chi tiết bước | objective, activities, trạng thái, link nguồn đã được xác minh |
| `POST /api/roadmap/activities/{id}/acknowledge` | Xác nhận đã xem kiến thức nhẹ | Chỉ áp dụng các loại được phép acknowledge |
| `PUT /api/roadmap/settings` | Điều chỉnh và cập nhật bước chưa học | settings mới + `expectedRevision` |
| `POST /api/roadmap/sync-attempt` (nội bộ, tùy kiến trúc) | Đồng bộ tiến độ từ module luyện tập | source attempt ID, được server kiểm chứng; không cho client tự gửi `DONE` |

### 9.1 Ví dụ response tổng quan (rút gọn)

```json
{
  "status": "ACTIVE",
  "goalCode": "DAILY_COMMUNICATION",
  "contentLevel": "A1",
  "levelSource": "SELF_DECLARED",
  "minutesPerDay": 15,
  "revision": 3,
  "progress": { "completedSteps": 1, "totalSteps": 6 },
  "currentStep": {
    "id": "step-02",
    "unitId": "UNIT_A1_INTRO",
    "title": "Giới thiệu bản thân",
    "status": "IN_PROGRESS",
    "reason": "GOAL_MATCH"
  },
  "today": [
    { "activityId": "a-vocab-02", "type": "VOCAB", "estimatedMinutes": 3 },
    { "activityId": "a-grammar-02", "type": "GRAMMAR_TIP", "estimatedMinutes": 2 },
    { "activityId": "a-speaking-02", "type": "SPEAKING", "estimatedMinutes": 7 }
  ],
  "reviews": []
}
```

### 9.2 Ví dụ chi tiết bước (rút gọn)

```json
{
  "id": "step-02",
  "unitId": "UNIT_A1_INTRO",
  "objective": "Tự giới thiệu bằng một số câu đơn giản",
  "status": "IN_PROGRESS",
  "activities": [
    {
      "id": "a-vocab-02",
      "type": "VOCAB",
      "title": "Từ vựng giới thiệu",
      "preview": { "words": ["name", "live", "hobby"] },
      "required": true,
      "canAcknowledge": true,
      "status": "DONE"
    },
    {
      "id": "a-grammar-02",
      "type": "GRAMMAR_TIP",
      "title": "Mẫu câu giới thiệu",
      "preview": { "examples": ["My name is ...", "I live in ..."] },
      "required": true,
      "canAcknowledge": true,
      "status": "NOT_STARTED"
    },
    {
      "id": "a-speaking-02",
      "type": "SPEAKING",
      "title": "Nói giới thiệu bản thân",
      "sourceType": "TOPIC_PRACTICE",
      "sourceId": "real-topic-id-from-repo",
      "required": true,
      "canAcknowledge": false,
      "status": "NOT_STARTED"
    }
  ]
}
```

**Error codes trang cần xử lý:** `UNAUTHENTICATED`, `NO_CONTENT`, `UNSUPPORTED_LEVEL`, `INVALID_PREFERENCE`, `RESOURCE_NOT_PUBLISHED`, `SOURCE_ATTEMPT_NOT_FOUND`, `SOURCE_ATTEMPT_NOT_VALID`, `CONFLICT_REVISION`, `INTERNAL_ERROR`.

---

## 10. Quy tắc trải nghiệm và an toàn diễn đạt

- Luôn phân biệt **“Nội dung tham chiếu A1”** với **“Bạn đạt trình độ A1”**; trang Lộ trình không cấp chứng nhận.
- Tiến độ % hoặc số bước chỉ tính các **hoạt động/bước hoàn thành**, không phải % năng lực.
- Chưa đủ dữ liệu feedback: ghi **“Chưa có đủ thông tin để gợi ý ôn cụ thể”**, không suy yếu từ lượt lỗi.
- Nếu roleplay chỉ có một kịch bản đang chạy, chỉ hiển thị link ở những bước phù hợp; các bước khác **không** có nút hội thoại giả.
- Không xếp bài B1/B2 thành lộ trình A1 chỉ vì user chọn mục tiêu giao tiếp giống nhau.
- Khi có lỗi chấm AI: trạng thái chờ/lỗi thuộc module nguồn, trang Lộ trình không trả kết quả thay.
- Mọi sự kiện hoàn thành do UI gửi phải được BE kiểm tra quyền, loại hoạt động và dữ liệu nguồn.
- Không mô tả “cá nhân hóa AI tự động” nếu engine thực tế là **lọc/xếp hạng dựa trên quy tắc**; có thể viết “Lộ trình phù hợp với mục tiêu và lịch sử luyện tập”.

---

## 11. Checklist kiểm thử nghiệm thu (QA)

| ID | Kịch bản | Kết quả mong đợi |
|---|---|---|
| TC-01 | User chưa có roadmap vào trang | Hiển thị setup, không lỗi |
| TC-02 | Chọn Giao tiếp A1 với nội dung đã publish | Có preview 3+ bước thật, có lý do, đúng thứ tự |
| TC-03 | Chọn mức/mục tiêu không có content | Báo NO_CONTENT; không tạo lộ trình giả |
| TC-04 | Hai lần bấm Xác nhận | Chỉ một ACTIVE roadmap, không nhân đôi bước |
| TC-05 | Xem VOCAB rồi bấm Đã học | VOCAB DONE; GRAMMAR_TIP và SPEAKING chưa DONE nên step chưa hoàn thành |
| TC-06 | Truy cập chi tiết bước khác | Được xem; điều hướng nguồn đúng; không tự tăng progress |
| TC-07 | Nộp speaking và AI còn xử lý | Hiển thị chờ chấm; không tự nhận đã hoàn thành |
| TC-08 | Chấm thành công attempt đúng user/đúng bài | Cập nhật đúng một SPEAKING activity; step chỉ COMPLETED khi VOCAB và GRAMMAR_TIP cũng đã làm |
| TC-09 | AI lỗi hoặc attempt không hợp lệ | Không hoàn thành SPEAKING; có hành vi thử lại phù hợp |
| TC-10 | Cùng attempt được sync hai lần | Progress chỉ tính một lần |
| TC-11 | Attempt của user khác hoặc khác sourceId | Bị từ chối; không sửa progress |
| TC-12 | Có tag lỗi đã ánh xạ activity | Review suggestion hiển thị kèm lý do và link |
| TC-13 | Tag không được hỗ trợ hoặc thiếu feedback | Không bịa bài ôn, không hiện tag suy luận |
| TC-14 | Thay đổi từ 15 sang 10 phút/ngày | Today gọn lại, progress lịch sử giữ nguyên |
| TC-15 | Đổi mục tiêu học | Giữ attempt, activity đã làm; chỉ thay bước chưa hoàn thành |
| TC-16 | Mở trang trên hai thiết bị, cập nhật cùng lúc | Không mất completion; settings dùng revision/conflict xử lý |
| TC-17 | Tất cả bước đã xong | Hiện ALL_STEPS_DONE + gợi ý ôn/tự do, không tự nâng CEFR |
| TC-18 | Roadmap có content thiếu link speaking hoặc unpublished | Bước không được đề xuất; cảnh báo content gap trong log |
| TC-19 | Học lại bài đã xong | Giữ completion cũ, attempt mới xuất hiện riêng trong lịch sử |
| TC-20 | Người dùng không đăng nhập gọi API | Từ chối theo Auth; không lộ dữ liệu của user khác |

### Một luồng end-to-end bắt buộc trước khi demo

`Đăng nhập → /learning-path → chọn Giao tiếp A1, 15 phút/ngày → preview → xác nhận → mở Bước 1 → đọc từ/mẫu câu → mở bài luyện nói nguồn → nộp ghi âm → worker chấm theo flow hiện có → quay lại /learning-path → xem tiến độ + feedback → mở bước kế tiếp/ôn lại`.

---

## 12. Bàn giao dev theo phạm vi trang

### Sprint 0 — Audit liên kết (không code lại module khác)

- Xác minh route và schema roadmap (nếu đã có); lập bảng `đối tượng đề xuất → đối tượng thực tế`.
- Xác minh URL/ID của speaking topic, từ vựng/flashcard, phát âm, AI roleplay.
- Xác minh khi nào attempt được coi là xử lý hợp lệ và cách xem feedback/tags, bất đồng bộ ra sao.
- Kiểm tra liệu module nguồn có event completion tương ứng hay chỉ có dữ liệu hoạt động.
- Chốt 5–6 đơn vị đầu tiên với ID bài thật và học liệu preview; unit nào không đủ source thì bỏ khỏi MVP.

### Sprint 1 — Trang thiết lập + tổng quan

- Seed catalog bước học có ID nguồn thật.
- Preview/sinh lộ trình dựa trên quy tắc và lưu bước.
- Giao diện setup, tổng quan, chi tiết bước; routing đến module nguồn.
- Quyền user và trạng thái NO_CONTENT/ERROR.

### Sprint 2 — Tiến độ + “Hôm nay học gì?”

- Tracking hoạt động nhẹ và sync attempt có kiểm chứng.
- Tính trạng thái bước, TodayPlan theo thời lượng.
- Chờ chấm/lỗi chấm/feedback hiển thị đúng.
- Chống xử lý trùng, kiểm thử nhiều thiết bị.

### Sprint 3 — Review + điều chỉnh

- Gợi ý ôn dựa trên tag sẵn có với mapping được biên soạn.
- Điều chỉnh mục tiêu/thời lượng, giữ lịch sử.
- E2E tests, kiểm tra thuật ngữ UI và chốt demo.

### Definition of Done — Trang Lộ trình học

- [ ] Người học tạo được một lộ trình thật từ nội dung đã có.
- [ ] Trang thể hiện được từ/mẫu câu/phát âm và nút chuyển tới luyện nói đúng nội dung.
- [ ] Có TodayPlan hữu ích theo quỹ thời gian, không tạo lịch cứng nhiều tuần.
- [ ] Progress ghi đúng nguồn và không nhầm hoàn thành hoạt động với thành thạo CEFR.
- [ ] Worker retry, refresh, hai thiết bị và thay đổi cài đặt không làm mất/nhân đôi tiến độ.
- [ ] Không xây mới Quick Check, grader, flashcard, pronunciation, roleplay hay LMS chỉ để chạy trang này.
- [ ] 20 test case ở mục 11 và luồng E2E tối thiểu được kiểm tra.

---

## 13. Ghi chú cho Codex khi triển khai

> **Phạm vi tác vụ:** Chỉ triển khai/nâng cấp **trang Lộ trình học** và các phần data/backend tối thiểu phục vụ trang. **Không** tái thiết kế onboarding, AI assessment, lesson system, Quick Check hoặc các chức năng luyện tập độc lập. Trước khi code, audit repo và mapping sang kiến trúc đã có. Nếu tên bảng/route trong tài liệu không tồn tại, không tự tạo đồng loạt; đề xuất cách ánh xạ đơn giản nhất và thay đổi cần thiết. Các nội dung ngữ pháp/vocabulary preview là học liệu ngắn được biên soạn, không yêu cầu sinh bằng AI. Khi có chức năng nguồn chưa hỗ trợ, ẩn hoạt động hoặc dùng preview tĩnh, không fake kết quả. Mỗi phần mới phải có kiểm thử trạng thái và quyền truy cập.

**Ranh giới cuối cùng:** Trang Lộ trình học là **lớp điều phối và theo dõi học tập**; việc học/chấm từng kỹ năng vẫn thuộc các module đã có. Đây là chức năng của đồ án, không phải đặc tả cho một nền tảng e-learning mới.
