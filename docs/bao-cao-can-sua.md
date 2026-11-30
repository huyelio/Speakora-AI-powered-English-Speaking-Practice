# Các điểm cần sửa trong báo cáo đồ án

Đối chiếu `docs/Báo cáo đồ án.pdf` với mã nguồn và migrations ngày 2026-11-29. Khi báo cáo và mã nguồn khác nhau, mã nguồn là đúng. Số mục và số bảng theo bản PDF.

`docs/bao-cao-tot-nghiep.tex` trong repo cũ hơn bản PDF, vì vậy cần sửa trong bản nguồn của PDF.

## 1. Lộ trình học

### 1.1 Số bước

| | |
|---|---|
| **Báo cáo** | Nhánh A1 "có ít nhất sáu bước" (§3.4.2); "số bước … phụ thuộc vào nhu cầu" (§1.4). |
| **Mã nguồn** | Mỗi lộ trình có từ 3 đến 10 bước. Nếu có ít hơn 3 bước thì hệ thống báo chưa có lộ trình. Lộ trình A1 "Giao tiếp hằng ngày" có **9 bước**: 6 bước biên soạn sẵn, cộng 3 bước tạo tự động cho các chủ đề nhà cửa, mua sắm và phương tiện. Bước tạo tự động là bước dành cho những chủ đề của mục tiêu mà các bước biên soạn chưa có. |
| **Mức lệch** | Nhẹ |
| **Đề xuất** | "Lộ trình gồm từ 3 đến 10 bước tùy nội dung khả dụng. Với mục tiêu Giao tiếp hằng ngày ở mức A1, lộ trình gồm sáu bước biên soạn và các bước được tạo cho những chủ đề còn lại của mục tiêu." |

### 1.2 Mô hình người học: cách xác định điểm yếu (§3.3)

| | |
|---|---|
| **Báo cáo** | Trang lộ trình dùng "nhãn phản hồi đã có", tức `recommendation_tags` do mô hình gắn. |
| **Mã nguồn** | Hệ thống tự suy ra điểm yếu bằng quy tắc và **không đọc nhãn của mô hình**:<br>• **Từ vựng, ngữ pháp, trôi chảy/mạch lạc:** một tiêu chí bị ghi nhận là yếu khi mức CEFR của tiêu chí thấp hơn mức nội dung, hoặc khi phản hồi có câu sửa thật trích từ bài làm. Câu sửa chỉ đổi chữ hoa hay dấu câu không được tính. Câu sửa cũng bị bỏ qua nếu mức của tiêu chí cao hơn mức nội dung, vì khi đó nó chỉ là một cách nói hay hơn.<br>• **Phát âm:** lấy từ bài nói (từ có độ chính xác dưới 70, hoặc âm tiết dưới 70, thiếu hay thừa âm) và từ phiên luyện phát âm từ (tổng dưới 80 hoặc âm tiết dưới 70). Một lượt bị coi là yếu khi có ít nhất 2 từ yếu.<br>• **Gộp nhiều lượt:** một kỹ năng là yếu khi yếu ở ít nhất 2 trong 5 lượt gần nhất của kỹ năng đó. Mỗi kết luận lưu lại mã bài và bằng chứng.<br>• Độ trôi chảy và mạch lạc dùng chung một tiêu chí, nên không tách riêng được.<br>• Lượt thiếu dữ liệu không được tính là yếu.<br>• Điểm yếu chỉ dẫn tới gợi ý ôn và không thay đổi cấu trúc lộ trình. |
| **Mức lệch** | Nhiều |
| **Đề xuất** | "Kỹ năng cần cải thiện được suy ra bằng quy tắc, không do mô hình tự gắn nhãn: một tiêu chí được ghi nhận khi mức ước lượng thấp hơn mức nội dung hoặc khi phản hồi có câu sửa trích từ bài làm. Với phát âm, một lượt được ghi nhận khi có từ hai từ cần luyện lại. Kỹ năng chỉ được xem là cần cải thiện khi lặp lại ở ít nhất hai trong năm lượt gần nhất; mỗi kết luận giữ mã bài và tiêu chí làm bằng chứng. Độ trôi chảy và mạch lạc dùng chung một tiêu chí nên không được tách riêng. Lượt thiếu dữ liệu không được tính là yếu. Điểm cần cải thiện chỉ dùng để đề xuất bài ôn, không thay đổi cấu trúc lộ trình." |

