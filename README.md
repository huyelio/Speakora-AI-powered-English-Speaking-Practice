# Speakora: Hệ thống học nói tiếng Anh sử dụng trí tuệ nhân tạo

Đồ án tốt nghiệp đại học, Học viện Công nghệ Bưu chính Viễn thông (lớp D22CNPM01).

- Sinh viên thực hiện: Đỗ Đức Cảnh (B22DCCN086), Trần Quang Huy (B22DCCN397)
- Giảng viên hướng dẫn: PGS. TS. Nguyễn Trọng Khánh

## Giới thiệu

Speakora là ứng dụng web giúp người học luyện nói tiếng Anh. Người học ghi âm câu trả lời, hệ thống chép lời, chấm điểm và đưa ra phản hồi chi tiết. Lộ trình học được đề xuất theo trình độ, mục tiêu và kết quả luyện tập của từng người.

### Chức năng chính

| Nhóm | Chức năng |
| --- | --- |
| Đầu vào | Thiết lập hồ sơ, mục tiêu học; bài kiểm tra nói nhanh (Quick Check) gợi ý trình độ CEFR |
| Cá nhân hóa | Trang chủ với tiến độ, XP, chuỗi ngày học, bảng xếp hạng tuần; lộ trình học theo từng bước, nêu lý do đề xuất |
| Luyện nói | Luyện nói General English theo chủ đề; thi thử IELTS Speaking (Part 1, 2, 3) với band điểm ước tính |
| Hội thoại AI | Hội thoại theo tình huống với AI đóng vai, có nhận xét sau phiên |
| Từ vựng, ngữ pháp, phát âm | Học từ vựng theo chủ đề, bài học ngữ pháp, luyện phát âm từng từ đến mức âm vị |
| Lịch sử | Xem lại các phiên đã luyện, nghe lại bản ghi và kết quả |
| Quản trị | Quản lý người dùng, chủ đề, câu hỏi, đề IELTS, từ vựng, ngữ pháp, tác vụ xử lý; thống kê; nhật ký thao tác |

### Công nghệ AI sử dụng

| Bài toán | Công nghệ |
| --- | --- |
| Nhận dạng tiếng nói | OpenAI GPT-4o Mini Transcribe |
| Đánh giá bài nói, Quick Check, nhận xét hội thoại | OpenAI GPT-5.4-mini (Structured Outputs) |
| Hội thoại tình huống | OpenAI GPT-5.4-nano |
| Tổng hợp tiếng nói | OpenAI GPT-4o Mini TTS |
| Đánh giá phát âm | Azure Speech Pronunciation Assessment |
| Lộ trình học | Đề xuất dựa trên quy tắc (CEFR, chủ đề, quan hệ tiên quyết, điểm yếu) |

### Kiến trúc

Hệ thống là một modular monolith viết bằng TypeScript, gồm hai tiến trình:

- **Ứng dụng web** (Next.js 15, React 19): giao diện người học, khu quản trị và các API.
- **Worker**: tiến trình chạy nền, lấy tác vụ từ PostgreSQL để chép lời và chấm bài nói.

Dữ liệu, đăng nhập và tệp ghi âm nằm trên Supabase (PostgreSQL, Auth, Storage riêng tư).

```
src/app/        Trang và API (Next.js App Router); (learn)/ là khu người học, admin/ là khu quản trị
src/modules/    Logic nghiệp vụ theo từng miền: practice, assessment, conversation, vocabulary, ...
src/worker/     Worker xử lý tác vụ STT và ASSESSMENT
supabase/       Migration SQL (lược đồ CSDL chính thức)
scripts/        Script nhập dữ liệu, sinh nội dung, quản trị
raw_data/       Dữ liệu câu hỏi và từ vựng gốc (CSV, JSONL)
docs/           Tài liệu kiến trúc, đặc tả, kế hoạch và báo cáo đồ án
```

Tài liệu chi tiết (tiếng Anh) nằm ở [docs/README.md](docs/README.md).

## Cài đặt và chạy

### Yêu cầu

- Node.js 20 trở lên
- Một project Supabase
- Khóa API OpenAI
- Khóa Azure Speech (cho chức năng phát âm)

FFmpeg được cài sẵn qua gói `ffmpeg-static`, không cần cài riêng.

### 1. Cài thư viện

```powershell
npm install
```

### 2. Cấu hình biến môi trường

Sao chép `.env.example` thành **hai** file với cùng nội dung:

- `.env.local`: ứng dụng web đọc file này.
- `.env`: worker và các script đọc file này.

