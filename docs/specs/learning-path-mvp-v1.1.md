# ĐẶC TẢ CHỨC NĂNG — TRANG LỘ TRÌNH HỌC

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
- Khối **Hôm nay học gì?** với danh sách 1–4 việc, ưu tiên ôn → tiếp tục → mới, tùy quỹ thời gian.
- Ghi nhận trạng thái từng hoạt động và bước; liên kết kết quả luyện nói đã xử lý với đúng hoạt động được giao.
- Gợi ý luyện lại **dựa trên lỗi/nhãn hiện có**, chỉ khi khớp với nội dung trong danh mục.
- Thay đổi cài đặt và cập nhật lộ trình chưa học.
- Các trạng thái trống, thiếu nội dung, đang chấm, lỗi xử lý, học tự do.

### 1.3 Ngoài phạm vi MVP của **trang này**

- Xây mới Quick Check v2, chuẩn hóa chấm 0–3, grader/rubric mới, hệ thống cấp CEFR.
- Xây mới hệ thống flashcard, phát âm, luyện nói, hội thoại AI hoặc CMS lớn.
- Tạo đề thi IELTS/TOEIC, quy đổi band/điểm thi.
- Hệ thống bài tập ngữ pháp có **chấm điểm, lưu kết quả hoặc dùng kết quả để hoàn thành/mở khóa bước**, SRS hoàn chỉnh, gamification/thông báo nhắc lịch phức tạp. (Trang bài ngữ pháp được phép có 2–3 câu trắc nghiệm *tự kiểm tra*: đáp án do quản trị viên biên soạn, phản hồi đúng/sai hiển thị ngay trên trình duyệt, không gửi về máy chủ, không lưu, không ảnh hưởng lộ trình, XP hay CEFR. Cập nhật 2026-11-15.) Ngoại lệ đơn giản (cập nhật 2026-11-19): mỗi việc bắt buộc hoàn thành trong lộ trình được +10 XP và hoàn thành bước được thêm +30 XP, mỗi mức chỉ một lần; XP này không đổi `contentLevel` (LP-08) và không tính vào mục tiêu ngày hay chuỗi ngày.
- Kiểm tra vượt bước, cổng thi cuối chặng, chứng nhận thành thạo hoặc thuật toán ML thích ứng.
- Lịch học cứng đặt sẵn nhiều tuần, bắt buộc học đúng ngày/giờ.

### 1.4 Mục tiêu demo khả thi

Một người học có mục tiêu **Giao tiếp hằng ngày**, mức nội dung **A1**, học **15 phút/ngày**: mở trang → nhận lộ trình → xem bước *Giới thiệu bản thân* → học từ và mẫu câu ngắn → mở luyện phát âm có sẵn → mở bài luyện nói → quay lại thấy hoạt động đã thực hiện, kết quả chờ chấm/đã có → buổi sau tiếp tục hoặc học bước tiếp theo và gợi ý ôn nếu có lỗi phù hợp.

**Phạm vi phát hành:** một nhánh **Giao tiếp hằng ngày A1** có ít nhất **6 bước đã kiểm tra đầy đủ**; thêm Du lịch/A2 khi nhóm đã biên soạn và kiểm tra đủ nội dung nguồn. Các cấp/mục tiêu khác trong hồ sơ không bị xóa nhưng không được giả vờ có lộ trình nếu thiếu bài thực tế.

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

Các tên đối tượng roadmap ở mục 8 là mô hình cần triển khai, không phải bảng đã tồn tại. Bảng đối chiếu dưới đây là căn cứ chọn adapter; không tạo một hệ thống luyện tập mới chỉ vì tên trong đặc tả khác tên mã nguồn.

---

### 2.1 Hiện trạng repo đã đối chiếu và phần cần bổ sung

| Nguồn trong repo | Đã có | Quyết định tích hợp |
|---|---|---|
| `src/modules/profile/types.ts` | `currentLevel`, `levelSource`, `learningPurposes`, `dailyGoalMinutes` (5/10/15/20/30), `timezone` | Đọc làm mặc định; roadmap có lựa chọn riêng, không tự sửa kết quả Quick Check |
| `src/modules/assessment/quick-check-schema.ts` | `estimated_cefr`, `feedback`, `recommendation` | Chỉ dùng mức gợi ý và nhận xét; không có điểm kỹ năng 0–3 |
| `src/modules/assessment/general-schema.ts` | Nhận xét theo tiêu chí, `recommendation_tags` | Đọc tag có allowlist; không suy điểm hoặc kết luận đã thành thạo |
| `src/modules/practice/repository.ts`, `src/app/api/practice/sessions/route.ts` | Tạo phiên General theo topic/số câu, lưu bản chụp và xử lý worker | Tập câu hiện chưa được ràng buộc bởi roadmap/A1; cần adapter giao đúng tập đã kiểm tra |
| `src/app/api/practice/sessions/[sessionId]/result/route.ts` | Đọc kết quả có kiểm tra quyền; chưa có kết quả trả 202 | Đồng bộ dựa trên trạng thái phiên và kết quả hợp lệ, không dựa mã 202 |
| `src/modules/conversation/scenario.ts` | Catalog nhiều tình huống có key | Chỉ gắn scenario hiện có và phù hợp; ROLEPLAY tùy chọn |
| `src/modules/recommendations/rank.ts` | Xếp hạng chủ đề | Không phải engine/persistence roadmap; không coi đã có hệ thống roadmap |
| `src/app/(learn)/vocabulary/`, `src/app/(learn)/pronunciation/` | Các trang và phiên học nguồn | Adapter dùng đường dẫn và hành vi thật sau khi đọc source; không dựng URL giả từ tên trong tài liệu |

Chưa tìm thấy engine, route hoặc migration lưu roadmap trong các đường dẫn nguồn đã rà soát. Dev kiểm tra lại ở đầu triển khai; nếu có thay đổi mới thì ánh xạ/tái sử dụng, nếu chưa có thì tạo mô-đun và migration tối thiểu phục vụ trang.

**Phần tích hợp được phép:** mở rộng điểm tạo phiên General để nhận một `launchId` đã được máy chủ cấp; máy chủ tự đọc cấu hình câu hỏi của catalog, xác minh và tạo phiên bằng RPC hiện có. Client không được tự chọn tập question ID. Có thể thêm RPC điều phối để lưu liên kết phiên và giao bài trong cùng giao dịch; giữ nguyên hành vi tạo phiên tự do khi không có `launchId`. Không thay bộ chấm hoặc worker để phục vụ roadmap.