### 1.3 Cơ sở dữ liệu (viết lại Bảng 58–61 và thêm 1 bảng)

| Báo cáo | Mã nguồn | Việc cần sửa |
|---|---|---|
| Bảng 58 `learning_paths`: các bước nằm trong `steps_snapshot` JSONB; có cột `daily_minutes` | **`learner_roadmaps`**: `id`, `user_id`, `goal_code` (9 mục tiêu), `content_level` (A1–C2), `minutes_per_day` (5/10/15/20/30), `catalog_version`, `status` (ACTIVE/ARCHIVED), `revision`, `request_id`, `request_hash`, `created_at`, `updated_at`, `archived_at`. Mỗi người học chỉ có một lộ trình ACTIVE; `unique(user_id, request_id)`.<br>**`learner_roadmap_steps`**: `id`, `roadmap_id`, `unit_id`, `unit_version`, `order_index`, `selection_reason` (GOAL_MATCH/CORE_FOUNDATION), `snapshot` JSONB, `created_at`; `unique(roadmap_id, unit_id)` và `unique(roadmap_id, order_index)`. | Đổi tên bảng, tách thành 2 bảng |
| Bảng 59 `roadmap_activity_progress`: có `state` NOT_STARTED/IN_PROGRESS/DONE | Bảng **chỉ lưu bản ghi đã hoàn thành**; các trạng thái khác được suy ra khi đọc. Cột: `id`, `user_id`, `activity_id`, `activity_version` (INTEGER), `activity_type` (VOCAB/GRAMMAR_TIP/SPEAKING), `completion_source` (ACKNOWLEDGED/SOURCE_SESSION), `source_kind`, `source_session_id`, `completed_at`. Ràng buộc `unique(user_id, activity_id, activity_version)`; mỗi phiên nguồn chỉ hoàn thành được một hoạt động. | Bỏ `state`, sửa danh sách cột |
| Bảng 60 `roadmap_launches`: có `path_id`, `step_id` TEXT, `state` PENDING/BOUND, `payload_hash` | Cột: `id`, `user_id`, `roadmap_id`, `step_id` (UUID, khóa ngoại), `activity_id`, `activity_version`, `purpose` (INITIAL/REPEAT/REVIEW), `source_kind`, `practice_session_id` (NOT NULL, UNIQUE), `question_codes[]`, `request_id`, `request_hash`, `review_source_session_id`, `review_tag`, `created_at`. Lần mở và phiên nói được tạo trong cùng một giao dịch, nên bảng không có trạng thái PENDING. | Bỏ `state`, sửa danh sách cột |
| Bảng 61 `roadmap_daily_plans`: có `path_id`, `path_revision`, `items_snapshot` | Cột: `id`, `user_id`, `local_date`, `timezone_snapshot`, `roadmap_id`, `roadmap_revision`, `minutes_per_day`, `revision`, `items`, `created_at`, `updated_at`; `unique(user_id, local_date)`. | Đổi tên cột |
| Không có | **`roadmap_review_completions`** (bảng mới) gồm các cột: `id`, `user_id`, `roadmap_id`, `step_id`, `target_activity_id`, `target_activity_version`, `target_type` (VOCAB/GRAMMAR_TIP/SPEAKING/PRONUNCIATION), `tag` (VOCABULARY/GRAMMAR/FLUENCY/COHERENCE/PRONUNCIATION), `source_session_id`, `completion_source` (ACKNOWLEDGED/SOURCE_SESSION/PRONUNCIATION_SESSION), `review_session_id`, `review_pronunciation_session_id`, `completed_at`. Ràng buộc: `unique(user_id, source_session_id, target_activity_id)`, và mỗi phiên luyện phát âm chỉ đóng được một gợi ý ôn. | Thêm bảng |
| `xp_events` | Thêm loại `ROADMAP_ACTIVITY` (+10) và `ROADMAP_STEP` (+30), cùng cột `roadmap_step_id`. | Bổ sung |