| Biến | Ý nghĩa |
| --- | --- |
| `PROJECT_URL`, `PUBLISHABLE_KEY` | URL và publishable key của project Supabase |
| `SECRET_KEY` | Service role key của Supabase (chỉ dùng phía máy chủ) |
| `OPENAI_API_KEY` | Khóa OpenAI |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | Khóa và vùng của Azure Speech |
| `APP_URL` | Địa chỉ ứng dụng, dùng cho đường dẫn trong email xác thực |
| `OPENAI_*_MODEL`, `OPENAI_*_VOICE` | Model và giọng đọc; giữ giá trị mặc định trong `.env.example` |

Không thêm tiền tố `NEXT_PUBLIC_` cho `SECRET_KEY`, `OPENAI_API_KEY` hay khóa Azure.

### 3. Tạo cơ sở dữ liệu

Chạy lần lượt mọi file trong `supabase/migrations/` theo thứ tự tên file, trong SQL Editor của Supabase hoặc bằng Supabase CLI (`supabase db push`). Migration tạo bảng, hàm RPC, chính sách RLS và các bucket lưu trữ.

### 4. Nạp dữ liệu học

```powershell
npm run questions:check                 # kiểm tra CSV câu hỏi trong raw_data (không ghi)
npm run questions:import -- raw_data    # nhập câu hỏi General English và IELTS
npm run vocabulary:import               # nhập kho từ vựng
npm run grammar:seed -- --publish       # nhập và xuất bản bài ngữ pháp (lộ trình học cần các bài này)
npm run tts:prebuild                    # (tùy chọn) tạo trước âm thanh cho từ vựng và câu hỏi
```

### 5. Tạo tài khoản quản trị

Đăng ký một tài khoản trên giao diện, rồi cấp quyền quản trị:

```powershell
npm run admin:grant -- <email>            # thu hồi: thêm --revoke
```

### 6. Chạy ứng dụng

Cần chạy **hai** tiến trình ở hai cửa sổ terminal:

```powershell
npm run dev       # ứng dụng web tại http://localhost:3000
npm run worker    # worker chép lời và chấm bài
```

Nếu không chạy worker, bài nói sẽ dừng ở trạng thái "đang xử lý". Trình duyệt chỉ cho ghi âm trên `localhost` hoặc HTTPS.

Chạy bản production:

```powershell
npm run build
npm start
```

## Kiểm thử

```powershell
npm test                                   # toàn bộ unit test (Vitest)
npx vitest run src/modules/practice        # test của một thư mục
npm run check                              # kiểm tra kiểu TypeScript
npm run test:e2e                           # test trình duyệt (Playwright), cần app đang chạy
```

Test e2e cần hai tài khoản demo, tạo lại trước mỗi lần chạy (xem đầu file `e2e/learning-path.e2e.ts`):

```powershell
npm run learning-path:seed-demo -- --email $env:E2E_FRESH_EMAIL --password $env:E2E_PASSWORD --reset --fresh
npm run learning-path:seed-demo -- --email $env:E2E_DEMO_EMAIL --password $env:E2E_PASSWORD --reset
```
 Test SQL tích hợp trong `src/modules/vocabulary-learning/` chỉ chạy khi đặt `V2_SQL_TEST=1` và cần Docker.

## Script khác

| Lệnh | Tác dụng |
| --- | --- |
| `npm run learning-path:seed-demo -- --password <p>` | Tạo tài khoản demo đang học giữa lộ trình |
| `npm run learning-path:check` | Kiểm tra ngân hàng câu hỏi có đủ nội dung cho lộ trình |
| `npm run ielts:generate` | Dùng OpenAI soạn nháp đề IELTS (CSV trạng thái DRAFT) để quản trị viên duyệt |
| `npm run ielts:draft-sets -- <csv>` | Tạo đề IELTS nháp từ CSV đã nhập |
| `npm run grammar:generate` | Dùng OpenAI soạn nháp bài ngữ pháp |
| `npm run conversation:art` | Sinh ảnh minh họa cho các tình huống hội thoại |
| `npm run guest:purge` | Xóa phiên của khách đã hết hạn |
| `npm run db:schema` | Xuất ảnh chụp lược đồ ngân hàng câu hỏi |
| `npm run demo:video` | Quay video demo theo kịch bản `docs/demo/kich-ban-quay-demo.md` |

## Báo cáo đồ án

- Bản Word: `docs/Đồ_án (6).docx`
- Bản LaTeX: [docs/main.tex](docs/main.tex)

Xuất PDF từ bản LaTeX bằng XeLaTeX (ví dụ cài MiKTeX: `winget install MiKTeX.MiKTeX`), chạy hai lần để có mục lục và số hình:

```powershell
cd docs
xelatex main.tex
xelatex main.tex
```

Ảnh dùng trong báo cáo cần đặt đúng đường dẫn mà `main.tex` khai báo: `ptit.png`, `UC/`, `SQ/`, `images/` (trong đó có `images/kien-truc.png`) và `anh-man-hinh/`. Thiếu `images/kien-truc.png` thì quá trình biên dịch dừng lại; các ảnh khác thiếu thì chỉ bị bỏ qua.