**Điều kiện nội dung A1:** không quy đổi `BEGINNER` thành A1 tự động. Mỗi hoạt động SPEAKING phải có tập `questionIds` và phiên bản đã được nhóm rà soát là phù hợp nhiệm vụ A1. Tập được chọn phải đúng tập đã duyệt, đủ số câu và lưu bản chụp. Chỉ có topic ID mà vẫn chọn ngẫu nhiên toàn chủ đề thì hoạt động chưa đủ điều kiện publish.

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

**Chốt cách hiển thị:** dùng **Bước 1, Bước 2…** trong roadmap. Một bước là một mục tiêu giao tiếp, có thể học trong nhiều buổi. **Hôm nay học gì?** là danh sách hoạt động theo ngày, không phải một bước mới và không phải “ngày thứ N” cố định. Tiên quyết chỉ sắp xếp đề xuất; người học được mở và thực hiện mọi bước đã được gán trong lộ trình.

### 3.1 Phân biệt ba khái niệm quan trọng

- **Đã xem/đã học kiến thức:** học viên xem xong thẻ từ hoặc phần mẫu câu, hay đánh dấu đã đọc. Đây là tín hiệu *tham gia học*, không phải kết luận nhớ/biết dùng.
- **Đã thực hiện luyện nói:** có attempt hợp lệ của đúng bài nói liên kết với bước. Nếu AI chưa chấm xong, hiển thị **Đang đánh giá**.
- **Đạt mục tiêu giao tiếp:** chỉ được dùng khi module đánh giá cung cấp **kết quả đạt có cấu trúc và đã kiểm chứng**. MVP **không tự suy 'đạt'** từ nhận xét định tính, số lần nói hoặc việc xem hết các thẻ.

**Quyết định MVP:** trạng thái `COMPLETED` của bước trên trang có nghĩa **"Đã hoàn thành các hoạt động bắt buộc của bước"**, KHÔNG có nghĩa đạt trình độ CEFR hay đã thành thạo mục tiêu. Trong UI ghi **"Hoàn thành bước học"**, tránh ghi **"Đạt A1"**, **"Thông thạo"**.

### 3.2 Cấu trúc một bước học (không tạo LMS mới)

Ví dụ `UNIT_A1_INTRO` — *Giới thiệu bản thân*:

| Thứ tự | Hoạt động | Dữ liệu/điểm mở | Bắt buộc? | Điều kiện tính đã thực hiện |
|---|---|---|---|---|
| 1 | VOCAB | 5–8 từ/cụm từ gợi ý, kèm bài luyện ngắn ngay trên trang (chọn từ theo nghĩa, nghe chọn từ) | **Có** | Người học luyện đúng hết các từ của bước (từ sai được hỏi lại); máy chủ kiểm tra bảng đáp án trước khi ghi DONE (cập nhật 2026-11-11) |
| 2 | GRAMMAR_TIP | Một bài trong kho ngữ pháp (`grammar_items`, tham chiếu bằng slug), được chụp vào bước khi xác nhận lộ trình và hiển thị trực tiếp ở trang chi tiết (cập nhật 2026-11-15) | **Có** | Người học bấm **Đã học**; không bắt buộc làm kiểm tra nhanh hay thử nói. Bài cũng được ghi đã học trong kho |
| 3 | PRONUNCIATION | 2–4 từ trọng tâm, link sang chức năng phát âm hiện có | Không | Event luyện phát âm có sẵn; nếu thiếu event, chỉ điều hướng, không tự nhận hoàn thành |
| 4 | SPEAKING | Topic/bài nói cụ thể đã tồn tại; nhiệm vụ giới thiệu tên, nơi ở, sở thích | **Có** | Phiên nguồn COMPLETED, đúng tài khoản và liên kết giao bài; có kết quả đánh giá hợp lệ (mục 7.5) |
| 5 | ROLEPLAY | Chỉ nếu có tình huống AI tương ứng | Không | Event hoàn thành scenario nếu hệ thống hỗ trợ |

Các số lượng trên là **dữ liệu biên soạn mẫu**, không phải giới hạn cứng. Bước MVP cần có tối thiểu **VOCAB, GRAMMAR_TIP và SPEAKING** với dữ liệu thật; thiếu một trong ba thì không publish cho lộ trình. Đây là cấu trúc bài học ngắn gọn, **không phải** một module LMS mới. Người học vẫn có thể mở bài nói trước khi đánh dấu đã học kiến thức; nhưng bước chỉ được tính `COMPLETED` khi ba hoạt động bắt buộc đều đã thực hiện. Việc bấm **Đã học** hay luyện xong từ vựng không chứng nhận thành thạo từ vựng/ngữ pháp.

**Vì sao không làm mới cả hệ thống học từ/ngữ pháp?** Vì mục tiêu của trang này là **đề xuất thứ tự và liên kết các tài nguyên đang có**. `GRAMMAR_TIP` lấy một bài ngắn từ kho ngữ pháp (UC-07, UC-12) và chụp lại vào bước, nên người đang học không bị đổi nội dung khi quản trị viên sửa bài; đây không phải module grammar quiz có chấm điểm. Từ vựng phát âm ưu tiên tái sử dụng chức năng hiện hữu.

---

## 4. Trang và hành vi giao diện

Chỉ có **một mục điều hướng chính: “Lộ trình học”**. Các phần dưới là trạng thái/màn con của mục này, không phải các phân hệ sản phẩm mới.

### R01 — Thiết lập lộ trình lần đầu (`/learning-path/setup`, route minh họa)

Hiển thị khi user chưa có lộ trình ACTIVE.

**Thông tin hiển thị/đầu vào:**

1. Mức nội dung khởi đầu: tự khai báo hoặc mức ước lượng từ Quick Check nếu có. Nếu không rõ, cho chọn **Mới bắt đầu** (gợi ý A1); không bắt buộc đi làm placement mới.
2. Mục tiêu chính: chọn một mục tiêu **có nội dung roadmap được publish**; các mục tiêu khác được giữ trong hồ sơ nhưng không tạo lựa chọn giả.
3. Quỹ thời gian: **5 / 10 / 15 / 20 / 30 phút/ngày**, lấy mặc định từ `profile.dailyGoalMinutes`; nếu thiếu dùng 15. Đây là cài đặt riêng của roadmap, không tự ghi đè mục tiêu hồ sơ.
4. Xác nhận: **Tạo lộ trình**.

**Kết quả:** hiển thị preview khoảng 3–5 bước đầu; kèm nhãn mức nội dung tham chiếu và lưu ý lộ trình có thể thay đổi sau khi học. Chỉ khi người học xác nhận mới đánh dấu lộ trình `ACTIVE`.

