# Phân tích thiết kế nghiệp vụ: Trang "Đề xuất lộ trình học giao tiếp Tiếng Anh"

| Thông tin | Nội dung |
|---|---|
| Hệ thống | Học nói Tiếng Anh |
| Chức năng | Đề xuất & theo dõi lộ trình học cá nhân hóa |
| Phiên bản tài liệu | **3.0** (tích hợp hiện trạng chấm điểm, kịch bản 11 mục tiêu, thang đánh giá nội bộ) |
| Ngày | 05/11/2026 |
| Đối tượng đọc | Dev (FE/BE), QA, UI/UX, Đội nội dung, Đội học thuật |

---

## 0. Tóm tắt thay đổi so với v2.0

| # | Thông tin mới | Hệ quả với v2.0 | Quyết định v3.0 | Mục |
|---|---|---|---|---|
| 1 | Chấm bài nói hiện là **nhận xét định tính theo từng kỹ năng**, không có điểm số. Bài thi IELTS có band | Mọi ngưỡng 0–100 của v2.0 không có dữ liệu để chạy | Chuẩn hóa đầu ra bộ chấm thành **mức 0–3 theo từng tiêu chí** (kèm nhận xét để hiển thị). Viết lại toàn bộ ngưỡng theo thang mới. **Band IELTS tách riêng**, không quy đổi từ thang nội bộ | 5.7, 5.8, 7 |
| 2 | Được phép thiết kế thang chấm cho test đầu vào | v2.0 chỉ coi cấp A1–C2 là tạm thời | **Quick Check v2** theo bậc thang nhiệm vụ A1→C1, chấm cùng thang 0–3, đầu ra có mức theo tiêu chí để làm baseline ban đầu | 7.4 |
| 3 | Kịch bản 11 mục tiêu: **dùng chung kho nội dung**, cấp độ **gắn với nhiệm vụ**, nội dung xây đầu tiên ở **A1–B2** | `goal_catalog` kiểu "kịch bản + cấp đích" không còn đủ; "chế độ C2" không còn đúng | Mô hình **Bài học dùng chung + Nhiệm vụ theo mục tiêu**; `goal_entry_level` **dẫn xuất từ nội dung**; C1–C2 lưu hồ sơ nhưng **không sinh lộ trình** | 5.2, 6 |
| 4 | Một bước/ngày có thể chứa nhiều nội dung; không cố định 1 chủ đề = 4 ngày | Lịch xếp sẵn "1 bước = 1 bài = 1 slot" không phù hợp | **Phiên học dựng động** theo ngân sách thời gian; **Bước = một mục tiêu giao tiếp** | 3, 5.5, 8.2 |
| 5 | "Đạt" nghĩa là đạt mục tiêu bài luyện, **không** đồng nghĩa đạt cấp CEFR | v2.0 "đạt chặng → cập nhật cấp độ" dễ gây hiểu sai | Quy tắc diễn đạt và nhãn "ước lượng"; cấp độ chỉ đổi qua 3 đường (BR-69) | 5.7 |
| 6 | Không dùng số buổi học để kết luận tăng năng lực | KPI "mức tăng điểm", chuỗi ngày dễ bị diễn giải sai | Đo tiến bộ bằng **nhiệm vụ tương đương**; số buổi chỉ là chỉ số tương tác | 5.7, 15 |
| 7 | Kết quả rà soát kịch bản | | Chốt phần khung, **còn 10 điểm cần bổ sung** trước khi khóa bản cuối | 16.1 |

---

## 1. Tổng quan

### 1.1 Mục tiêu
Tạo cho mỗi học viên một lộ trình học cá nhân hóa từ trình độ hiện tại đến mục tiêu, hiển thị rõ ràng, tự điều chỉnh theo kết quả học thực tế và duy trì thói quen học đều đặn.

### 1.2 Hiện trạng dữ liệu (theo mã nguồn và xác nhận mới nhất)

| Dữ liệu | Hiện trạng | Dùng như thế nào |
|---|---|---|
| Quick Check | Trả `estimated_cefr` (A1–C2), `feedback`, `recommendation`; chưa có mức theo tiêu chí | Nâng cấp thành bậc thang nhiệm vụ (7.4); giữ nguyên 3 trường cũ, **chỉ thêm trường mới** |
| Chấm bài nói theo chủ đề | Nhận xét định tính theo từng kỹ năng, không số | Chuẩn hóa thành mức 0–3 theo tiêu chí (7.3); giữ nhận xét để hiển thị |
| Bài thi IELTS | Có band | Dùng riêng cho nhánh IELTS, không suy ra từ thang nội bộ |
| Mục tiêu học | Chọn nhiều, 11 mục tiêu | Làm rõ thêm ở S01 |
| Chủ đề yêu thích | Chọn nhiều | Nhóm nội dung Interest |
| Roadmap, luyện tập tự do | Đã có: tiên quyết bắt buộc, luyện tập tự do, bỏ qua ≠ hoàn thành | Mở rộng, không tạo song song |
| Quỹ thời gian học | Chưa có | Thu thập ở S01 |

### 1.3 Phạm vi
**Trong phạm vi (MVP):** làm rõ mục tiêu và quỹ thời gian; sinh lộ trình; Quick Check v2; hiệu chuẩn và baseline theo tiêu chí; phiên học dựng động; ghi nhận tiến độ từ luyện tập tự do; Kiểm tra vượt bước; thích ứng; ôn tập ngắt quãng; kiểm tra cuối chặng; tái tạo; **Content Readiness**; chuẩn hóa đầu ra bộ chấm.

**Nội dung MVP: A1–B2.** C1–C2 có thể nằm trong hồ sơ nhưng chỉ sinh lộ trình khi có bài phù hợp.

**Ngoài phạm vi:** thanh toán, cộng đồng, quy đổi thang nội bộ sang điểm thi, nội dung C1–C2, lộ trình theo ngành nghề chuyên sâu, mô hình học máy.

### 1.4 Nguyên tắc thiết kế
| Mã | Nguyên tắc |
|---|---|
| P1 | **Cấp độ gắn với nhiệm vụ**, không gắn cố định với mục tiêu ("Du lịch ≠ B1") |
| P2 | **"Đạt" = đạt mục tiêu của bài luyện**, không đồng nghĩa đạt cấp CEFR |
| P3 | **Không** quy đổi thang nội bộ sang điểm IELTS/TOEIC |
| P4 | Tiến bộ đo bằng so sánh **nhiệm vụ tương đương**, không bằng số buổi học |
| P5 | Không dán nhãn cấp cao hơn nội dung thực có (không gọi bài B2 là lộ trình C1) |
| P6 | Một phiên học có thể chứa nhiều nội dung; **không cố định** 1 chủ đề = N ngày |
| P7 | Bỏ qua một bước **không** tự được tính hoàn thành |

### 1.5 Thuật ngữ
| Thuật ngữ | Giải thích |
|---|---|
| Lộ trình (Learning Path) | Kế hoạch học tổng thể của 1 học viên |
| Chặng (Stage) | Một cấp CEFR trong lộ trình (A1–B2 ở MVP) |
| Bài học (Lesson) | Nội dung **dùng chung** (từ vựng, mẫu câu, hội thoại mẫu), phục vụ nhiều mục tiêu |
| Nhiệm vụ (Practice task) | Bài thực hành nói gắn với 1 bài học, có cấp CEFR, mục tiêu giao tiếp và tiêu chí chấm riêng; **có thể có biến thể theo mục tiêu** |
| Bước (Step) | Một **mục tiêu giao tiếp** cần đạt, được xác nhận bằng 1 nhiệm vụ |
| Phiên học (Session) | Kế hoạch học của 1 ngày, **dựng động**, gồm nhiều mục |
| Mục (Item) | Thành phần của phiên: INPUT, PRACTICE, REVIEW, CALIBRATION |
| Rubric | Bộ tiêu chí chấm gắn với nhiệm vụ: `GENERAL_5`, `IELTS_4`, `TOEIC_SPEAKING` |
| Mức (Level 0–3) | Thang nội bộ cho từng tiêu chí (7.1) |
| Nhiệm vụ tương đương | Nhóm nhiệm vụ cùng cấp, cùng độ khó, dùng để so sánh tiến bộ |
| Hiệu chuẩn (Calibration) | 3 nhiệm vụ đầu để xác nhận cấp xuất phát |
| Kiểm tra vượt bước | Nhiệm vụ kiểm tra để hoàn thành/mở bước mà không cần học |
| `roadmap_ready` | Cờ cho biết nhiệm vụ đủ metadata để engine được dùng |

---

## 2. Các tác nhân

| Tác nhân | Vai trò |
|---|---|
| Học viên | Làm rõ mục tiêu, xem/xác nhận/điều chỉnh, học theo lộ trình hoặc luyện tập tự do |
| Hệ thống (Engine) | Sinh lộ trình, dựng phiên học, hiệu chuẩn, thích ứng, lên lịch ôn tập |
| Bộ chấm (Grader) | Chấm nhiệm vụ, trả mức 0–3 theo tiêu chí và nhận xét |
| Quản trị nội dung | Biên soạn bài học/nhiệm vụ, gắn metadata, theo dõi độ phủ |
| Quản trị hệ thống | Cấu hình ngưỡng, xem báo cáo |

---

## 3. Hình dung tổng thể lộ trình

```
Lộ trình (Learning Path)
 └─ Chặng (Stage)          ← 1 cấp CEFR (A1–B2); kết thúc bằng kiểm tra chặng
     └─ Bước (Step)        ← 1 mục tiêu giao tiếp, xác nhận bằng 1 nhiệm vụ thực hành

Phiên học (Session, theo ngày, DỰNG ĐỘNG)
 └─ Mục (Item): INPUT | PRACTICE | REVIEW | CALIBRATION
     (mục lấy từ nhiều bước khác nhau, tùy ngân sách thời gian và kết quả trước đó)

Luyện tập tự do (song song, luôn mở) ──kết quả phù hợp──► cập nhật tiến độ Bước
```

- Một **bài học dùng chung** (ví dụ "Giới thiệu bản thân") có nhiều **nhiệm vụ theo mục tiêu**: Giao tiếp, Kết bạn, Phỏng vấn dùng cùng phần Input nhưng thực hành khác nhau. Phần Input chỉ học **một lần**.
- Chu trình Input → Practice → Produce → Feedback là cấu trúc **mục** trong 1 bước, nhưng **không** quy định số ngày. Một ngày có thể xong cả 4 phần; một bước khó có thể kéo qua nhiều ngày.
- Tỷ trọng nội dung (cấu hình được, trên các nhiệm vụ `roadmap_ready`): Core 40%, Goal 40%, Interest 20%. Không tính: hiệu chuẩn, bổ trợ, ôn.

---

## 4. Luồng nghiệp vụ

### 4.1 Tổng quan
```
[Đã đăng ký: Quick Check + mục tiêu + chủ đề]
        │
        ▼
 (1) Vào trang Lộ trình (chưa có lộ trình ACTIVE)
        │  cấp xuất phát > B2 ──► thông báo "chưa có nội dung" + luyện tập tự do (BR-15)
        ▼
 (2) S01: xem hồ sơ → làm rõ mục tiêu → cấp đích (tùy chọn) → quỹ thời gian
        ▼
 (3) Engine sinh lộ trình NHÁP (cấp xuất phát = PROVISIONAL)
        ▼
 (4) Xem tổng quan → tinh chỉnh → Xác nhận
        ▼
 (5) Hiệu chuẩn: 3 nhiệm vụ đầu → xác nhận/điều chỉnh cấp
        ▼
 (6) Vòng lặp: dựng PHIÊN HỌC hôm nay → học/luyện tập → chấm (0–3) → cập nhật tiến độ + baseline → thích ứng
        ▼
 (7) Cuối chặng: kiểm tra → đạt: mở chặng mới │ chưa đạt: bài củng cố
```