### 1.4 API, giao diện, sơ đồ tuần tự

| Mục | Báo cáo | Mã nguồn | Việc cần sửa |
|---|---|---|---|
| Bảng 62 | Không có API của lộ trình | `POST /api/learning-path/preview`, `POST /api/learning-path/confirm`, `PATCH /api/learning-path/settings`, `POST /api/learning-path/sync`, `POST /api/learning-path/reviews`, `POST /api/learning-path/reviews/pronunciation`, `POST /api/learning-path/activities/:id/acknowledge`, `POST /api/learning-path/activities/:id/launch` | Thêm 8 dòng |
| §5.1.6 Giao diện hệ thống | Chỉ có tiêu đề | Gồm: trang thiết lập và xem trước lộ trình (có lý do chọn bước); trang lộ trình dạng con đường kèm thẻ "Hôm nay học gì?"; trang bước với các tab việc, mục "Luyện thêm" và hộp ôn (có cả ôn phát âm kèm danh sách từ); màn hình thưởng XP; thẻ lộ trình trên dashboard; thông báo khi đã hoàn thành mọi bước. | Chụp màn hình và viết mô tả |
| §4.6.13 | Có tiêu đề nhưng chưa có biểu đồ tuần tự UC-13 | Luồng: preview → confirm → launch phiên nói → sync ghi hoàn thành → lập kế hoạch ngày | Vẽ biểu đồ |

## 2. Các phần khác

| Mục | Báo cáo | Mã nguồn | Mức lệch | Đề xuất |
|---|---|---|---|---|
| UC-05; bảng `practice_sets`, `practice_set_questions` | Quản lý bộ đề IELTS | Mã nguồn không có hai bảng này. Admin chỉ quản lý câu hỏi và chủ đề; phiên IELTS lấy câu từ ngân hàng theo phân bố Part. | Nhiều | Viết lại UC-05 thành "Quản lý ngân hàng câu hỏi IELTS" và xóa đặc tả hai bảng này. Nếu báo cáo bắt buộc phải có bộ đề thì phải làm thêm code. |
| Bảng `account_statuses` | Trạng thái ACTIVE/DISABLED | Dùng bảng `user_account_locks`, mỗi lần khóa là một bản ghi | Nhiều | Đổi tên bảng và sửa danh sách cột |
| Bảng 62, phần TTS | `POST /api/speech/tts`, `V/:sid/tts`, `R/:sid/tts` | Chỉ có một route `GET /api/tts` | Nhẹ | Gộp thành một dòng |
| Bảng 62, các API còn thiếu | – | `/api/vocabulary-learning/*`, `/api/grammar/items/:id/learned`, `/api/questions/random`, `/api/admin/*` | Thiếu | Bổ sung |
| CSDL | Không có `grammar_progress` | Có bảng `grammar_progress` để lưu bài ngữ pháp đã học | Thiếu | Thêm đặc tả bảng |
| §3.2.5 | "Không quy đổi điểm phát âm sang CEFR" | Biểu đồ kỹ năng ở trang hồ sơ có quy đổi điểm Azure sang CEFR (`pronunciationLevel`) | Mâu thuẫn | Sửa thành: "…ngoại trừ biểu đồ kỹ năng ở hồ sơ, nơi mức phát âm là ước lượng sơ bộ từ độ chính xác, không dùng cho lộ trình." Cách khác là bỏ phần quy đổi trong code. |
| Chương 5 (5.1.4–5.2.4) và chương 6 | Chỉ có tiêu đề | – | Thiếu | Viết nội dung. Có thể dùng kết quả kiểm thử: 891 unit test, 3 kịch bản e2e trên trình duyệt. |