**Thiếu nội dung:** hiển thị rõ *“Chưa có đủ bài học cho mục tiêu và mức này”*; cho đổi lựa chọn hoặc mở luyện tập tự do. Không hạ nhãn C1 xuống A1/B2 một cách âm thầm.

### R02 — Tổng quan Lộ trình (`/learning-path`)

Khối thông tin theo thứ tự ưu tiên:

1. **Đầu trang:** mục tiêu, mức nội dung đang học (không khẳng định CEFR thật), thời lượng/ngày, nút **Điều chỉnh**.
2. **Hôm nay học gì?**: 1–4 hoạt động đề xuất, ước lượng tổng phút, nút **Tiếp tục học**.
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
- Khi xác nhận: **giữ nguyên lịch sử attempt và hoạt động đã thực hiện**; áp dụng quy tắc phiên bản/cập nhật ở mục 7.7: đổi thời gian giữ step; đổi mục tiêu/mức tạo bản mới và giữ lịch sử.
- Không đổi `estimated_cefr` trong hồ sơ từ trang này; chỉnh mức nội dung roadmap không phải cập nhật đánh giá năng lực.

### R05 — Các trạng thái hệ thống

- `EMPTY`: chưa thiết lập, CTA tạo lộ trình.
- `NO_CONTENT`: thiếu bài ở mục tiêu/mức yêu cầu, CTA chọn lại hoặc luyện tự do.
- `READY`: có bước tiếp theo.
- `PROCESSING`: trạng thái hiển thị của hoạt động nguồn đang chấm, không phải trạng thái toàn trang; vẫn hiển thị các việc khác.
- `ERROR`: trạng thái tải lỗi của request/hoạt động; cho thử tải lại, không mất tiến độ. Không ghi ERROR thành trạng thái roadmap.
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

**Mapping review chốt cho MVP:**

| Nguồn | Điều kiện | Gợi ý |
|---|---|---|
| `recommendation_tags` | Có `VOCABULARY`, `GRAMMAR`, `FLUENCY` hoặc `COHERENCE`; mapping được nhóm biên soạn cho unit/version đang học | VOCABULARY → ôn từ; GRAMMAR → xem mẫu câu liên quan; FLUENCY/COHERENCE → luyện nói lại có gợi ý. Không tự suy lỗi ngữ pháp cụ thể từ tag chung |
| Tag chủ đề như `TRAVEL`, `WORK`, `DAILY_ROUTINE` | Chỉ mô tả nội dung | Không tạo ôn lỗi chỉ từ các tag này |
| Kết quả phát âm | Có dữ liệu chuẩn hóa và adapter từ yếu đã được kiểm tra | Mở đúng chức năng luyện lại từ yếu; chưa có adapter thì không hiện gợi ý này |

Gợi ý có `sourceKind`, `sourceSessionId`, `feedbackVersion` và activity đích/phiên bản. Khử trùng theo user + nguồn feedback + activity đích. Một activity chỉ có một gợi ý OPEN; feedback mới cập nhật nguồn và lý do, không thêm nhiều thẻ giống nhau. Trạng thái suggestion: OPEN, DISMISSED, DONE. Dismiss không hủy completion; Với bài luyện nguồn, DONE cần phiên mới liên kết review (mục 7.5); với ôn từ/mẫu câu nhẹ, DONE cần xác nhận riêng trên review item, không dùng lại completion kiến thức cũ. Giới hạn một review/ngày chỉ giới hạn đề xuất tự động, không ngăn học tự do.

### UC-L05 — Cập nhật lộ trình

1. Học viên thay đổi mục tiêu/mức nội dung học/quỹ thời gian và xem preview.
2. Xác nhận → BE xử lý theo mục 7.7: đổi thời gian cập nhật tại chỗ; đổi mục tiêu/mức archive bản cũ và tạo bản mới, kế thừa completion đúng phiên bản.
3. Các bước đã hoàn thành vẫn xem được trong lịch sử; không sao chép attempt thành bản ghi mới.
4. Lưu `revision` để xử lý FE đang xem dữ liệu cũ hoặc hai thiết bị cùng cập nhật.

---

## 6. Quy tắc chọn bài và kế hoạch ngày (thuật toán MVP)

### 6.1 Đầu vào

- `goalCode`: một mục tiêu roadmap được hỗ trợ, từ lựa chọn người học.
- `contentLevel`: A1/A2/... **là mức nội dung được chọn**, không tự xem là chứng nhận năng lực.
- `minutesPerDay`: một trong **5/10/15/20/30**; hiển thị thời lượng **ước tính**.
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
| LP-07 | Nếu kho chưa đủ bước để tạo một lộ trình có ý nghĩa (đề xuất **ít nhất 3 bước**), báo `NO_CONTENT`, không tạo chuỗi giả. |
| LP-08 | Lộ trình không tự đổi `contentLevel` theo lượt nói, XP, streak hoặc % hoàn thành. |
| LP-09 | Kiến thức tiên quyết giúp sắp xếp đề xuất; **không khóa cứng** quyền mở bài khác trong MVP. Việc làm trước ở bước sau vẫn được ghi nhận, nhưng **bước hiện tại luôn là bước sớm nhất chưa hoàn thành** (cập nhật 2026-11-11). |

**Giả mã:**

```text
buildRoadmap(user, goal, contentLevel):
  units = catalog.filter(published && allRequiredActivitiesValid)
  units = units.filter(level == contentLevel && (goalCode in goalCodes || CORE in goalCodes))
  units = includeValidPrerequisiteClosure(units, contentLevel)
  units = deduplicate(units)
  units = topologicalSort(units, prerequisites, orderIndex, unitId)
  if units.length < 3:
    return NO_CONTENT with available choices
  preserve completions by (userId, activityId, activityVersion)
  return steps with orderIndex and selectionReason
```

### 6.2a Điều kiện publish và tiên quyết