### 4.2 Luồng 1: Tạo lộ trình lần đầu
1. Học viên mở trang "Lộ trình học"; hệ thống kiểm tra chưa có lộ trình `ACTIVE`.
2. Kiểm tra đầu vào (BR-01…05) và phạm vi hỗ trợ (BR-15).
3. S01 hiển thị 4 khối: hồ sơ hiện có (kèm nhận xét Quick Check), làm rõ mục tiêu, cấp đích (tùy chọn), quỹ thời gian.
4. Bấm "Tạo lộ trình" → engine chạy thuật toán 8.1, lưu bản **DRAFT**.
5. Hiển thị tổng quan: cấp xuất phát (nhãn "ước lượng"), cấp đích và nguồn của nó, số chặng/bước, ngày **dự kiến**, cảnh báo.
6. Học viên tinh chỉnh → tính lại; bấm "Bắt đầu học" → `ACTIVE`.

### 4.3 Luồng 2: Hiệu chuẩn
Ba nhiệm vụ đầu tiên là `CALIBRATION` ở cấp xuất phát. Xong thì tính `calibration_avg` (BR-66): lệch thì đề xuất đổi cấp (cần học viên đồng ý → tái tạo), phù hợp thì `level_status = CONFIRMED`.

### 4.4 Luồng 3: Phiên học hằng ngày và luyện tập tự do
- **Bài hôm nay** do engine dựng lúc học viên mở app (8.2), không xếp sẵn từ trước.
- Sau mỗi PRACTICE, engine **mới quyết định** thêm mục ôn/bổ trợ hay chuyển sang bước kế (BR-70/71).
- **Luyện tập tự do:** nội dung nào cũng truy cập được; kết quả đi qua quy tắc ghi nhận BR-52…54.

### 4.5 Luồng 4: Thích ứng
Sau mỗi nhiệm vụ, engine đối chiếu mức theo tiêu chí (5.8): giữ nguyên, thêm mục ôn, chèn mục bổ trợ, đề xuất Kiểm tra vượt bước hoặc học lại. Mọi thay đổi ghi log và thông báo; đề xuất đổi cấu trúc cần học viên đồng ý.

### 4.5b Luồng Kiểm tra cuối chặng
Đủ điều kiện (BR-78) → `PENDING_ASSESSMENT` → làm bài kiểm tra chặng → kết quả theo BR-79…81. Cách diễn đạt: "**Hoàn thành chặng B1**", không khẳng định "đạt trình độ B1" (P2).

### 4.6 Luồng 5: Tái tạo lộ trình
Kích hoạt khi: đổi mục tiêu/chủ đề/quỹ thời gian; đồng ý đổi cấp sau hiệu chuẩn; làm lại Quick Check; nghỉ ≥ 30 ngày; học viên chủ động. Tạo **version mới**, bản cũ `REPLACED`, giữ lịch sử và bước đã hoàn thành (BR-37).

### 4.7 Ngoại lệ về dữ liệu đầu vào

| Tình huống | Xử lý |
|---|---|
| Chưa có Quick Check | Cho chọn: làm Quick Check hoặc tự chọn cấp (`SELF_DECLARED`); hiệu chuẩn bắt buộc |
| `estimated_cefr` là C1/C2 | **Không sinh lộ trình** (BR-15); thông báo, mở luyện tập tự do, ghi `LEVEL_NOT_SUPPORTED` |
| `estimated_cefr` = B2 | Chế độ `CONSOLIDATE` (BR-16) |
| Mục tiêu chưa có nhiệm vụ ở cấp người học | Phần Goal chuyển sang Core, thông báo "Mục tiêu X mở từ cấp Y" (BR-27) |
| Chọn TOEIC nhưng không chọn Speaking | Thông báo ngoài phạm vi, phần chia chuyển sang Core (BR-28) |
| Mục tiêu IELTS/band đích vượt nội dung hiện có | Cắt cấp đích theo BR-12, thông báo rõ |
| Chưa có mục tiêu | Mặc định "Giao tiếp", thông báo |
| Không có chủ đề yêu thích | Bỏ nhóm Interest, chia lại tỷ trọng |
| Quick Check quá cũ (> 90 ngày) | Gợi ý làm lại, vẫn cho tiếp tục |
| Đã có lộ trình `ACTIVE` | Vào thẳng S03 |
| Lộ trình `PAUSED` | Nút "Tiếp tục", áp dụng BR-91…93 |

---

## 5. Quy tắc nghiệp vụ

> Mọi ngưỡng là **giá trị mặc định giả định**, lưu trong `recommendation_rule_config`, quản trị chỉnh được mà không cần sửa code.

### 5.1 Điều kiện đầu vào
| Mã | Quy tắc |
|---|---|
| BR-01 | Bắt buộc có cấp độ hiện tại: `estimated_cefr` hoặc tự khai báo |
| BR-02 | Bắt buộc có quỹ thời gian (phút/ngày, ngày/tuần) |
| BR-03 | Mục tiêu và chủ đề lấy từ hồ sơ; thiếu thì áp dụng mục 4.7 |
| BR-04 | Mỗi học viên tối đa 1 lộ trình `ACTIVE` |
| BR-05 | `feedback`/`recommendation` của Quick Check chỉ để hiển thị |

### 5.2 Cấp độ xuất phát, cấp đích, phạm vi hỗ trợ
| Mã | Quy tắc |
|---|---|
| BR-10 | Cấp xuất phát = `estimated_cefr`, `level_status = PROVISIONAL` cho tới khi hiệu chuẩn xong |
| BR-11 | Chỉ sinh lộ trình ở các cấp có nhiệm vụ `roadmap_ready`. MVP: `content.max_supported_level` = **B2** |
| BR-12 | Cấp đích theo thứ tự ưu tiên: **(1)** học viên tự chọn; **(2)** mục tiêu thi có điểm/band → quy đổi theo `exam_score_to_cefr`; **(3)** `goal_entry_level` của **mục tiêu chính** nếu cao hơn cấp xuất phát; **(4)** mặc định = xuất phát + 1. Kết quả luôn bị cắt tối đa bằng `max_supported_level` |
| BR-13 | **Không** suy cấp đích từ tên mục tiêu. `goal_entry_level` chỉ lấy từ dữ liệu nhiệm vụ đã gắn thẻ (cấp thấp nhất có nhiệm vụ `roadmap_ready` của mục tiêu đó) |
| BR-14 | Nhiều mục tiêu: BR-12(3) chỉ xét mục tiêu chính; mục tiêu phụ không nâng cấp đích |
| BR-15 | Cấp xuất phát > `max_supported_level` (C1, C2): **không sinh lộ trình**; hiển thị thông báo và mở luyện tập tự do. **Không** dùng bài B2 gán nhãn C1 |
| BR-16 | Cấp xuất phát = `max_supported_level` (B2): chế độ `CONSOLIDATE` = "Củng cố & mở rộng B2 theo mục tiêu", nhãn B2, **không có cổng lên cấp** |
| BR-17 | Cấp đích cách xuất phát ≥ 3 cấp → cảnh báo "mục tiêu xa", chỉ sinh chi tiết `path.detail_stages` (2) chặng đầu |

> `exam_score_to_cefr` (quy đổi band/điểm thi → CEFR) chưa có; cần nguồn chính thức do đội học thuật cung cấp. Chưa có thì BR-12(2) không chạy, S01 yêu cầu học viên tự chọn cấp đích.

### 5.3 Làm rõ mục tiêu, nhiều mục tiêu, giới hạn từng mục tiêu
| Mã | Quy tắc |
|---|---|
| BR-20 | Mỗi mục tiêu có thông tin làm rõ theo `goal_catalog` (6.3) |
| BR-21 | Chọn ≥ 2 mục tiêu → bắt buộc chọn **1 mục tiêu chính** |
| BR-22 | Mục tiêu chính bắt buộc làm rõ; mục tiêu phụ tùy chọn |
| BR-23 | Nhóm Goal chia: mục tiêu chính 60%, phụ chia đều 40% |
| BR-24 | Nhóm Interest chia đều, tối đa 5 chủ đề, ưu tiên chủ đề có độ phủ ở cấp đó |
| BR-25 | Chủ đề trùng Goal/Interest chỉ xuất hiện 1 lần, phần thừa chuyển sang Core |
| BR-26 | Tỷ trọng 40/40/20 cấu hình được |
| BR-27 | Mục tiêu chưa có nhiệm vụ ở cấp người học hoặc chưa đủ độ phủ → phần Goal chuyển sang Core, thông báo "Mục tiêu X mở từ cấp Y / đang bổ sung", ghi `CONTENT_GAP` |
| BR-28 | **TOEIC:** chỉ xây nhánh khi học viên chọn kỹ năng **Speaking**; kỹ năng khác thông báo ngoài phạm vi |
| BR-29 | **Du học và định cư:** chỉ luyện giao tiếp; hiển thị lưu ý không bao gồm luyện thi chứng chỉ (chọn IELTS/TOEIC nếu cần) |

### 5.4 Chọn và sắp xếp nội dung
| Mã | Quy tắc |
|---|---|
| BR-30 | Engine chỉ dùng nhiệm vụ `roadmap_ready` |
| BR-31 | Cấp độ dùng `practice_task.cefr_level` (A1–C2). Nhóm thô `BEGINNER/INTERMEDIATE/ADVANCED` chỉ hỗ trợ gắn thẻ |
| BR-32 | Với mỗi bài học dùng chung, chọn **biến thể nhiệm vụ** khớp mục tiêu: chính → phụ → chung. Phần INPUT của bài học chỉ học 1 lần (`lesson_input_done`) |
| BR-33 | Tôn trọng tiên quyết, sắp xếp topological, chặn `roadmap_ready` nếu có vòng tiên quyết |
| BR-34 | Không xếp quá 3 bước liên tiếp cùng loại (Core/Goal/Interest) |
| BR-35 | Mỗi chặng 12–30 bước + 1 bài kiểm tra chặng; thiếu nội dung thì ít hơn, kèm cảnh báo |
| BR-36 | Một cặp (cấp, mục tiêu) chỉ được dùng khi có ≥ `coverage.min_tasks_per_goal_level` (6) nhiệm vụ `roadmap_ready`; thiếu thì xử lý theo BR-27 |
| BR-37 | Tái tạo: bước đã hoàn thành không đưa vào lại |

### 5.5 Phiên học và ước tính thời gian (dựng động)
| Mã | Quy tắc |
|---|---|
| BR-40 | Ngân sách phiên = `minutes_per_day`, áp dụng cho các ngày học đã chọn |
| BR-41 | Thứ tự ưu tiên khi dựng phiên: **(1)** ôn đến hạn (≤ `review.max_per_day` mục và ≤ `review.max_share` = 30% ngân sách); **(2)** tiếp tục bước `IN_PROGRESS`; **(3)** bước `OPEN` kế tiếp theo hàng đợi (đã thỏa tiên quyết); **(4)** mục bổ trợ/chèn thích ứng. Một PRACTICE không bị cắt đôi; cho phép vượt ngân sách ≤ `session.overflow_tolerance` (20%) |
| BR-42 | **Không** cố định số ngày hay số mục cho một chủ đề. Số phiên của một bước phụ thuộc nội dung cần học và kết quả thực hành |
| BR-43 | Lịch trên giao diện là **dự kiến**: ngày hoàn thành = ngày bắt đầu + (tổng thời lượng ước tính còn lại ÷ thời lượng học mỗi tuần); cập nhật sau mỗi phiên |
| BR-44 | Có ngày mục tiêu và ngày dự kiến vượt → cảnh báo + gợi ý: tăng thời lượng/số ngày, hoặc rút gọn phạm vi |
| BR-45 | Bỏ lỡ buổi học: không "dồn bài"; phiên kế tiếp dựng lại từ trạng thái hiện tại, ôn quá hạn vẫn bị giới hạn bởi BR-41 |
| BR-46 | Thời lượng ước tính của bước = tổng `duration_minutes` của INPUT (nếu chưa học) + PRACTICE |

