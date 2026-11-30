# Hình minh họa chương 3 — phương án chốt

## Hình sử dụng

Dùng lại sơ đồ component đã vẽ: `images/ai-components.png`.

- Vị trí: mục 3.1, sau phần giới thiệu nhiệm vụ AI và trước mục 3.1.1.
- Caption: **Kiến trúc thành phần xử lý AI của hệ thống**.
- Giữ các khối Web UI, Application Services, Processing Worker, Result Validation, AI Gateway, OpenAI API, Azure Speech, PostgreSQL và Private Storage.
- Hình biểu diễn trách nhiệm/phụ thuộc, không phải thứ tự dữ liệu. Phần chữ giải thích xử lý nền cho bài luyện theo câu hỏi và xử lý theo yêu cầu cho hội thoại/phát âm từ.
- LaTeX đã có figure `[H]`, giới hạn chiều cao và giữ tỷ lệ. Đặt ảnh đúng đường dẫn cạnh `main.tex` trên Overleaf. Ảnh chưa có trong kho local tại thời điểm kiểm tra.

Không cần vẽ lại sơ đồ khối để chốt chương 3. Không thêm khung chờ ảnh vào bản in.

## Minh chứng kỹ thuật có thể bổ sung khi có dữ liệu thật

Đây là lựa chọn bổ sung, không phải điều kiện chốt nội dung chương:

1. **Cấu hình chỉ dẫn và JSON Schema**: trích cấu hình thật đang dùng cho đánh giá; chỉ lấy phần cần giải thích, không chụp dài toàn bộ mã nguồn.
2. **Một lần chạy mẫu đánh giá**: đầu vào câu hỏi/transcript, JSON phản hồi thật và kết quả kiểm tra cấu trúc/trích dẫn. Dùng script hoặc công cụ gọi API, không dùng ảnh trang kết quả học tập để thay minh chứng kỹ thuật.
3. **Một lần chạy mẫu phát âm**: văn bản tham chiếu, kết quả dịch vụ mức từ/âm tiết và dữ liệu chuẩn hóa của cùng bản ghi. Nếu chụp Azure Speech Studio, ghi rõ đây là công cụ của nhà cung cấp.

Nhóm tích hợp mô hình qua API, không train/finetune; không có biểu đồ huấn luyện để đưa vào báo cáo. Khi có đo so sánh chỉ dẫn hoặc chất lượng AI, báo cáo đúng cấu hình, bộ thử và số liệu thật.

## Chuyển sang chương 5

Ảnh giao diện phản hồi, Quick Check, hội thoại, roadmap và demo end-to-end thuộc phần giao diện/cài đặt. Bảng WER, tỷ lệ phản hồi hợp lệ và biểu đồ độ trễ thuộc phần thử nghiệm. Không lặp cùng ảnh ở hai chương.

Ảnh cần rõ chữ khi in A4, cắt phần trống, ẩn thông tin cá nhân và khóa/token. Không sửa kết quả gốc để làm minh chứng đẹp hơn.