- Một unit chỉ publish khi có VOCAB, GRAMMAR_TIP và đúng **một SPEAKING bắt buộc**, các hoạt động có ID/phiên bản, thời lượng nguyên dương, preview hợp lệ và nguồn thực sự mở được. Với GRAMMAR_TIP, bài ngữ pháp theo slug phải đang ở trạng thái PUBLISHED; nếu không, unit là content gap (`grammar source unavailable`). PRONUNCIATION/ROLEPLAY là tùy chọn.
- `goalCodes` là mảng, có thể gồm mục tiêu đích và `CORE`; chuẩn hóa `DAILY_COMMUNICATION` ↔ “Giao tiếp” bằng adapter, không so sánh tùy tiện chuỗi hiển thị.
- Tiên quyết là tham chiếu `(unitId, unitVersion)`, phải có trong catalog đã publish. Khi xây roadmap, lấy closure các tiên quyết cùng mức; unit thiếu tiên quyết, khác mức chưa hỗ trợ hoặc có vòng bị loại khỏi tập đủ điều kiện, ghi content gap. Không âm thầm bỏ quan hệ khi lọc.
- Topological sort dùng `orderIndex`, rồi `unitId` để phá hòa; khử trùng trước khi đếm. Không dùng completion để khóa quyền mở bước.
- Ngưỡng tạo roadmap là **3 unit hợp lệ duy nhất**, tính cả unit đã hoàn thành còn nằm trong catalog. Có dưới 3 trả `NO_CONTENT`, không có trạng thái `LIMITED_CONTENT`. Điều kiện phát hành demo cao hơn: nhánh đầu phải có 6 unit.
- Nội dung bị thu hồi không được launch mới. Phiên đã hoàn thành giữ lịch sử; phiên đang làm chỉ tiếp tục nếu module nguồn còn cho phép. Không xóa tiến độ hoặc tự đổi sang bài khác; hiển thị `SOURCE_UNAVAILABLE` và cho điều chỉnh roadmap có preview.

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

### 6.4 Tính ổn định của kế hoạch ngày

- Lưu `TodayPlan` tối thiểu: `id`, `userId`, `localDate`, `timezoneSnapshot`, `roadmapId`, `roadmapRevision`, `revision`; các mục giữ activity ID/phiên bản, step ID, lý do, thứ tự và phút ước tính tại lúc chọn.
- Duy nhất `(userId, localDate)`. Ngày lấy từ đồng hồ máy chủ và timezone hồ sơ; timezone đã lưu của plan không đổi. Thay timezone không tạo lại cùng ngày hoặc xóa lịch sử.
- Tạo/đối soát plan bằng mutation idempotent (mục 9), GET chỉ đọc; không tự hoàn thành hoạt động khi mở trang.
- Tối đa 4 mục được đề xuất đang có hiệu lực trong ngày, tính cả mục đã hoàn thành; tối đa 1 mục review. Mục bị thay giữ lịch sử `CANCELLED`, không tính vào giới hạn 4. Học thêm tự do không bị giới hạn bởi con số này.
- Khi có completion, feedback hoặc cài đặt mới, chỉ tính lại mục chưa thực hiện. Giữ mục đã làm, thứ tự/lý do lịch sử và phần thời lượng đã tiêu; ngân sách còn lại = max(0, phút mục tiêu − tổng phút ước tính của mục đã làm). Đây không phải phép đo thời gian học thật.
- Review không làm hoạt động DONE cũ thành NOT_STARTED: mục review có ID riêng; bài luyện cần phiên nguồn mới, phần kiến thức nhẹ cần xác nhận đã ôn riêng trên item. Kết quả cũ không tự hoàn thành một review mới.
- Nếu không có hoạt động vừa ngân sách, trả 0 mục kèm lý do và đề xuất bài ngắn nhất để người học chủ động học vượt thời gian. Một hoạt động không bị hoãn vô hạn hoặc tự tách bài nói. Không bắt buộc đủ 2 việc khi quỹ thời gian chỉ 5 phút.

---

## 7. Trạng thái tiến độ và sự kiện

### 7.1 Lộ trình cá nhân

- `DRAFT`: preview, chưa bắt đầu.
- `ACTIVE`: đang dùng; một user tối đa một bản ACTIVE.
- `ARCHIVED`: bản cũ sau khi người học đổi mục tiêu hoặc dừng sử dụng.

**MVP không cần cổng chuyển chặng hoặc state PAUSED.** `DRAFT` là preview phía máy chủ có thời hạn; chỉ có ACTIVE/ARCHIVED là lộ trình đã xác nhận.

### 7.2 Hoạt động

- `NOT_STARTED` → `DONE` cho kiến thức nhẹ: `GRAMMAR_TIP` khi người học chủ động xác nhận; `VOCAB` khi người học luyện đúng hết các từ của bước và máy chủ kiểm tra bảng đáp án (hoặc module nguồn báo completion).
- `NOT_STARTED` → `IN_PROGRESS` → `DONE` cho hoạt động có sự kiện nguồn đáng tin cậy (`PRONUNCIATION`, `SPEAKING`, `ROLEPLAY`).
- Với SPEAKING có trạng thái hiển thị phụ: `WAITING_ASSESSMENT`, `ASSESSMENT_AVAILABLE`, `ASSESSMENT_FAILED`; các trạng thái này đến từ **module chấm hiện có**.
- Nộp âm thanh thành công chỉ tạo trạng thái **Đã nộp, đang đánh giá**. Chỉ gán SPEAKING `DONE` theo điều kiện đầy đủ ở mục 7.5; HTTP 202 hoặc một câu trả lời đã nhận dạng không đủ.
- Retry lỗi AI không tạo hoạt động hoàn thành trùng; người học có thể thực hiện attempt mới khi cần.

### 7.3 Bước lộ trình

- `NOT_STARTED`: chưa có hoạt động bắt đầu.
- `IN_PROGRESS`: đã có ít nhất một hoạt động bắt đầu hoặc hoàn thành, nhưng chưa hoàn thành mọi hoạt động bắt buộc.
- `COMPLETED`: tất cả hoạt động bắt buộc `DONE` (mặc định ít nhất một SPEAKING). **Chỉ mang nghĩa hoàn thành bước học.**
- `reviewSuggested`: cờ riêng khi có gợi ý ôn OPEN; không phải trạng thái loại trừ của bước và không chuyển COMPLETED ngược lại.

### 7.4 Sự kiện quan trọng

```text
RoadmapConfirmed(userId, roadmapId)
ActivityViewedOrAcknowledged(userId, activityId)    # chỉ cho input nhẹ
ExistingPracticeAttemptCompleted(userId, sourceId, attemptId)
ExistingAssessmentAvailable(userId, attemptId, feedbackId)
RoadmapSettingsChanged(userId, roadmapId, revision)
```

**Bất biến (kết hợp quy tắc liên kết và phiên bản ở mục 7.5–7.7):**