### 5.6 Khóa/mở bước, luyện tập tự do, bỏ qua, vượt bước
| Mã | Quy tắc |
|---|---|
| BR-50 | Bước có tiên quyết bắt buộc ở `LOCKED` cho tới khi tiên quyết hoàn thành (mọi `completion_source`) |
| BR-51 | Luyện tập tự do luôn truy cập được với mọi nội dung đã publish |
| BR-52 | Kết quả luyện tập tự do **được tính vào tiến độ** khi: (a) trùng nhiệm vụ của bước `OPEN`/`IN_PROGRESS`/`NEED_REVIEW` hoặc bước tùy chọn `SKIPPED`; **và** (b) nhiệm vụ **đạt** theo BR-61. Kết quả: `COMPLETED`, `completion_source = PRACTICE` |
| BR-53 | Khớp bước đang `LOCKED` → **không** hoàn thành; lưu `pre_evidence`, gợi ý Kiểm tra vượt bước |
| BR-54 | Không khớp bước nào → tiến độ không đổi; vẫn là bằng chứng (trọng số `evidence.practice_weight`) và tạo lịch ôn |
| BR-55 | **Bỏ qua:** chỉ cho bước tùy chọn → `SKIPPED`; không tính tiến độ, không thỏa tiên quyết. Bước bắt buộc không có nút Bỏ qua |
| BR-56 | **Kiểm tra vượt bước:** nhiệm vụ kiểm tra của bước đó; đạt khi `task_completion = 3` và không tiêu chí nào dưới 2 → `COMPLETED` (`CHECK`); thử tối đa 1 lần/24 giờ |
| BR-57 | Chặng N+1 mở khi chặng N hoàn thành (`stage.lock_mode = STRICT`, cấu hình được) |
| BR-58 | Mọi bước hoàn thành ghi `completion_source` ∈ {ROADMAP, PRACTICE, CHECK} |

### 5.7 Đánh giá, baseline, hiệu chuẩn
| Mã | Quy tắc |
|---|---|
| BR-60 | Mỗi kết quả chấm được chuẩn hóa thành **mức 0–3** hoặc `N/A`/`NO_DATA` cho từng tiêu chí của rubric gắn với nhiệm vụ (mục 7) |
| BR-61 | Nhiệm vụ **đạt** khi `task_completion ≥ 2` và không tiêu chí bắt buộc (`required_criteria`) nào ở mức 0 |
| BR-62 | `task_completion = NO_DATA` → lần làm **không hợp lệ**: không tính đạt/chưa đạt, không kích hoạt luật thích ứng, cho làm lại. Tiêu chí `NO_DATA`/`N/A` bị loại khỏi tổng hợp. **Phát âm chỉ chấm khi có dữ liệu âm thanh** |
| BR-63 | Mỗi bằng chứng lưu: rubric, tiêu chí, mức, **cấp CEFR của nhiệm vụ**, nguồn (ROADMAP/PRACTICE/PLACEMENT/CALIBRATION), thời điểm |
| BR-64 | `criterion_score` = trung bình có trọng số của ≤ 5 bằng chứng gần nhất **cùng cấp CEFR với cấp hiện tại**; hệ số giảm 0.8 mỗi bậc cũ hơn; bằng chứng luyện tập tự do × 0.5. `confidence`: LOW (< 3), MEDIUM (3–5), HIGH (≥ 6). **Không trộn bằng chứng khác cấp**, vì mức 2 ở A1 không bằng mức 2 ở B2 |
| BR-65 | Tiêu chí **YẾU** khi `confidence ≥ MEDIUM` và (`criterion_score < 1.5` hoặc thấp hơn trung bình các tiêu chí ≥ 0.75). Confidence LOW → "Chưa đủ dữ liệu", không hành động |
| BR-66 | Hiệu chuẩn: 3 nhiệm vụ `CALIBRATION`; `calibration_avg` = trung bình các mức có dữ liệu. **≥ 2.5** → đề xuất tăng 1 cấp; **< 1.0** → đề xuất giảm 1 cấp; còn lại → `CONFIRMED`. Đề xuất cần học viên đồng ý; đổi cấp giới hạn trong A1–`max_supported_level` |
| BR-67 | Tiến bộ đo bằng so sánh kết quả các nhiệm vụ **tương đương** (`equivalence_group`) tại các thời điểm khác nhau. Số buổi/số bước hoàn thành chỉ là chỉ số tương tác, **không** dùng để kết luận tăng năng lực |
| BR-68 | **Không** quy đổi mức nội bộ hay bằng chứng thành điểm IELTS/TOEIC. Band IELTS chỉ lấy từ bài thi IELTS, hiển thị riêng |
| BR-69 | "Trình độ hiện tại" chỉ cập nhật qua: (a) hiệu chuẩn, (b) hoàn thành kiểm tra chặng, (c) làm lại Quick Check. Luôn gắn nhãn "ước lượng" và dùng cách nói "hoàn thành chặng", không khẳng định chứng nhận CEFR |

### 5.8 Thích ứng, ôn tập, cổng chặng
| Mã | Điều kiện | Hành động |
|---|---|---|
| BR-70 | Nhiệm vụ **không đạt** (BR-61, lần làm hợp lệ) | Bước giữ `IN_PROGRESS`; **sau khi thực hành** mới chèn 1 mục ôn hoặc nhiệm vụ tương đương dễ hơn (cùng mục tiêu giao tiếp, hỗ trợ nhiều hơn) |
| BR-71 | Đạt với `task_completion = 2` | Bước `COMPLETED`, chuyển tiếp, tạo lịch ôn |
| BR-72 | 3 nhiệm vụ liên tiếp có `task_completion = 3` và không tiêu chí < 2 | **Đề xuất** Kiểm tra vượt bước cho các bước kế cùng chủ đề (không tự đánh dấu hoàn thành) |
| BR-73 | 3 nhiệm vụ liên tiếp không đạt | **Đề xuất** học lại chủ đề/chặng trước (cần đồng ý) |
| BR-74 | Cùng 1 tiêu chí ở mức ≤ 1 trong ≥ 3/5 bằng chứng gần nhất | Chèn 1 mục luyện chuyên biệt cho tiêu chí đó; không có nội dung khớp → ghi `CONTENT_GAP` |
| BR-75 | Có tiêu chí YẾU (BR-65) | Chèn mục bổ trợ; tối đa 1 bổ trợ/3 bước thường, tối đa 3 bổ trợ chưa hoàn thành cùng lúc |
| BR-76 | Ôn tập ngắt quãng | Lịch ôn +1, +3, +7, +14 ngày; ôn **đạt** (BR-61) thì sang mốc kế, không đạt về mốc +1; bước đã hoàn thành mà ôn không đạt → `NEED_REVIEW` |
| BR-77 | Giới hạn ôn | Theo BR-41 |
| BR-78 | Điều kiện thi chặng | Hoàn thành ≥ 80% **bước bắt buộc** (`SKIPPED` không tính) |
| BR-79 | Đạt chặng | Bài kiểm tra chặng gồm ≥ `stage_test.tasks` (3) nhiệm vụ đúng cấp chặng; đạt khi ≥ 70% nhiệm vụ đạt (BR-61) **và** không tiêu chí nào có trung bình < 1.0 |
| BR-80 | Đạt nhưng có tiêu chí trung bình trong [1.0; 1.5) | Vẫn mở chặng kế, thêm module bổ trợ |
| BR-81 | Chưa đạt | Sinh bài củng cố theo tiêu chí yếu; thi lại sau ≥ 24 giờ và sau khi hoàn thành bài củng cố |

### 5.9 Duy trì động lực
| Mã | Điều kiện | Hành động |
|---|---|---|
| BR-90 | Nghỉ 3 ngày | Nhắc nhở (theo cài đặt thông báo) |
| BR-91 | Nghỉ 7 ngày | Giảm cường độ: phiên ngắn, thông điệp "Quay lại nhẹ nhàng" |
| BR-92 | Nghỉ 30 ngày | Tạm dừng lộ trình, đề xuất làm lại Quick Check và tái tạo |
| BR-93 | Chuỗi 7 ngày | Chúc mừng/huy hiệu nếu đã có gamification (chỉ là chỉ số tương tác, theo BR-67) |

---

## 6. Mô hình nội dung và kịch bản 11 mục tiêu

### 6.1 Mô hình nội dung
- **Giữ 11 mục tiêu trong hồ sơ, dùng chung kho nội dung.** Một bài học (Input) có thể phục vụ nhiều mục tiêu; mỗi mục tiêu có **biến thể nhiệm vụ** riêng.
- Ví dụ: bài "Giới thiệu bản thân" → nhiệm vụ Giao tiếp (A1: giới thiệu và trao đổi thông tin), Kết bạn (làm quen, sở thích), Phỏng vấn (B1: giới thiệu bản thân, học tập, kinh nghiệm).
- Cấp độ gắn với **nhiệm vụ**. Quy tắc kiểm tra: mọi nhiệm vụ của cùng bài học phải có `cefr_level` rõ ràng, có thể khác nhau giữa các biến thể.

### 6.2 Bốn mốc thiết kế nhiệm vụ (diễn giải cho sản phẩm từ mô tả tương tác nói của CEFR)
| Mức bài | Yêu cầu thiết kế nhiệm vụ | `support_level` gợi ý |
|---|---|---|
| A1 | Hỏi và trả lời thông tin rất quen thuộc; được lặp lại câu hỏi và có gợi ý | Cao |
| A2 | Hoàn thành trao đổi ngắn, dễ dự đoán; được yêu cầu nhắc lại hoặc làm rõ | Trung bình cao |
| B1 | Trao đổi về việc quen thuộc, kể trải nghiệm, giải thích lý do, xử lý phát sinh đơn giản | Trung bình |
| B2 | Phát triển quan điểm, so sánh lựa chọn, phản hồi câu hỏi tiếp nối, thương lượng giải pháp | Thấp |

> Đây là diễn giải của sản phẩm. Đội học thuật cần rà soát lại với tài liệu gốc của Council of Europe trước khi khóa.

### 6.3 Bảng kịch bản 11 mục tiêu (cơ sở cho `goal_catalog` và biên soạn)
"Đạt" nghĩa là đạt mục tiêu bài luyện, không đồng nghĩa đạt toàn bộ cấp CEFR. Cột "Cấp thấp nhất" là cấp thấp nhất có nhiệm vụ trong kịch bản, dùng để **dẫn xuất** `goal_entry_level` (BR-13); engine lấy giá trị thực từ dữ liệu gắn thẻ.

