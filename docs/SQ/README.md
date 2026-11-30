# Ảnh tuần tự UC04–UC10

Các ảnh được sao chép nguyên bản từ Visual Paradigm. Trong Overleaf, tải các JPG vào thư mục SQ cạnh main.tex, giữ nguyên tên tệp. Báo cáo dùng đường dẫn SQ/..., tương đối với tệp LaTeX chính.

Ảnh đính kèm là biểu đồ tuần tự, không thay thế sơ đồ use case chi tiết trong thư mục UC. Các vị trí chưa có ảnh UC vẫn được đánh dấu trong báo cáo.

## Các chỉnh sửa cần làm trên bản Visual Paradigm

- UC04: xóa toàn bộ bước 12–19 (phần sót từ khôi phục mật khẩu). Luồng đăng xuất kết thúc tại bước 11.
- UC05: hình thể hiện một lần lưu hồ sơ, không phải toàn bộ wizard onboarding. Các trường hợp cập nhật hồ sơ dùng chung API. Kéo activation của route/repository liên tục trong thời gian chờ hàm được gọi trả về.
- UC06: bước 5 thay get() bằng getGeneralQuestionCandidates() và selectGeneralQuestions(); bước 27 đổi thành tạo tác vụ STT; phản hồi nộp bài là HTTP 202. Bước 33 là câu tiếp theo hoặc màn hình đang xử lý. Có thể đặt loop quanh bước 17–32.
- UC07: dùng tên “Khởi tạo phiên luyện IELTS”; hình kết thúc khi hiển thị câu hỏi. Ghi âm/nộp bài dùng lại luồng UC06.
- UC08: bước 1 có lựa chọn trình độ. Bổ sung cập nhật vocabulary_sessions sang COMPLETED khi đủ review; màn hình cuối là tổng hợp. Có thể đặt loop quanh các bước đánh giá thẻ.
- UC09: thể hiện thêm tác động của complete_pronunciation_attempt tới pronunciation_sessions khi đủ mục thành công. Giao diện tải lại phiên trước khi hiển thị kết quả.
- UC10: bước 32 có claim() rồi load(); thêm loop bước 12–47. Hai provider là boundary tích hợp, store là control. Đánh giá sau khi kết thúc nằm ngoài phạm vi hình này.

Các mũi tên đến bảng mô tả hiệu ứng dữ liệu qua SDK/RPC, không phải phương thức TypeScript của bảng. Giữ activation trong thời gian xử lý và chờ kết quả; không kéo dài activation của actor xuyên toàn bộ hội thoại.

Ảnh UC09 và UC10 dài, có thể khó đọc khi thu vừa trang A4; cần kiểm tra bản PDF Overleaf trước khi chốt.