1. Cùng `(userId, activityId, activityVersion, sourceKind, sourceAttemptId)` chỉ được áp dụng **một lần**; một phiên nguồn không được tự hoàn thành hai hoạt động khác nhau.
2. Event trùng hoặc worker retry không tăng tiến độ lần hai.
3. Không tin `userId`, `sourceAttemptId`, `status` do client tự khai nếu chưa đối chiếu Auth và bảng nguồn.
4. Hoạt động đã hoàn thành không bị hủy khi refresh, điều chỉnh mục tiêu hoặc chấm lại cùng attempt.
5. Không có dữ liệu nguồn → không đánh dấu SPEAKING/PRONUNCIATION đã thực hiện bằng nút tùy ý.
6. Có feedback nhưng không khớp **liên kết giao bài, phiên bản và nội dung nguồn** → không hoàn thành bước; chỉ trùng topic ID là chưa đủ.

---

### 7.5 Liên kết giao bài và điều kiện hoàn thành (bắt buộc)

**Danh tính nguồn:** với SPEAKING, `sourceAttemptId` là **practice session ID**, không phải ID của một câu trả lời. Lưu `sourceKind=GENERAL_PRACTICE`; không dùng một UUID đa nghĩa giữa các module. Chỉ nhận General thông thường, không nhận QUICK_CHECK, phiên IELTS hoặc phiên khách để hoàn thành hoạt động này.

**Giao bài:**

1. Người học bấm Luyện → BE kiểm tra quyền đối với step, activity và snapshot phiên bản của roadmap ACTIVE; kiểm tra nguồn còn khả dụng.
2. BE tạo `launchId` gắn `(userId, roadmapId, stepId, activityId, activityVersion, catalogVersion, purpose)`; `purpose` là `INITIAL`, `REPEAT` hoặc `REVIEW`. Review cần thêm `reviewSuggestionId` và `todayItemId` nếu có.
3. Điểm tạo phiên nguồn đọc cấu hình từ launch phía máy chủ. Tạo phiên, bản chụp câu hỏi và liên kết launch–session trong một giao dịch (có thể thêm RPC điều phối), sau đó điều hướng vào phiên bằng luồng có sẵn. Client không tự khẳng định `sessionId` nào là của launch.
Launch có trạng thái PENDING/BOUND. Có thể lưu PENDING trước khi tạo phiên để khôi phục yêu cầu mất phản hồi; giao dịch tạo session phải khóa launch, tạo bản chụp và chuyển BOUND cùng lúc. Hai yêu cầu đồng thời không được tạo hai session cho cùng launch.

4. `requestId` chống bấm đúp: cùng `(userId, requestId)` và cùng payload trả cùng launch/session; khác payload trả conflict. Mất phản hồi thì gọi lại cùng request ID. Luyện lại chủ động dùng request ID mới; không tạo phiên mới chỉ vì tải lại trang.
5. Nếu cần tiếp tục phiên đang làm, server trả phiên đã liên kết; không lấy “phiên gần nhất của topic”.

**SPEAKING chỉ DONE khi đồng thời:**

- Phiên nguồn thuộc đúng tài khoản và đúng launch; snapshot câu hỏi khớp tập đã giao.
- Phiên có trạng thái `COMPLETED`; toàn bộ câu bắt buộc có bài nộp/bản chép lời hợp lệ và có assessment hợp lệ theo chế độ nguồn.
- Không yêu cầu band, điểm cao hoặc nhận xét tốt. Completion chỉ xác nhận thực hiện đủ bài và xử lý thành công.
- 202/PROCESSING chỉ hiển thị chờ; FAILED hiển thị lỗi và dẫn tới retry của module nguồn. Không tạo kết quả hay đánh dấu DONE thay.

Một source session chỉ gắn với một launch/hoạt động; hai bước dùng chung topic không được cùng nhận completion từ một phiên. Kết quả luyện tập tự do không tự hoàn thành roadmap trong MVP, nhưng vẫn xem được ở lịch sử nguồn. Nếu một activity ID/phiên bản thực sự được dùng lại trong lộ trình mới, completion cũ của **chính activity đó** được giữ theo mục 7.6; đây không phải gán một phiên sang activity khác.

Đồng bộ chạy sau khi kết quả sẵn sàng hoặc khi quay lại trang, qua mutation có kiểm chứng. Giao dịch dùng upsert/khóa duy nhất để xử lý hai thiết bị và retry; `DONE` là trạng thái đơn điệu của completion đã hợp lệ. Chấm lại/luyện lại vẫn lưu ở nguồn; không xóa completion đã ghi. Nếu nguồn bị xóa sau đó, giữ dấu vết tiến độ và ghi “Kết quả nguồn không còn khả dụng”.

PRONUNCIATION/ROLEPLAY chỉ tự ghi DONE nếu có adapter xác minh phiên nguồn hoàn thành; chưa có adapter thì chỉ điều hướng và ghi rõ không theo dõi hoàn thành. Hai loại này không bắt buộc nên không chặn bước.

### 7.6 Phiên bản nội dung và bảo toàn tiến độ

- `unitId`, `activityId` ổn định; mỗi bản publish có `unitVersion`, `activityVersion`. Roadmap step giữ snapshot mục tiêu, các activity bắt buộc, nội dung preview, cấu hình nguồn và thời lượng đã giao. Không đọc bản mới nhất để âm thầm đổi bài đang học.
- Sửa chính tả/nhãn không đổi yêu cầu học có thể giữ phiên bản. Đổi nội dung cần học, tập câu hoặc điều kiện completion bắt buộc tăng phiên bản; không cấp completion phiên bản mới bằng kết quả cũ.
- Completion UNIQUE `(userId, activityId, activityVersion)`. Unit COMPLETED khi tất cả activity bắt buộc trong **snapshot đã gán** đều DONE; review là cờ riêng, không đổi ngược COMPLETED.
- Roadmap mới được kế thừa completion cùng ID và phiên bản. Với bản nội dung mới, hiển thị bước chưa học dù bản cũ đã hoàn thành; lịch sử cũ vẫn xem được.
- Nút Đã học chỉ được phép với VOCAB/GRAMMAR_TIP, kiểm tra activity có trong snapshot được giao. Với VOCAB, yêu cầu phải kèm bảng đáp án đúng cho mọi từ trong snapshot, nếu không trả `VOCAB_PRACTICE_REQUIRED` và không ghi gì. Lưu `completionSource=ACKNOWLEDGED`; completion từ module nguồn lưu `SOURCE_SESSION`, không tráo hai loại.

### 7.7 Preview, điều chỉnh và đồng thời