| Mục tiêu | Cấp có nhiệm vụ | Kịch bản và nội dung | Tiêu chí quan sát / lưu ý chấm |
|---|---|---|---|
| **IELTS** | *Chưa nêu* | Chủ đề quen thuộc; kể trải nghiệm; trình bày quan điểm và thảo luận; phát triển ý, diễn giải lại, ví dụ, liên kết | Trả lời đúng trọng tâm; mở rộng ý; duy trì phần nói dài; phản hồi câu hỏi tiếp nối. Rubric `IELTS_4`; band đích do học viên chọn |
| **TOEIC** | *Chưa nêu* | Mô tả tranh; trả lời câu hỏi; cung cấp thông tin từ lịch/bảng; nêu ý kiến (đời sống, công việc) | Mô tả đúng chi tiết; thông tin chính xác; trả lời đủ yêu cầu; ý kiến có lý do. Rubric `TOEIC_SPEAKING`; chỉ khi chọn kỹ năng Speaking |
| **Giao tiếp** | A1–B2 | A1–A2: bản thân, gia đình, sinh hoạt, mua sắm. B1: trải nghiệm, kế hoạch, vấn đề thường gặp. B2: lựa chọn, quan điểm, bất đồng | Giới thiệu và trao đổi thông tin; chủ động hỏi lại; kể sự việc có trình tự; giải thích lựa chọn; phản hồi ý kiến người đối thoại |
| **Công việc** | A2–B2 | A2: nhiệm vụ và lịch làm việc. B1: cập nhật tiến độ, báo vấn đề, xin hỗ trợ. B2: họp, đề xuất, so sánh giải pháp, thương lượng | Truyền đạt việc đã làm, trở ngại, bước tiếp theo; làm rõ yêu cầu; đề xuất có lý do; xác nhận người phụ trách và thời hạn |
| **Du lịch** | A1–B1 | A1–A2: gọi món, hỏi đường, mua vé, nhận phòng. B1: đổi lịch, sai đặt chỗ, thất lạc hành lý, yêu cầu xử lý vấn đề | Nêu đúng nhu cầu; hỏi và xác nhận chi tiết; giải thích vấn đề; yêu cầu giải pháp; phản hồi khi lựa chọn ban đầu không khả dụng |
| **Phỏng vấn** | B1–B2 | B1: giới thiệu bản thân, học tập, kinh nghiệm. B2: kể tình huống, giải thích đóng góp, điểm mạnh/hạn chế, xử lý câu hỏi tiếp nối | Trả lời trực tiếp; ví dụ cụ thể; phân biệt đóng góp cá nhân và nhóm; giải thích hành động và kết quả; đặt câu hỏi phù hợp cho nhà tuyển dụng. **Không chấm tính đúng chuyên môn nghề nghiệp** |
| **Học tập** | A2–B2 | A2: hỏi bài, xin giải thích. B1: thảo luận nhóm, mô tả quy trình, tóm tắt. B2: trình bày lập luận, trao đổi ý kiến | Nêu phần chưa hiểu; diễn đạt lại thông tin; đóng góp ý kiến có lý do; hỏi làm rõ; tổng hợp phần thống nhất và nhiệm vụ nhóm |
| **Du học và định cư** | A2–B2 | A2: nhà ở, phương tiện, ngân hàng, sinh hoạt. B1: đặt lịch, giải thích nhu cầu, xử lý vấn đề dịch vụ. B2: trao đổi học tập/công việc | Cung cấp thông tin cần thiết; mô tả vấn đề; hỏi quy trình; xác nhận giấy tờ, thời gian, bước tiếp theo. **Tách riêng** luyện giao tiếp với điều kiện chứng chỉ của từng chương trình |
| **Thuyết trình** | B1–B2 | B1: bài nói có chuẩn bị về chủ đề quen thuộc. B2: trình bày đề xuất, so sánh phương án, hỏi đáp | Có mở đầu, ý chính, kết thúc; làm rõ ý bằng ví dụ; người nghe theo dõi được; trả lời câu hỏi liên quan, yêu cầu làm rõ khi cần. Nhiệm vụ độc thoại → tiêu chí Tương tác có thể `N/A` |
| **Kết bạn, giao lưu quốc tế** | A1–B2 | A1–A2: làm quen, sở thích. B1: kể trải nghiệm, rủ tham gia hoạt động. B2: trao đổi quan điểm và khác biệt văn hóa | Hỏi và trả lời có liên quan; câu hỏi tiếp nối; chia sẻ tương xứng; chuyển/kết thúc chủ đề lịch sự; giải thích khác biệt mà không cần đồng ý với đối phương |
| **Phát triển bản thân** | *Theo nhánh, chưa nêu cấp* | Chọn nhánh: nói về bản thân, kể chuyện, diễn đạt quan điểm, hoặc cải thiện điểm yếu đã ghi nhận | Đánh giá theo nhiệm vụ của nhánh. Theo dõi tiến bộ bằng nhiệm vụ tương đương (BR-67). Nhánh "điểm yếu đã ghi nhận" chỉ mở khi có ≥ 1 tiêu chí `confidence ≥ MEDIUM` |

### 6.4 Hệ quả cho engine
- Học viên A1 chọn Phỏng vấn/Thuyết trình (từ B1), Công việc/Học tập/Du học (từ A2): nhóm Goal chuyển sang Core cho tới khi đủ cấp, **hoặc** cấp đích được nâng theo `goal_entry_level` nếu đó là mục tiêu chính (BR-12(3)).
- Học viên B2 chọn Du lịch (kịch bản kết thúc ở B1): không có nhiệm vụ Du lịch ở B2 → BR-27, không tự tạo nhiệm vụ.
- IELTS, TOEIC, Phát triển bản thân chưa có cấp trong kịch bản → cần bổ sung (16.1).

### 6.5 Nguyên tắc biên soạn nhiệm vụ
- Mỗi nhiệm vụ có danh sách `communicative_objectives[]` cụ thể (để bộ chấm đánh dấu đạt/chưa đạt từng mục tiêu).
- Ghi rõ `interaction_type`: `MONOLOGUE` hoặc `DIALOGUE` (quyết định tiêu chí Tương tác có áp dụng không).
- Ghi rõ `out_of_scope_assessment` (ví dụ Phỏng vấn: không chấm đúng chuyên môn).
- Có `exemplars` (mẫu bài làm minh họa từng mức 0–3) làm mốc cho bộ chấm.
- Mỗi nhóm `equivalence_group` có ≥ 2 nhiệm vụ để đo tiến bộ không bị học thuộc.

---

## 7. Đánh giá: thang nội bộ, rubric, bộ chấm, Quick Check v2

### 7.1 Thang nội bộ
| Mức | Ý nghĩa |
|---|---|
| **0** — Chưa thực hiện được | Có bài làm hợp lệ nhưng chưa truyền đạt được yêu cầu chính |
| **1** — Cần hỗ trợ | Thực hiện được một phần, cần gợi ý hoặc hỗ trợ đáng kể |
| **2** — Đáp ứng nhiệm vụ | Hoàn thành yêu cầu chính với mức hỗ trợ cho phép của bài |
| **3** — Thực hiện vững | Hoàn thành rõ ràng và xử lý được câu hỏi hoặc biến thể phù hợp |
| `NO_DATA` — Chưa đủ dữ liệu | Bản ghi lỗi, thiếu bài hoặc dữ liệu không đủ để nhận xét |
| `N/A` — Không áp dụng | Tiêu chí không áp dụng cho nhiệm vụ (ví dụ Tương tác trong bài độc thoại) |

> `NO_DATA` (thiếu dữ liệu, có thể làm lại) khác `N/A` (không thuộc nhiệm vụ). Cả hai bị loại khỏi tổng hợp.
> Mức có nghĩa **tương đối với cấp của nhiệm vụ**: vì vậy bằng chứng luôn lưu kèm cấp CEFR (BR-64).

### 7.2 Rubric
**`GENERAL_5`** (mặc định cho các mục tiêu trừ IELTS và TOEIC):

| Mã | Tiêu chí | Bằng chứng sử dụng |
|---|---|---|
| `task_completion` | Hoàn thành nhiệm vụ | Các mục tiêu giao tiếp cụ thể và nội dung học viên đã nói |
| `organization` | Tổ chức và phát triển ý | Trình tự, liên kết, lý do và ví dụ trong bản chép lời |
| `language` | Từ vựng và ngữ pháp | Cách dùng ngôn ngữ phù hợp với nhiệm vụ và độ khó |
| `pronunciation` | Phát âm và độ dễ hiểu | **Dữ liệu âm thanh**; không suy ra chỉ từ bản chép lời |
| `interaction` | Tương tác | Phản hồi lời đối thoại, hỏi lại, làm rõ, duy trì trao đổi |

**`IELTS_4`:** trôi chảy và mạch lạc, từ vựng, ngữ pháp, phát âm (theo bốn tiêu chí chính thức của IELTS Speaking). **`TOEIC_SPEAKING`:** bám yêu cầu từng nhiệm vụ và mô tả năng lực của bài thi; đội nội dung định nghĩa tiêu chí cụ thể từ tài liệu ETS.

Quy tắc áp dụng:
- Mỗi nhiệm vụ gắn **một** rubric. Engine dùng cùng thang 0–3 cho mọi rubric nhưng **không trộn** bằng chứng giữa các rubric; baseline lưu theo (rubric, tiêu chí).
- Với `IELTS_4` và `TOEIC_SPEAKING`, mức 0–3 chỉ phục vụ thích ứng, **không** là điểm thi (BR-68).
- `GENERAL_5` gộp từ vựng và ngữ pháp, nên engine không phân biệt được yếu từ vựng hay yếu ngữ pháp; nội dung bổ trợ gắn theo tiêu chí `language`.

### 7.3 Hợp đồng đầu ra bộ chấm (thay đổi so với hiện trạng)
Hiện tại bộ chấm trả nhận xét định tính. Cần bổ sung **đầu ra có cấu trúc**, giữ nguyên nhận xét để hiển thị.

```json
{
  "attemptId": "a-8841",
  "taskId": 5120,
  "rubricId": "GENERAL_5",
  "attemptValid": true,
  "audioAvailable": true,
  "criteria": {
    "task_completion": { "level": 2, "status": "SCORED", "comment": "…", "evidence": ["…"] },
    "organization":    { "level": 2, "status": "SCORED", "comment": "…" },
    "language":        { "level": 1, "status": "SCORED", "comment": "…" },
    "pronunciation":   { "level": null, "status": "NO_DATA", "comment": null },
    "interaction":     { "level": null, "status": "N/A", "comment": null }
  },
  "objectives": [ { "id": "obj-1", "met": true }, { "id": "obj-2", "met": false } ],
  "overallComment": "…"
}
```

**Kiểm soát chất lượng chấm** (bắt buộc vì mọi luật thích ứng phụ thuộc vào mức này):
1. Mỗi nhiệm vụ có `exemplars` cho từng mức làm mốc.
2. Bộ mẫu chuẩn (golden set) do giáo viên chấm; đo độ lệch giữa bộ chấm và người chấm (mục tiêu giả định: ≥ 80% lệch ≤ 1 mức).
3. Kết quả không chắc chắn → `NO_DATA` thay vì đoán.
4. Lấy mẫu định kỳ để người xem lại; điều chỉnh prompt/mô hình theo kết quả.

### 7.4 Quick Check v2: bậc thang nhiệm vụ
Mục đích: xếp trình độ theo thang A1–C2 bằng cùng thang 0–3, đồng thời thu **bằng chứng theo tiêu chí** cho baseline.