- Preview giữ snapshot catalog/settings phía máy chủ, gắn user, có token không đoán được và hết hạn **15 phút**. Chưa có ACTIVE mới thì GET trả EMPTY; preview đọc bằng token riêng. Không hiện DRAFT như một lộ trình đã bắt đầu.
- Xác nhận gồm `previewToken`, `requestId`, `expectedRevision` nếu đang điều chỉnh. Server kiểm tra token thuộc user, còn hạn, settings hợp lệ và snapshot catalog chưa thay đổi; thay đổi catalog trả `CATALOG_CHANGED` để xem preview mới.
- Với request đã thành công, tra idempotency trước khi xét hạn preview: gọi lại vẫn trả bản đã tạo. Hai lần xác nhận cùng request ID trả cùng kết quả; cùng request ID khác payload bị từ chối. Ràng buộc một ACTIVE/user và lưu các bước trong giao dịch, không chỉ kiểm tra ở FE.
- Chỉ đổi phút/ngày: giữ roadmap và các step, tăng revision và tính lại TodayPlan chưa thực hiện. Không xếp lại hoặc tạo lại toàn bộ bước chỉ vì giảm thời gian.
- Đổi mục tiêu/mức nội dung: preview roadmap mới; khi xác nhận thì archive bản ACTIVE cũ và tạo bản mới trong cùng giao dịch. Giữ lịch sử và completion cùng phiên bản; bước đang làm của bản cũ vẫn xem được, phiên nguồn đã khởi tạo vẫn được hoàn tất/đối soát vào lịch sử cũ.
- Sau archive không launch mới từ roadmap cũ; Luyện lại mở từ roadmap ACTIVE hoặc khu luyện tự do. Tiến độ snapshot bản cũ không bị xóa.
- Cập nhật settings dùng `expectedRevision`; revision khác trả `CONFLICT_REVISION`, FE tải bản mới và yêu cầu xác nhận lại. Completion mới đến sau preview được hợp nhất theo dữ liệu hiện tại trong giao dịch, không ghi đè bằng bản tiến độ cũ của FE.

---

## 8. Dữ liệu cần cho riêng trang Lộ trình học

**Mô hình logic đề xuất, không phải yêu cầu tạo đúng các bảng dưới đây.** Nếu repository đã có `learning_path`, `learning_path_step`, `lesson` hoặc mô hình tương đương, **mở rộng và tái sử dụng**; tuyệt đối không triển khai song song hai hệ thống.

| Đối tượng logic | Trường quan trọng | Ghi chú |
|---|---|---|
| `roadmap_unit_catalog` | `id`, `goal_codes`, `content_level`, `title`, `objective`, `order_index`, `prerequisites` (ID + version), `estimated_minutes`, `status`, `version` | Có thể là JSON/seed cấu hình, không bắt buộc bảng riêng |
| `roadmap_activity_catalog` | `id`, `version`, `unit_id`, `unit_version`, `type`, `title`, `order_index`, `estimated_minutes`, `required`, `content_preview_json`, `source_type`, `source_config` | `source_config` có topicId, questionIds/versions hoặc scenarioKey thật; không lưu URL do người dùng tùy ý cung cấp; GRAMMAR_TIP chỉ cần preview |
| `learner_roadmap` | `id`, `user_id`, `goal_code`, `content_level`, `minutes_per_day`, `status`, `revision`, `created_at`, `updated_at` | Unique ACTIVE trên mỗi user |
| `learner_roadmap_step` | `id`, `roadmap_id`, `unit_id`, `unit_version`, `snapshot_json`, `order_index`, `selection_reason` | Tiến độ bước có thể dẫn xuất từ activity progress |
| `roadmap_activity_progress` | `id`, `user_id`, `activity_id`, `activity_version`, `state`, `source_kind`, `source_attempt_id` nullable, `completed_at` | UNIQUE(user_id, activity_id, activity_version); giữ completion đã hợp lệ, lần luyện sau lưu ở nguồn |
| `roadmap_launch` | `id`, `user_id`, `roadmap_id`, `step_id`, `activity_id`, `activity_version`, `purpose`, `source_kind`, `source_session_id`, `request_id`, `request_payload_hash`, `created_at` | UNIQUE(user_id, request_id), UNIQUE(source_kind, source_session_id); session được bind trong giao dịch tạo phiên |
| `roadmap_today_plan` và các mục | user/ngày/timezone, roadmap/revision, các activity/version và trạng thái mục | Lưu theo mục 6.4, không phải lịch học nhiều tuần |
| `roadmap_review_suggestion` (tùy chọn) | `id`, `user_id`, `target_activity_id`, `source_feedback_id`, `tag`, `state`, `created_at` | Chỉ cần nếu muốn lưu bỏ qua/đã xem, có thể dẫn xuất từ feedback trước |

### 8.1 Quan hệ logic

```text
RoadmapCatalogUnit 1 -- N RoadmapActivityCatalog
Learner 1 -- N LearnerRoadmap (tối đa 1 ACTIVE)
LearnerRoadmap 1 -- N LearnerRoadmapStep
LearnerRoadmapStep N -- 1 RoadmapCatalogUnit
Learner 1 -- N RoadmapActivityProgress
RoadmapActivityProgress N -- 1 RoadmapActivityCatalog (đúng activity_version)
Feedback/Attempt (hệ thống hiện tại) -- tham chiếu tùy chọn --> RoadmapActivityProgress
```

Các tên trên là yêu cầu dữ liệu logic; có thể gộp preview/TodayPlan items vào JSONB để giảm số bảng, nhưng phải giữ ràng buộc và khả năng cập nhật đồng thời. Không cần tạo bảng `LearningPathTemplate`, `LearningStage`, `UnitMastery`, `CriterionEvidence`, `LearningEvidence` hay bảng trung gian N–N chỉ để làm trang MVP. Nếu những đối tượng đó đã có trong repo, dev lập bảng ánh xạ sử dụng lại thay vì xóa/sửa tùy tiện.

### 8.2 Nguồn dữ liệu và phạm vi bảo mật

- Backend đối soát `sourceAttemptId` và xác minh theo liên kết giao bài ở mục 7.5, không chỉ cùng user và chủ đề.
- Dữ liệu nội dung chỉ xuất từ catalog **PUBLISHED**.
- `content_preview_json` là học liệu đã biên soạn, không được tạo mới tùy ý mỗi lần render.
- Phiên bản nội dung và tiến độ áp dụng quy tắc bắt buộc ở mục 7.6; không chuyển completion sang nội dung khác chỉ vì giữ cùng ID.
- Thời lượng ngày tính theo timezone hệ thống/ hồ sơ hiện có; không bắt người dùng nhập lại timezone trong thiết lập lộ trình.

---

## 9. Hợp đồng API tối thiểu cho trang (đề xuất)

> **Không bắt buộc đúng đường dẫn.** Dev phải xem router/actions hiện có rồi chọn Server Actions hoặc API Routes tương thích. Những API dưới đây chỉ là *hợp đồng hành vi* giữa FE và BE của trang Lộ trình; không tạo lại API của flashcard, phát âm, speaking, grader.

| Endpoint gợi ý | Vai trò | Dữ liệu chính |
|---|---|---|
| `GET /api/roadmap` | Chỉ đọc trạng thái và tổng quan | settings, progress, steps, today, reviews, supportedGoals |
| `POST /api/roadmap/preview` | Xem đề xuất trước khi lưu | `goalCode`, `contentLevel`, `minutesPerDay` |
| `POST /api/roadmap/confirm` | Xác nhận lộ trình | `previewToken`, `requestId`, `expectedRevision` khi điều chỉnh; theo mục 7.7 |
| `POST /api/roadmap/today-plan` | Tạo/đối soát kế hoạch ngày | Ngày do server tính; idempotent theo user/ngày, không nhận completion từ client |
| `POST /api/roadmap/activities/{id}/launch` | Bắt đầu/tiếp tục bài nguồn | stepId, activityVersion, requestId, purpose; server bind và trả launchId, sourceSessionId, nextUrl |
| `GET /api/roadmap/steps/{id}` | Chi tiết bước | objective, activities, trạng thái, link nguồn đã được xác minh |
| `POST /api/roadmap/activities/{id}/acknowledge` | Xác nhận đã xem kiến thức nhẹ | stepId, activityVersion; chỉ VOCAB/GRAMMAR_TIP được giao cho user; VOCAB kèm `answers` (từ → từ đã chọn) của bài luyện |
| `POST /api/roadmap/reviews/{id}/acknowledge` | Xác nhận ôn kiến thức nhẹ | review/today item của user, chỉ VOCAB/GRAMMAR_TIP; không sửa completion gốc |
| `POST /api/roadmap/reviews/{id}/dismiss` | Bỏ gợi ý ôn | Chỉ suggestion của user; idempotent, không hủy tiến độ |
| `PUT /api/roadmap/settings` | Điều chỉnh và cập nhật bước chưa học | settings mới + previewToken + requestId + `expectedRevision` |
| `POST /api/roadmap/sync-attempt` | Đối soát liên kết phiên nguồn | `launchId`; máy chủ đọc phiên và kiểm tra mục 7.5; không nhận `DONE` từ client |

### 9.1 Phân biệt trạng thái trong response

- `roadmapStatus`: ACTIVE/ARCHIVED; DRAFT chỉ thuộc preview. API tổng quan trả `roadmapStatus=null` khi chưa có roadmap.
- `pageState`: EMPTY, NO_CONTENT, READY hoặc ALL_STEPS_DONE. PROCESSING/ERROR của bài nguồn là trạng thái từng activity; không che toàn bộ trang khi vẫn còn việc khác.
- `step.status`: NOT_STARTED/IN_PROGRESS/COMPLETED; `reviewSuggested` là boolean riêng.
- `activity.status`: NOT_STARTED/IN_PROGRESS/DONE; `assessmentStatus`: null/WAITING_ASSESSMENT/ASSESSMENT_AVAILABLE/ASSESSMENT_FAILED.
- DTO có activityVersion, nguồn completion và thông tin liên kết cần hiển thị; không trả token xử lý nội bộ hoặc nội dung lỗi thô.

### 9.2 Ví dụ response tổng quan (rút gọn)

```json
{
  "roadmapStatus": "ACTIVE",
  "pageState": "READY",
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
    { "activityId": "a-vocab-02", "activityVersion": 1, "type": "VOCAB", "estimatedMinutes": 3 },
    { "activityId": "a-grammar-02", "activityVersion": 1, "type": "GRAMMAR_TIP", "estimatedMinutes": 2 },
    { "activityId": "a-speaking-02", "activityVersion": 1, "type": "SPEAKING", "estimatedMinutes": 7 }
  ],
  "reviews": []
}
```

### 9.3 Ví dụ chi tiết bước (rút gọn)

```json
{
  "id": "step-02",
  "unitId": "UNIT_A1_INTRO",
  "objective": "Tự giới thiệu bằng một số câu đơn giản",
  "status": "IN_PROGRESS",
  "activities": [
    {
      "id": "a-vocab-02",
      "activityVersion": 1,
      "type": "VOCAB",
      "title": "Từ vựng giới thiệu",
      "preview": { "words": ["name", "live", "hobby"] },
      "required": true,
      "canAcknowledge": true,
      "status": "DONE",
      "completionSource": "ACKNOWLEDGED"
    },
    {
      "id": "a-grammar-02",
      "activityVersion": 1,
      "type": "GRAMMAR_TIP",
      "title": "Mẫu câu giới thiệu",
      "preview": { "examples": ["My name is ...", "I live in ..."] },
      "required": true,
      "canAcknowledge": true,
      "status": "NOT_STARTED"
    },
    {
      "id": "a-speaking-02",
      "activityVersion": 1,
      "type": "SPEAKING",
      "title": "Nói giới thiệu bản thân",
      "sourceType": "TOPIC_PRACTICE",
      "sourceSummary": { "topicId": "example-topic-id", "questionCount": 2 },
      "assessmentStatus": null,
      "required": true,
      "canAcknowledge": false,
      "status": "NOT_STARTED"
    }
  ]
}
```