**Cách chạy (thích ứng, tối đa `placement.max_tasks` = 4 nhiệm vụ):**
1. Bắt đầu ở bậc `placement.start_level` (mặc định A2).
2. Mỗi nhiệm vụ do học viên làm được chấm bằng `GENERAL_5`. Nhiệm vụ **PASS** khi `task_completion ≥ 2` và trung bình các tiêu chí có dữ liệu ≥ 1.5; ngược lại **FAIL**.
3. PASS → lên bậc kế; FAIL → xuống bậc dưới (nếu bậc đó chưa làm).
4. Dừng khi tìm được cặp (PASS ở bậc L, FAIL ở bậc L+1), hoặc FAIL ở A1, hoặc PASS ở bậc cao nhất của ngân hàng (`placement.top_level` = C1), hoặc hết số nhiệm vụ.

**Quy tắc xếp trình độ:**

| Kết quả | `estimated_cefr` | `placement_confidence` |
|---|---|---|
| Cặp PASS(L)–FAIL(L+1) và đã làm ≥ 3 nhiệm vụ | L | HIGH |
| Cặp PASS(L)–FAIL(L+1) với 2 nhiệm vụ | L | MEDIUM |
| PASS ở bậc cao nhất | `top_level` (nhãn "C1 trở lên") | MEDIUM |
| FAIL ở A1 | A1 (cờ `BELOW_A1_RISK`) | MEDIUM |
| Hết lượt mà chưa tìm được cặp | Bậc PASS cao nhất liên tục | LOW |

Nếu FAIL ở L+1 nhưng `task_completion = 1` và trung bình ≥ 1.5, ghi cờ `UPPER_OF_LEVEL` làm gợi ý cho bước hiệu chuẩn.

**Đầu ra (chỉ thêm trường, giữ 3 trường cũ):** `estimated_cefr`, `feedback`, `recommendation`, **`placement_confidence`, `criteria_levels` (mức 0–3 theo tiêu chí), `ladder_results[]`, `flags[]`**. `criteria_levels` đưa vào `criterion_evidence` (nguồn `PLACEMENT`) để khởi tạo baseline (confidence thường LOW).

> Quick Check v2 chỉ là ước lượng; luôn đi kèm hiệu chuẩn (BR-66). Cần ngân hàng nhiệm vụ riêng cho placement (≥ 2 nhiệm vụ mỗi bậc A1–C1).

### 7.5 Band IELTS
- Bài thi IELTS có sẵn trả `band`; lưu thành `ielts_band_record` (band, ngày, bốn tiêu chí nếu có).
- Dùng để hiển thị khoảng cách tới band đích của học viên trong nhánh IELTS, và (khi có `exam_score_to_cefr` chính thức) làm đầu vào cấp đích (BR-12(2)).
- **Không** suy band từ mức nội bộ và **không** ngược lại để hiển thị như điểm thi.
- Band đích cao hơn phạm vi nội dung hiện có (BR-12 cắt tại B2) → thông báo rõ "Nội dung luyện band cao hiện chưa có".

---

## 8. Thuật toán

### 8.1 Sinh lộ trình
```
INPUT   user_id; level_start (estimated_cefr hoặc self_declared)
        goals[], primary_goal, goal_details[]; topics[]
        target_level_pref, exam_target; minutes_per_day, days_per_week, target_date

0  Kiểm tra đầu vào (BR-01..05)
   level_start > max_supported_level → dừng, trả LEVEL_NOT_SUPPORTED (BR-15)

1  Xác định level_target theo BR-12, cắt ≤ max_supported_level; level_start = max_supported → mode = CONSOLIDATE (BR-16)

2  Chặng: mỗi cấp từ level_start đến level_target; chỉ sinh chi tiết path.detail_stages chặng đầu

3  Với mỗi chặng S:
   3a  pool = nhiệm vụ roadmap_ready, cefr_level = S.level
   3b  Độ phủ từng (S.level, goal) theo BR-36; thiếu → BR-27 (Goal→Core, CONTENT_GAP)
   3c  Với mỗi goal: chọn biến thể nhiệm vụ khớp (chính → phụ → chung), lọc theo scenario đã làm rõ (BR-32)
   3d  Chia tỷ trọng (BR-23..26); loại trùng (BR-25); loại bước đã hoàn thành khi tái tạo (BR-37)
   3e  Sắp xếp topological theo tiên quyết, xen kẽ loại (BR-33, BR-34)
   3f  Chặng đầu của lộ trình đầu/SELF_DECLARED: chèn 3 nhiệm vụ CALIBRATION lên đầu
   3g  Gán is_required; thêm bài kiểm tra chặng (≥ stage_test.tasks nhiệm vụ)

4  Ước lượng: estimated_minutes mỗi bước (BR-46) → expected_end_date (BR-43)

5  Lưu learning_path DRAFT (version n, level_status = PROVISIONAL), stages, steps (kèm reason)

OUTPUT  pathId, stages[], steps[], summary, warnings[]
```
Yêu cầu: **idempotent** (nháp ghi đè), **xác định** (tie-break theo `task_id`), **giải thích được** (`reason` mỗi bước, `generation_snapshot`).

### 8.2 Dựng phiên học hôm nay
```
INPUT   path ACTIVE; ngày hôm nay có phải ngày học; budget = minutes_per_day
1  items = []
2  Ôn đến hạn: lấy tối đa review.max_per_day mục, ≤ review.max_share × budget (BR-41.1)
3  Nếu có bước IN_PROGRESS: thêm mục kế của bước đó (INPUT chưa học hoặc PRACTICE)
4  Lặp: lấy bước OPEN đầu hàng đợi (đã thỏa tiên quyết, BR-50); thêm INPUT (nếu bài chưa học) rồi PRACTICE
        dừng khi hết ngân sách (cho phép vượt ≤ session.overflow_tolerance); không cắt đôi PRACTICE
5  Chèn mục bổ trợ/thích ứng đang chờ theo BR-70..75
6  Nếu không còn bước OPEN → thông báo "đã học hết phần hiện có", gợi ý kiểm tra chặng/luyện tập tự do
OUTPUT  session{date, items[], estimated_minutes}
```
Sau mỗi PRACTICE: gọi bộ chấm → áp BR-61 → cập nhật bước/baseline → engine **mới** quyết định mục kế (BR-70/71); không có mẫu cố định "chủ đề = N ngày".

---

## 9. Content Readiness (điều kiện bắt buộc)

### 9.1 Khoảng trống và hành động
| Yêu cầu | Hiện trạng | Hành động |
|---|---|---|
| Cấp A1–C2 gắn với **nhiệm vụ** | Chỉ có BEGINNER/INTERMEDIATE/ADVANCED ở mức nội dung | Gắn `cefr_level` cho từng nhiệm vụ |
| Bài học dùng chung + biến thể theo mục tiêu | Chưa có cấu trúc | Tách `lesson` và `practice_task` |
| Kỹ năng/tiêu chí, mục tiêu giao tiếp | Chưa có | `communicative_objectives[]`, `rubric_id`, `required_criteria` |
| Tiên quyết, thời lượng, tiêu chí hoàn thành | Chưa có | Gắn `prerequisite_ids`, `duration_minutes`, `required_criteria` |
| Nhiệm vụ tương đương, mẫu minh họa | Chưa có | `equivalence_group_id`, `exemplars` |
| Ngân hàng placement, hiệu chuẩn, kiểm tra chặng | Chưa có | Biên soạn riêng (9.4) |

### 9.2 Metadata bổ sung
**`practice_task`** (mới)
| Trường | Ghi chú |
|---|---|
| id, lesson_id | Bài học dùng chung |
| goal_code | Nullable (null = dùng chung mọi mục tiêu) |
| cefr_level | A1–C2 (MVP A1–B2) |
| task_role | CORE, GOAL, INTEREST, REMEDIAL, CALIBRATION, PLACEMENT, STAGE_TEST, CHALLENGE |
| scenario_tags[], topic_tags[] | Kịch bản và chủ đề |
| communicative_objectives[] | Danh sách mục tiêu giao tiếp cụ thể |
| interaction_type | MONOLOGUE, DIALOGUE |
| support_level | Mức hỗ trợ cho phép (gợi ý, lặp lại câu hỏi…) |
| rubric_id | GENERAL_5, IELTS_4, TOEIC_SPEAKING |
| required_criteria[] | Tiêu chí bắt buộc để đạt (BR-61) |
| out_of_scope_assessment | Ghi chú ví dụ "không chấm chuyên môn" |
| equivalence_group_id | Nhóm nhiệm vụ tương đương |
| exemplars | Mẫu minh họa mức 0–3 |
| duration_minutes | |
| prerequisite_task_ids[] | |
| is_required | Bước bắt buộc hay tùy chọn |
| roadmap_ready | Chỉ bật khi đủ trường bắt buộc, không vòng tiên quyết |

**`lesson`** (hiện có) bổ sung: `lesson_input_duration_minutes`, `legacy_level` (giữ BEGINNER/…), `topic_tags[]`.

### 9.3 Quy trình
1. Màn quản trị gắn thẻ nhiệm vụ (S09b): lọc, sửa hàng loạt, nhập/xuất CSV.
2. Kiểm tra tự động: đủ trường bắt buộc, không vòng tiên quyết, tiên quyết tồn tại và cấp ≤ cấp nhiệm vụ, nhiệm vụ độc thoại không bắt buộc tiêu chí `interaction`.
3. Báo cáo độ phủ: ma trận cấp × mục tiêu × rubric; tô đỏ ô dưới ngưỡng BR-36; hiển thị `goal_entry_level` dẫn xuất.

### 9.4 Tiêu chí sẵn sàng phát hành MVP (đề xuất, đội nội dung chốt số)
- Mục tiêu **Giao tiếp** đủ độ phủ A1–B2; **Kết bạn** A1–B2 (theo kịch bản).
- Các mục tiêu còn lại phát hành theo độ phủ thực tế, mục tiêu chưa đủ hiển thị "đang bổ sung".
- Ngân hàng placement ≥ 2 nhiệm vụ mỗi bậc A1–C1; hiệu chuẩn ≥ 3 nhiệm vụ mỗi cấp A1–B2; kiểm tra chặng ≥ 3 nhiệm vụ mỗi chặng (có phiên bản song song).
- 100% nhiệm vụ trong phạm vi MVP có `roadmap_ready = true`.

---

## 10. Thiết kế màn hình

| Mã | Màn hình | Mô tả |
|---|---|---|
| S01 | Thiết lập lộ trình | Hồ sơ + làm rõ mục tiêu + cấp đích + quỹ thời gian |
| S02 | Đang tạo lộ trình | Loading |
| S03 | Tổng quan lộ trình | Chặng, tiến độ, trạng thái hiệu chuẩn, mức theo tiêu chí |
| S04 | Chi tiết chặng | Bước, trạng thái, lý do, Kiểm tra vượt bước, Bỏ qua (bước tùy chọn) |
| S05 | Bài hôm nay | Phiên học dựng động: các mục INPUT/PRACTICE/REVIEW |
| S06 | Điều chỉnh lộ trình | Mục tiêu chính, cấp đích, thời gian, chủ đề |
| S07 | Kiểm tra cuối chặng | Điều kiện, kết quả, bài củng cố |
| S08 | Lịch sử thay đổi | Phiên bản và điều chỉnh |
| S09 | Quản trị luật & báo cáo | Cấu hình ngưỡng, `goal_catalog` |
| S09b | Quản trị Content Readiness | Gắn thẻ nhiệm vụ, kiểm tra, ma trận độ phủ |
| S10 | Luyện tập tự do (đã có) | Gợi ý khi khớp bước |
| S11 | Nhánh IELTS | Band hiện tại và band đích (không quy đổi từ mức nội bộ) |
| S12 | Cấp độ chưa hỗ trợ | Hiện khi C1–C2 (BR-15) |

### 10.1 S01 (wireframe)
```
┌────────────────────────────────────────────────────┐
│ Thiết lập lộ trình của bạn                          │
│ ① Hồ sơ hiện có                         [Chỉnh sửa]│
│   Trình độ ước lượng: B1 (từ Quick Check)           │
│   Nhận xét: "<feedback từ Quick Check>"             │
│   Mục tiêu: Du lịch · Công việc                     │
│   Chủ đề: Ẩm thực · Công nghệ                       │
│ ② Làm rõ mục tiêu                                   │
│   Mục tiêu chính: (•) Du lịch  ( ) Công việc        │
│   Du lịch – bạn muốn làm được gì? (theo kịch bản)   │
│    [x] … [ ] … [ ] …                                │
│   IELTS/TOEIC: ô nhập band/điểm mục tiêu, kỹ năng   │
│ ③ Cấp độ bạn muốn đạt (tùy chọn)                    │
│   ( ) Hệ thống gợi ý   ( ) Tôi chọn: [ B2 ▾ ]       │
│ ④ Quỹ thời gian                                     │
│   Mỗi ngày: (10)(15)(•30)(45+) phút                 │
│   Mỗi tuần: [3][4][•5][6][7] ngày                   │
│   Ngày muốn đạt mục tiêu (tùy chọn): [__/__/____]   │
│              [ Tạo lộ trình cho tôi ]               │
└────────────────────────────────────────────────────┘
```

### 10.2 Điểm lưu ý ở S03/S05
- Cấp độ hiển thị: "Ước lượng — đang xác nhận (còn X/3 nhiệm vụ)" rồi "Đã xác nhận".
- Mức theo tiêu chí hiển thị bằng nhãn (Cần hỗ trợ / Đáp ứng / Vững), không hiển thị như điểm số; tiêu chí `confidence LOW` ghi "Chưa đủ dữ liệu".
- Ngày hoàn thành luôn ghi "dự kiến"; không dùng số buổi học để thể hiện "tiến bộ".
- Hoàn thành bước/chặng dùng câu "Bạn đã hoàn thành …"; không dùng "Bạn đạt trình độ B1".

---

## 11. Mô hình dữ liệu (mức logic)

> Dev đối chiếu cấu trúc roadmap hiện có trước khi tạo bảng; ưu tiên **mở rộng** thay vì tạo song song.

| Bảng | Trường chính |
|---|---|
| `user_study_preference` | user_id, minutes_per_day, days_per_week, study_days, target_date, target_level_pref, exam_target{exam, score, skill, exam_date}, primary_goal_code, goal_details json |
| `goal_catalog` (cấu hình) | goal_code, clarification_type, scenarios json, notes (ví dụ BR-28, BR-29). `goal_entry_level` **không lưu**, tính từ `practice_task` |
| `lesson` (hiện có, mở rộng) | như mục 9.2 |
| `practice_task` | như mục 9.2 |
| `rubric`, `rubric_criterion` | id, mã tiêu chí, mô tả, cho phép N/A |
| `learning_path` | id, user_id, version, status (DRAFT, ACTIVE, PAUSED, COMPLETED, REPLACED, CANCELLED), level_start, level_target, level_status (PROVISIONAL, CONFIRMED), level_source, target_level_source (USER, EXAM_SCORE, GOAL_ENTRY, DEFAULT), mode (STANDARD, CONSOLIDATE), primary_goal_code, started_at, expected_end_at, generation_snapshot |
| `learning_path_stage` | id, path_id, level, order_no, detail_generated, status (LOCKED, IN_PROGRESS, PENDING_ASSESSMENT, PASSED, FAILED) |
| `learning_path_step` | id, stage_id, task_id, order_no, step_type, is_required, reason, status (LOCKED, OPEN, IN_PROGRESS, COMPLETED, NEED_REVIEW, SKIPPED), completion_source (ROADMAP, PRACTICE, CHECK), attempts, pre_evidence |
| `study_session` | id, path_id, session_date, planned_minutes, status |
| `session_item` | id, session_id, step_id null, lesson_id null, task_id null, item_type (INPUT, PRACTICE, REVIEW, CALIBRATION), duration, status |
| `task_attempt` | id, user_id, task_id, rubric_id, origin (ROADMAP, PRACTICE, PLACEMENT, CALIBRATION, CHECK, STAGE_TEST), attempt_valid, audio_available, objectives json, overall_comment, created_at |
| `criterion_evidence` | id, attempt_id, rubric_id, criterion_code, level (0–3 null), status (SCORED, NO_DATA, NA), cefr_level, weight, comment |
| `criterion_baseline` | user_id, rubric_id, criterion_code, cefr_level, score, confidence, evidence_count |
| `placement_result` | user_id, estimated_cefr, confidence, ladder_results json, flags, created_at |
| `ielts_band_record` | user_id, band, criteria json, taken_at |
| `challenge_attempt` | id, step_id, attempt_id, passed, attempted_at |
| `review_schedule` | user_id, task_id, interval_step, due_date, status |
| `learning_path_event_log` | path_id, event_type (GENERATED, CONFIRMED, CALIBRATION_ADJUST, ADAPT_*, CHALLENGE_PASSED, CONTENT_GAP, LEVEL_NOT_SUPPORTED, REGENERATED…), payload |
| `recommendation_rule_config` | key, value, updated_by, updated_at |

**Máy trạng thái bước**
```
LOCKED ──đủ tiên quyết──► OPEN ──bắt đầu──► IN_PROGRESS ──đạt (BR-61)──► COMPLETED
LOCKED ──kiểm tra vượt bước đạt──► COMPLETED (CHECK)
OPEN/IN_PROGRESS ──luyện tập tự do đạt──► COMPLETED (PRACTICE)
IN_PROGRESS ──không đạt──► IN_PROGRESS (chèn mục ôn/dễ hơn)
COMPLETED ──ôn không đạt──► NEED_REVIEW ──ôn đạt──► COMPLETED
OPEN (bước tùy chọn) ──bỏ qua──► SKIPPED ──học/luyện đạt sau đó──► COMPLETED
```

---

## 12. Đặc tả API (đề xuất)

| # | Method & Endpoint | Mô tả |
|---|---|---|
| 1 | `GET /api/learning-path/prerequisites` | Trả cấp độ (kèm nguồn, độ tin cậy), nhận xét Quick Check, mục tiêu, chủ đề, thiết lập; cờ thiếu dữ liệu; cờ `levelSupported` |
| 2 | `GET /api/goal-catalog` | 11 mục tiêu, cấu hình làm rõ, cờ `available` theo độ phủ, `goalEntryLevel` dẫn xuất |
| 3 | `PUT /api/learning-path/preferences` | Lưu quỹ thời gian, mục tiêu chính, làm rõ, cấp đích chọn |
| 4 | `POST /api/learning-path/draft` | Sinh/ghi đè bản nháp |
| 5 | `POST /api/learning-path/{id}/confirm` | DRAFT → ACTIVE |
| 6 | `GET /api/learning-path/current` | Lộ trình đang học + tiến độ + trạng thái hiệu chuẩn |
| 7 | `GET /api/learning-path/{id}/stages/{stageId}` | Chi tiết chặng và bước |
| 8 | `GET /api/learning-path/session/today` | Dựng và trả phiên học hôm nay (idempotent trong ngày) |
| 9 | `POST /api/learning-path/{id}/steps/{stepId}/skip` | Bỏ qua bước tùy chọn |
| 10 | `POST /api/learning-path/{id}/steps/{stepId}/challenge` | Kiểm tra vượt bước |
| 11 | `POST /api/learning-path/suggestions/{sid}/respond` | Đồng ý/từ chối đề xuất |
| 12 | `POST /api/learning-path/{id}/regenerate` | Tái tạo |
| 13 | `POST /api/learning-path/{id}/pause` · `/resume` | Tạm dừng/tiếp tục |
| 14 | `POST /api/learning-path/{id}/stages/{stageId}/assessment` | Nộp bài kiểm tra chặng |
| 15 | `GET /api/learning-path/{id}/history` | Lịch sử |
| 16 | `GET /api/learning-path/criterion-baseline` | Baseline theo (rubric, tiêu chí) + confidence |
| 17 | `POST /api/grading/normalize` | (nội bộ) Chuẩn hóa nhận xét thành mức 0–3 theo hợp đồng 7.3 |
| 18 | `POST /api/placement/start` · `/answer` | Quick Check v2 (thích ứng) |
| 19 | `GET/PUT /api/admin/recommendation-rules` | Cấu hình luật |
| 20 | `GET /api/admin/content-readiness` | Ma trận độ phủ, nhiệm vụ chưa `roadmap_ready` |
| 21 | `PUT /api/admin/tasks/{id}/roadmap-meta` | Gắn/sửa metadata nhiệm vụ |

**Sự kiện nội bộ:** `TaskAttemptGraded` (hợp đồng 7.3) → thích ứng, baseline, lịch ôn; `PracticeCompleted` → BR-52…54; `QuickCheckRetaken`, `UserGoalsChanged`, `UserTopicsChanged` → đề xuất tái tạo; `DailyJob` → ôn đến hạn, nghỉ 3/7/30 ngày.

**Mẫu response `POST /draft` (rút gọn):**
```json
{
  "pathId": 1021, "status": "DRAFT", "mode": "STANDARD",
  "levelStart": "B1", "levelStatus": "PROVISIONAL",
  "levelTarget": "B2", "targetLevelSource": "DEFAULT",
  "summary": { "totalSteps": 34, "estimatedMinutes": 1020, "estimatedWeeks": 9, "expectedEndDate": "2027-01-14" },
  "warnings": [ { "code": "CONTENT_GAP", "goal": "DU_LICH", "message": "Mục tiêu này không có nhiệm vụ ở cấp B2" } ],
  "stages": [
    { "level": "B1", "orderNo": 1, "detailGenerated": true,
      "steps": [ { "taskId": 5120, "type": "CALIBRATION", "required": true, "reason": "calibration" } ] },
    { "level": "B2", "orderNo": 2, "detailGenerated": false, "steps": [] }
  ]
}
```

---

## 13. User Story và tiêu chí chấp nhận

### US-01: Làm rõ mục tiêu và thiết lập lịch học
- **AC1:** Chưa có lộ trình → S01 điền sẵn trình độ, nhận xét Quick Check, mục tiêu, chủ đề (chỉ đọc).
- **AC2:** Chọn ≥ 2 mục tiêu → bắt buộc chọn mục tiêu chính; chọn 1 mục tiêu thì không hiện.
- **AC3:** Mục tiêu chính bắt buộc làm rõ; mục tiêu phụ có thể bỏ qua.
- **AC4:** TOEIC: bắt buộc chọn kỹ năng; không chọn Speaking → thông báo ngoài phạm vi (BR-28). IELTS/TOEIC có ô nhập band/điểm đích.
- **AC5:** Du học và định cư hiển thị lưu ý không bao gồm luyện thi chứng chỉ.
- **AC6:** Chưa chọn thời gian học → nút "Tạo lộ trình" bị vô hiệu.