**Error codes:** `UNAUTHENTICATED` (401); `INVALID_PREFERENCE`, `INVALID_ACTIVITY_TYPE` (400); `RESOURCE_NOT_FOUND` (404, gồm truy cập chéo chủ sở hữu); `NO_CONTENT`, `UNSUPPORTED_LEVEL`, `RESOURCE_NOT_PUBLISHED`, `SOURCE_UNAVAILABLE`, `SOURCE_ATTEMPT_NOT_VALID`, `PREVIEW_EXPIRED`, `CATALOG_CHANGED`, `CONFLICT_REVISION` (409); `INTERNAL_ERROR` (500). Nguồn đang xử lý trả trạng thái chờ, không coi là lỗi request.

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
| TC-05 | Luyện đúng hết từ của VOCAB (gửi thiếu hoặc sai đáp án bị từ chối) | VOCAB DONE; GRAMMAR_TIP và SPEAKING chưa DONE nên step chưa hoàn thành |
| TC-06 | Truy cập chi tiết bước khác | Được xem; điều hướng nguồn đúng; không tự tăng progress |
| TC-07 | Nộp speaking và AI còn xử lý | Hiển thị chờ chấm; không tự nhận đã hoàn thành |
| TC-08 | Phiên COMPLETED, assessment hợp lệ, đúng user/launch/tập câu | Cập nhật đúng một SPEAKING activity; step chỉ COMPLETED khi VOCAB và GRAMMAR_TIP cũng đã làm |
| TC-09 | AI lỗi hoặc attempt không hợp lệ | Không hoàn thành SPEAKING; có hành vi thử lại phù hợp |
| TC-10 | Cùng attempt được sync hai lần | Progress chỉ tính một lần |
| TC-11 | Attempt của user khác hoặc khác sourceId | Bị từ chối; không sửa progress |
| TC-12 | Có tag lỗi đã ánh xạ activity | Review suggestion hiển thị kèm lý do và link |
| TC-13 | Tag không được hỗ trợ hoặc thiếu feedback | Không bịa bài ôn, không hiện tag suy luận |
| TC-14 | Thay đổi từ 15 sang 10 phút/ngày | Today gọn lại, progress lịch sử giữ nguyên |
| TC-15 | Đổi mục tiêu học | Archive roadmap cũ, tạo bản ACTIVE mới trong giao dịch; giữ lịch sử và kế thừa completion đúng phiên bản |
| TC-16 | Mở trang trên hai thiết bị, cập nhật cùng lúc | Không mất completion; settings dùng revision/conflict xử lý |
| TC-17 | Tất cả bước đã xong | Hiện ALL_STEPS_DONE + gợi ý ôn/tự do, không tự nâng CEFR |
| TC-18 | Roadmap có content thiếu link speaking hoặc unpublished | Bước không được đề xuất; cảnh báo content gap trong log |
| TC-19 | Học lại bài đã xong | Giữ completion cũ, attempt mới xuất hiện riêng trong lịch sử |
| TC-20 | Người dùng không đăng nhập gọi API | Từ chối theo Auth; không lộ dữ liệu của user khác |

| TC-21 | Hai hoạt động cùng topic, chỉ một hoạt động có launch vào phiên đã hoàn thành | Chỉ hoạt động được bind nhận DONE |
| TC-22 | Phiên luyện tự do trước khi có roadmap | Không tự hoàn thành activity dù cùng topic |
| TC-23 | Cùng activity ID nhưng phiên bản mới đổi tập câu | Không kế thừa DONE bản cũ; lịch sử cũ vẫn còn |
| TC-24 | Catalog chỉ ghi BEGINNER, chưa duyệt tập câu A1 | Không publish hoạt động A1 |
| TC-25 | Tiên quyết thiếu, bị thu hồi hoặc có vòng | Unit không được chọn; trả NO_CONTENT nếu còn dưới 3 unit hợp lệ |
| TC-26 | Refresh cùng ngày, rồi thay thời gian/ngày trên thiết bị khác | Plan cùng ngày giữ mục đã làm, chỉ cập nhật phần chưa làm theo revision |
| TC-27 | Quỹ thời gian 5 phút, mọi bài nói dài hơn ngân sách | Không cắt bài/khóa học; có lý do và lựa chọn chủ động học vượt thời lượng |
| TC-28 | Chỉ có tag TRAVEL/WORK, không có tag kỹ năng | Không tạo ôn lỗi từ tag chủ đề |
| TC-29 | Token preview hết hạn hoặc catalog đổi trước confirm | PREVIEW_EXPIRED/CATALOG_CHANGED; không tạo ACTIVE; xem lại preview |
| TC-30 | Confirm đã thành công, mất response, retry sau khi token hết hạn | Trả bản đã tạo qua idempotency, không tạo bản thứ hai |
| TC-31 | Tạo phiên lỗi trước khi commit liên kết | Không commit session thiếu liên kết; launch PENDING được giữ để retry cùng request ID an toàn |
| TC-32 | Đổi mục tiêu khi phiên cũ đang chấm | Phiên cũ đối soát vào lịch sử đúng snapshot; không gán sang hoạt động mới |
| TC-33 | Review kiến thức đã từng DONE và review nói có phiên cũ | Không tự hoàn thành review mới; cần xác nhận ôn riêng hoặc phiên mới đúng mục review |
| TC-34 | Gọi GET tổng quan/chi tiết nhiều lần | Không tạo completion, TodayPlan hoặc request ghi mới |
| TC-35 | Người dùng giả acknowledge cho SPEAKING hoặc step chưa được gán | Từ chối; không thay tiến độ |
| TC-36 | 1–2 unit hợp lệ / 3 unit hợp lệ / tất cả unit đã hoàn thành | Lần lượt NO_CONTENT / có preview / ALL_STEPS_DONE; không đòi thêm unit giả |

### Một luồng end-to-end bắt buộc trước khi demo

`Đăng nhập → /learning-path → chọn Giao tiếp A1, 15 phút/ngày → preview → xác nhận → mở Bước 1 → đọc từ/mẫu câu → mở bài luyện nói nguồn → nộp ghi âm → worker chấm theo flow hiện có → quay lại /learning-path → xem tiến độ + feedback → mở bước kế tiếp/ôn lại`.

---

---

## 12. Ghi chú cho Codex khi triển khai

> **Phạm vi tác vụ:** Chỉ triển khai/nâng cấp **trang Lộ trình học** và các phần data/backend tối thiểu phục vụ trang. **Không** tái thiết kế onboarding, AI assessment, lesson system, Quick Check hoặc các chức năng luyện tập độc lập. Phần mở rộng tối thiểu để tạo phiên từ tập câu đã kiểm tra và lưu liên kết giao bài được cho phép theo mục 2.1 và 7.5. Trước khi code, audit repo và mapping sang kiến trúc đã có. Nếu tên bảng/route trong tài liệu không tồn tại, không tự tạo đồng loạt; đề xuất cách ánh xạ đơn giản nhất và thay đổi cần thiết. Các nội dung ngữ pháp/vocabulary preview là học liệu ngắn được biên soạn, không yêu cầu sinh bằng AI. Khi có chức năng nguồn chưa hỗ trợ, ẩn hoạt động hoặc dùng preview tĩnh, không fake kết quả. Mỗi phần mới phải có kiểm thử trạng thái và quyền truy cập.

**Ranh giới cuối cùng:** Trang Lộ trình học là **lớp điều phối và theo dõi học tập**; việc học/chấm từng kỹ năng vẫn thuộc các module đã có. Đây là chức năng của đồ án, không phải đặc tả cho một nền tảng e-learning mới.