### US-02: Cấp độ và phạm vi hỗ trợ
- **AC1:** `estimated_cefr` ∈ {C1, C2} → không sinh lộ trình, hiển thị S12, mở luyện tập tự do, ghi `LEVEL_NOT_SUPPORTED`; **không có** lộ trình B2 gắn nhãn C1.
- **AC2:** `estimated_cefr = B2` → chế độ `CONSOLIDATE`, nhãn B2, không có cổng lên cấp.
- **AC3:** Cấp đích luôn ≤ `max_supported_level`; bị cắt thì có thông báo.
- **AC4:** Không có logic nào suy cấp đích từ tên mục tiêu (có unit test).

### US-03: Nhận lộ trình đề xuất
- **AC1:** Cấp đích tuân theo thứ tự BR-12; S03 hiển thị đúng nguồn.
- **AC2:** Chỉ chứa nhiệm vụ `roadmap_ready`; không vi phạm tiên quyết.
- **AC3:** Với bài học dùng chung, phần INPUT chỉ xuất hiện 1 lần dù học viên chọn nhiều mục tiêu.
- **AC4:** Mục tiêu chưa có nhiệm vụ ở cấp người học → BR-27, thông báo đúng cấp mở, ghi `CONTENT_GAP`.
- **AC5:** Mỗi bước hiển thị lý do ("Vì sao bài này?").
- **AC6:** Tạo nháp ≤ 3 giây (p95).
- **AC7:** Ngày hoàn thành luôn ghi "dự kiến"; vượt ngày mục tiêu → cảnh báo kèm gợi ý.

### US-04: Quick Check v2
- **AC1:** Tối đa 4 nhiệm vụ, thích ứng lên/xuống theo kết quả; dừng theo quy tắc 7.4.
- **AC2:** Đầu ra giữ nguyên 3 trường cũ và thêm `placement_confidence`, `criteria_levels`, `ladder_results`, `flags`.
- **AC3:** `criteria_levels` được lưu vào `criterion_evidence` (nguồn `PLACEMENT`).
- **AC4:** Người làm PASS tới bậc cao nhất → `estimated_cefr` ghi "C1 trở lên".

### US-05: Chuẩn hóa chấm điểm
- **AC1:** Mỗi lần chấm trả đúng hợp đồng 7.3, gồm mức 0–3, `NO_DATA`, `N/A` và nhận xét.
- **AC2:** Chỉ có bản chép lời (không âm thanh) → `pronunciation = NO_DATA`.
- **AC3:** Nhiệm vụ độc thoại → `interaction = N/A`.
- **AC4:** `task_completion = NO_DATA` → lần làm không hợp lệ, cho làm lại, không kích hoạt luật thích ứng.
- **AC5:** Mức nội bộ **không** bao giờ hiển thị hoặc lưu như điểm IELTS/TOEIC.

### US-06: Hiệu chuẩn cấp độ
- **AC1:** Lộ trình đầu có 3 nhiệm vụ `CALIBRATION` đứng đầu.
- **AC2:** `calibration_avg ≥ 2.5` → đề xuất tăng; `< 1.0` → đề xuất giảm; còn lại → `CONFIRMED`.
- **AC3:** Chỉ đổi cấp khi học viên đồng ý; đồng ý → version mới, giữ kết quả đã học.

### US-07: Phiên học hôm nay
- **AC1:** Phiên được dựng lúc mở, tuân thứ tự ưu tiên BR-41; một PRACTICE không bị cắt đôi.
- **AC2:** Một phiên có thể chứa nhiều mục từ nhiều bước; không có quy tắc cố định số ngày cho một chủ đề.
- **AC3:** Sau PRACTICE không đạt → chèn mục ôn/nhiệm vụ dễ hơn **sau khi** có kết quả, không xếp sẵn trước.
- **AC4:** Mở `session/today` nhiều lần trong ngày trả cùng phiên (idempotent), trừ khi có thay đổi do kết quả mới.
- **AC5:** Ngày nghỉ → "Hôm nay là ngày nghỉ", vẫn cho học thêm.

### US-08: Luyện tập tự do, bỏ qua, vượt bước
- **AC1:** Luyện tập tự do truy cập mọi nội dung đã publish.
- **AC2:** Nhiệm vụ trùng bước `OPEN` và đạt BR-61 → `COMPLETED` (PRACTICE), có thông báo.
- **AC3:** Trùng bước `LOCKED` → không hoàn thành; gợi ý Kiểm tra vượt bước.
- **AC4:** Không khớp bước nào → tiến độ không đổi, có bằng chứng với trọng số 0.5.
- **AC5:** Bước bắt buộc không có nút Bỏ qua; bỏ qua bước tùy chọn → `SKIPPED`, không tính tiến độ.
- **AC6:** Kiểm tra vượt bước đạt (BR-56) → `COMPLETED` (CHECK), mở bước phụ thuộc; không đạt thì thử lại sau 24 giờ.
- **AC7:** Một kết quả luyện tập không được tính trùng 2 lần.

### US-09: Điều chỉnh thích ứng và baseline
- **AC1:** Nhiệm vụ không đạt → chèn mục ôn/nhiệm vụ dễ hơn, có thông báo và log.
- **AC2:** 3 nhiệm vụ liên tiếp không đạt → đề xuất học lại, không tự áp dụng.
- **AC3:** 3 nhiệm vụ liên tiếp mức vững (BR-72) → đề xuất Kiểm tra vượt bước, **không** tự đánh dấu hoàn thành.
- **AC4:** Bằng chứng khác cấp không bị trộn vào `criterion_score` của cấp hiện tại.
- **AC5:** Tiêu chí có < 3 bằng chứng hiển thị "Chưa đủ dữ liệu" và không kích hoạt bổ trợ.
- **AC6:** Tiêu chí YẾU → chèn mục bổ trợ theo giới hạn BR-75.
- **AC7:** Báo cáo tiến bộ chỉ so sánh nhiệm vụ tương đương; không có kết luận tăng năng lực dựa trên số buổi học.

### US-10: Kiểm tra cuối chặng
- **AC1:** Hoàn thành < 80% bước bắt buộc → khóa nút thi kèm lý do; `SKIPPED` không tính.
- **AC2:** ≥ 70% nhiệm vụ đạt và không tiêu chí trung bình < 1.0 → hoàn thành chặng, mở chặng kế.
- **AC3:** Không đạt → sinh bài củng cố, không thi lại trong 24 giờ.
- **AC4:** Đạt nhưng có tiêu chí trung bình [1.0; 1.5) → thêm module bổ trợ.
- **AC5:** Giao diện dùng cách nói "hoàn thành chặng"; trình độ hiện tại luôn có nhãn "ước lượng".

### US-11: Tái tạo lộ trình và duy trì động lực
- **AC1:** Đổi mục tiêu/chủ đề/thời gian → đề xuất tái tạo, không tự tái tạo.
- **AC2:** Tái tạo → version mới; bản cũ `REPLACED`; bước đã hoàn thành không học lại.
- **AC3:** Nghỉ 3/7/30 ngày kích hoạt đúng BR-90…92; không nhắc quá 1 lần/ngày.

### US-12: Nhánh IELTS
- **AC1:** Hiển thị band gần nhất từ bài thi IELTS và band đích của học viên, riêng với mức nội bộ.
- **AC2:** Band đích vượt nội dung hiện có → thông báo "chưa có nội dung luyện band cao".

### US-13: Quản trị Content Readiness và cấu hình
- **AC1:** Admin gắn/sửa metadata nhiệm vụ; có lịch sử thay đổi.
- **AC2:** Không bật `roadmap_ready` khi thiếu trường bắt buộc hoặc có vòng tiên quyết.
- **AC3:** Ma trận độ phủ hiển thị cấp × mục tiêu × rubric và `goal_entry_level` dẫn xuất.
- **AC4:** Thay đổi cấu hình chỉ áp dụng cho lộ trình tạo/điều chỉnh sau đó.

---

## 14. Trường hợp biên

| # | Tình huống | Xử lý đề xuất |
|---|---|---|
| 1 | Quick Check lệch trình độ thật | Hiệu chuẩn 3 nhiệm vụ (BR-66) |
| 2 | Học viên A1 chọn mục tiêu mở từ B1 (Phỏng vấn, Thuyết trình) | BR-27; nếu là mục tiêu chính thì cấp đích nâng theo `goal_entry_level` |
| 3 | Học viên B2 chọn Du lịch (kịch bản kết thúc ở B1) | BR-27, không tự tạo nhiệm vụ |
| 4 | Nhiệm vụ không có âm thanh hợp lệ | Phát âm `NO_DATA`; không phạt, mời thu âm lại |
| 5 | Hai mục tiêu cùng bài học | Input học 1 lần; hai biến thể nhiệm vụ là hai bước riêng |
| 6 | Bài bị sửa/gỡ khi lộ trình đang chạy | Bước đã gán giữ bản cũ; bài bị gỡ thay bằng nhiệm vụ tương đương, ghi log |
| 7 | Luyện tập tự do vào nhiệm vụ của bước `LOCKED` | BR-53 |
| 8 | Hai thiết bị cùng hoàn thành 1 nhiệm vụ | Idempotent theo `attempt_id` |
| 9 | Bộ chấm đổi mô hình/prompt | Chạy lại golden set; ghi `grader_version` vào `task_attempt` để so sánh |
| 10 | `completion_criteria` của nhiệm vụ đổi | Chỉ áp dụng cho kết quả mới |
| 11 | Múi giờ | Theo múi giờ học viên |
| 12 | Hồ sơ đổi sau khi có lộ trình | Banner "Hồ sơ đã thay đổi – cập nhật lộ trình?" |

---

## 15. Phi chức năng và đo lường

### 15.1 Phi chức năng
| Hạng mục | Yêu cầu |
|---|---|
| Hiệu năng | Sinh nháp ≤ 3s (p95); dựng phiên học ≤ 1s; tải tổng quan ≤ 1.5s |
| Tin cậy | Xác nhận, hoàn thành nhiệm vụ, ghi nhận luyện tập đều idempotent |
| Cấu hình | Toàn bộ ngưỡng ở `recommendation_rule_config` |
| Giải thích | Mỗi bước có `reason`; mỗi điều chỉnh có log; mỗi mức chấm có nhận xét |
| Chất lượng chấm | Theo dõi độ lệch bộ chấm so với golden set; lưu `grader_version` |
| Bảo mật | API chỉ truy cập dữ liệu của chính học viên; Admin API phân quyền riêng |
| Tương thích | Mở rộng roadmap hiện có, có migration, không làm hỏng dữ liệu cũ |
| Kiểm thử | Unit test engine: 1/nhiều mục tiêu, mục tiêu chưa đủ cấp, độ phủ thiếu, C1–C2, B2, tiên quyết, tái tạo, phiên học |

### 15.2 Sự kiện theo dõi
`path_setup_viewed`, `goal_clarified`, `path_draft_generated`, `path_confirmed`, `placement_completed`, `calibration_completed`, `calibration_level_adjusted`, `task_graded (valid/invalid)`, `step_completed (source)`, `practice_credited`, `challenge_check_attempted/passed`, `adaptive_suggestion_shown/accepted/rejected`, `stage_assessment_passed/failed`, `path_regenerated (reason)`, `content_gap_hit`, `level_not_supported`, `reminder_sent`.

### 15.3 KPI
| KPI | Ý nghĩa |
|---|---|
| Tỷ lệ hoàn thành S01 và xác nhận lộ trình | Mức hấp dẫn của đề xuất |
| Tỷ lệ hiệu chuẩn phải đổi cấp | Độ chính xác Quick Check v2 |
| Tỷ lệ tái tạo trong 14 ngày đầu (loại trừ `CALIBRATION_ADJUST`) | Chất lượng đề xuất ban đầu |
| **Thay đổi mức tiêu chí giữa các nhiệm vụ tương đương** | Chỉ số tiến bộ (thay cho "mức tăng điểm") |
| Tỷ lệ lần chấm `NO_DATA` | Chất lượng ghi âm và bộ chấm |
| Số `CONTENT_GAP` và `LEVEL_NOT_SUPPORTED` theo (cấp, mục tiêu) | Ưu tiên bổ sung nội dung |
| Tỷ lệ bước hoàn thành qua PRACTICE/CHECK | Mức dùng luyện tập tự do và vượt bước |
| Giữ chân ngày 7/ngày 30; số phiên hoàn thành | **Chỉ số tương tác**, không dùng để kết luận năng lực (BR-67) |

---

## 16. Quyết định đã chốt và vấn đề còn mở

### 16.1 Kết quả rà soát kịch bản: chốt được chưa?

**Chốt được ngay (đưa vào bản này):**
| Nội dung | Ghi chú |
|---|---|
| Giữ 11 mục tiêu, dùng chung kho nội dung, mỗi mục tiêu có biến thể nhiệm vụ | Mục 6.1 |
| Nội dung MVP A1–B2; C1–C2 chỉ lưu hồ sơ, không sinh lộ trình | BR-11, BR-15 |
| Cấp độ gắn với nhiệm vụ, không gán cố định theo mục tiêu | P1 |
| Bốn mốc A1/A2/B1/B2 làm khung biên soạn | Cần học thuật rà soát với tài liệu gốc (tôi chưa đối chiếu lại các nguồn CEFR/IELTS/ETS bạn dẫn) |
| Thang 0–3, trạng thái `NO_DATA`, 5 tiêu chí `GENERAL_5` | Mục 7.1–7.2 |
| Không quy đổi thang nội bộ sang điểm thi; "đạt" ≠ cấp CEFR | BR-68, BR-69 |
| Không cố định 1 chủ đề = 4 ngày; phiên học nhiều nội dung | BR-41, BR-42 |

**Cần sửa/bổ sung trước khi khóa bản cuối:**
| # | Vấn đề | Đề xuất |
|---|---|---|
| 1 | IELTS, TOEIC, Phát triển bản thân **chưa có cấp** (A1–B2) cho từng nhóm bài | Bổ sung cấp thấp nhất và cấp cao nhất; thiếu thì không dẫn xuất được `goal_entry_level` |
| 2 | Nhiều mục tiêu chỉ phủ một số cấp (Du lịch dừng ở B1; Phỏng vấn/Thuyết trình từ B1; Công việc/Học tập/Du học từ A2) | Đã xử lý bằng BR-27 và BR-12(3); cần **sản phẩm xác nhận** hành vi này (đặc biệt Du lịch ở B2) |
| 3 | Thang 0–3 chưa có **mốc minh họa** từng mức, và ý nghĩa mức thay đổi theo cấp nhiệm vụ | Bắt buộc `exemplars` cho từng nhiệm vụ; không trộn bằng chứng khác cấp (BR-64) |
| 4 | Thiếu trạng thái **không áp dụng** (độc thoại không có Tương tác) | Thêm `N/A` tách khỏi `NO_DATA` (đã đưa vào) |
| 5 | Gộp "Từ vựng và ngữ pháp" → không phân biệt được yếu từ vựng hay ngữ pháp; "Nghe hiểu" không còn là tiêu chí riêng | Chấp nhận cho MVP; bổ trợ gắn theo `language`; nếu cần tách thì làm ở giai đoạn sau |
| 6 | IELTS dùng 4 tiêu chí, TOEIC theo nhiệm vụ; `GENERAL_5` không khớp | Thêm khái niệm **rubric** (7.2); tiêu chí TOEIC Speaking cần đội nội dung định nghĩa |
| 7 | Tiêu chí **Phát âm** cần dữ liệu âm thanh, Tương tác cần nhiệm vụ có hội thoại/câu hỏi tiếp nối | Cần xác nhận hạ tầng (câu hỏi mở 2, 3 bên dưới) |
| 8 | Chưa có `exam_score_to_cefr` để dùng band/điểm làm đầu vào cấp đích | Chờ nguồn chính thức; trong lúc đó học viên tự chọn cấp đích |
| 9 | Nhánh "cải thiện điểm yếu đã ghi nhận" phụ thuộc baseline | Chỉ mở khi có tiêu chí `confidence ≥ MEDIUM` |
| 10 | Nhiệm vụ tương đương để đo tiến bộ chưa được biên soạn | Mỗi nhóm cần ≥ 2 nhiệm vụ; đưa vào tiêu chí sẵn sàng MVP |

### 16.2 Còn mở (cần xác nhận trước/trong Sprint 0)
| # | Câu hỏi | Chủ trì | Ảnh hưởng |
|---|---|---|---|
| 1 | Bộ chấm hiện có thể xuất đầu ra có cấu trúc 0–3? Cần bao nhiêu công để thêm và hiệu chuẩn? | Dev chấm điểm | Toàn bộ mục 5.7, 5.8 |
| 2 | Hiện đã có **âm thanh** làm đầu vào chấm phát âm chưa, hay chỉ bản chép lời? | Dev | `pronunciation`, BR-62 |
| 3 | Hiện có nhiệm vụ **hội thoại có câu hỏi tiếp nối** (AI hoặc giáo viên) chưa? | Sản phẩm + Dev | Tiêu chí `interaction`, nhiều kịch bản ở 6.3 |
| 4 | Cấp thấp nhất/cao nhất cho IELTS, TOEIC, Phát triển bản thân | Nội dung | `goal_entry_level` |
| 5 | Tiêu chí cụ thể cho rubric `TOEIC_SPEAKING` | Nội dung/Học thuật | Chấm nhiệm vụ TOEIC |
| 6 | Bảng quy đổi band/điểm → CEFR (nguồn chính thức) | Học thuật | BR-12(2) |
| 7 | Rà soát bốn mốc A1–B2 với tài liệu gốc CEFR | Học thuật | Khung biên soạn |
| 8 | Người dùng C1–C2: có cung cấp chế độ ôn luyện B2 gắn nhãn B2 không? (mặc định: **không**) | Sản phẩm | BR-15 |
| 9 | Quick Check v2: số nhiệm vụ, `start_level`, `top_level` (C1 hay C2), ngân hàng nhiệm vụ placement | Sản phẩm + Nội dung | 7.4 |
| 10 | Cấu trúc roadmap/bước hiện có; cơ chế "kết quả phù hợp" của luyện tập tự do (khớp theo bài, chủ đề hay kỹ năng) | Dev | Mục 11, BR-52 |
| 11 | Giáo viên thật hay chỉ AI? Hạ tầng thông báo, gamification? | Sản phẩm + Kỹ thuật | BR-90…93 |
| 12 | Mọi ngưỡng (2.5, 1.0, 1.5, 0.75, 70%, 80%, 6 nhiệm vụ/ô…) là giả định, cần hiệu chỉnh bằng dữ liệu thực | BA + Data | Mục 5 |

---

## 17. Kế hoạch triển khai đề xuất

| Giai đoạn | Nội dung | Ghi chú |
|---|---|---|
| **Sprint 0** | Chốt 16.2 (ưu tiên #1, #2, #3, #4, #10); đối chiếu roadmap hiện có; thiết kế schema `practice_task`/rubric; thiết kế hợp đồng bộ chấm; UI S01–S05, S12 | Bắt đầu **song song** biên soạn nội dung A1–B2 |
| **Sprint 1** | S09b, API quản trị metadata, báo cáo độ phủ; `goal_catalog`; S01; engine sinh nháp (API #1–#4) | Chỉ chạy trên nhiệm vụ `roadmap_ready` |
| **Sprint 2** | Chuẩn hóa đầu ra bộ chấm (7.3), golden set, `task_attempt`/`criterion_evidence`; xác nhận, phiên học dựng động, tiến độ, luyện tập tự do ghi nhận (API #5–#8, #17) | Đường găng: bộ chấm có cấu trúc |
| **Sprint 3** | Quick Check v2, hiệu chuẩn, baseline, thích ứng, ôn tập, Kiểm tra vượt bước (API #9–#11, #16, #18) | |
| **Sprint 4** | Kiểm tra chặng, tái tạo, nhắc học, lịch sử, nhánh IELTS (S11), quản trị luật (API #12–#15, #19–#21) | Hoàn thiện MVP |
| **Sau MVP** | Nội dung C1–C2, tách tiêu chí từ vựng/ngữ pháp, nhắc học thông minh, dự đoán nguy cơ bỏ học, tinh chỉnh ngưỡng bằng dữ liệu thực | |

---

## 18. Phụ lục: Bảng cấu hình mặc định

| Key | Mặc định | Mô tả |
|---|---|---|
| `weight.core` / `weight.goal` / `weight.interest` | 0.40 / 0.40 / 0.20 | Tỷ trọng nội dung |
| `goal.primary_share` | 0.60 | Phần mục tiêu chính trong nhóm Goal |
| `interest.max_topics` | 5 | Số chủ đề tối đa |
| `content.max_supported_level` | B2 | Cấp cao nhất có nhiệm vụ `roadmap_ready` |
| `path.default_horizon_levels` | 1 | Cấp đích mặc định = xuất phát + N |
| `path.detail_stages` | 2 | Số chặng sinh chi tiết |
| `coverage.min_tasks_per_goal_level` | 6 | Độ phủ tối thiểu mỗi (cấp, mục tiêu) |
| `stage.min_steps` / `stage.max_steps` | 12 / 30 | Số bước mỗi chặng |
| `stage.lock_mode` | STRICT | Cách khóa chặng kế |
| `stage_test.tasks` | 3 | Số nhiệm vụ của bài kiểm tra chặng |
| `session.overflow_tolerance` | 0.2 | Mức vượt ngân sách thời gian cho phép |
| `review.intervals` | [1,3,7,14] | Chu kỳ ôn (ngày) |
| `review.max_per_day` / `review.max_share` | 3 / 0.3 | Giới hạn mục ôn |
| `placement.start_level` / `placement.top_level` / `placement.max_tasks` | A2 / C1 / 4 | Quick Check v2 |
| `placement.pass_avg` | 1.5 | Trung bình tiêu chí tối thiểu để PASS bậc |
| `calibration.steps` | 3 | Số nhiệm vụ hiệu chuẩn |
| `calibration.upgrade_avg` / `calibration.downgrade_avg` | 2.5 / 1.0 | Ngưỡng đề xuất đổi cấp |
| `evidence.window` / `evidence.decay` | 5 / 0.8 | Cửa sổ và hệ số giảm bằng chứng |
| `evidence.practice_weight` | 0.5 | Trọng số bằng chứng từ luyện tập tự do |
| `confidence.medium` / `confidence.high` | 3 / 6 | Số bằng chứng tối thiểu |
| `criterion.weak_score` / `criterion.weak_gap` | 1.5 / 0.75 | Ngưỡng tiêu chí yếu |
| `gate.pass_ratio` / `gate.weak_floor` / `gate.supplement_floor` | 0.7 / 1.0 / 1.5 | Cổng chuyển chặng |
| `gate.min_completion` / `gate.retake_hours` | 80 / 24 | Điều kiện thi chặng; chờ thi lại |
| `adapt.streak_count` | 3 | Số nhiệm vụ liên tiếp kích hoạt đề xuất |
| `challenge.retry_hours` | 24 | Chờ giữa hai lần Kiểm tra vượt bước |
| `inactive.remind_days` / `reduce_days` / `retest_days` | 3 / 7 / 30 | Duy trì động lực |
