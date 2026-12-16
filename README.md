<div align="center">
  <img src="public/images/brand/logo.png" alt="Speakora" width="260" />

  <h1>Speakora</h1>

  <p><strong>Hệ thống học nói tiếng Anh sử dụng trí tuệ nhân tạo</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/OpenAI-GPT--5.4-412991?style=flat-square&logo=openai&logoColor=white" alt="OpenAI" />
    <img src="https://img.shields.io/badge/Azure-Speech-0078D4?style=flat-square&logo=microsoftazure&logoColor=white" alt="Azure Speech" />
  </p>

  <p>
    <a href="#-giới-thiệu">Giới thiệu</a> •
    <a href="#-chức-năng-chính">Chức năng</a> •
    <a href="#-công-nghệ">Công nghệ</a> •
    <a href="#-cài-đặt-và-chạy">Cài đặt</a> •
    <a href="#-báo-cáo-đồ-án">Báo cáo</a> •
    <a href="#-thành-viên">Thành viên</a>
  </p>
</div>

---

## 🚀 Giới thiệu

**Speakora** là ứng dụng web giúp người học luyện nói tiếng Anh. Người học ghi âm câu trả lời, hệ thống chép lời, chấm điểm và đưa ra phản hồi chi tiết về từ vựng, ngữ pháp, cách triển khai ý và phát âm. Lộ trình học được đề xuất theo trình độ CEFR, mục tiêu và kết quả luyện tập của từng người.

Đây là **đồ án tốt nghiệp đại học** của sinh viên lớp **D22CNPM01**, **Học viện Công nghệ Bưu chính Viễn thông**, dưới sự hướng dẫn của **PGS. TS. Nguyễn Trọng Khánh**.

## ✨ Chức năng chính

- 🎯 **Đánh giá đầu vào**: thiết lập hồ sơ, mục tiêu học; bài kiểm tra nói nhanh (Quick Check) gợi ý trình độ CEFR.
- 🧭 **Lộ trình cá nhân hóa**: lộ trình học theo từng bước, nêu lý do đề xuất và tự đưa nội dung cần ôn lại từ điểm yếu của người học.
- 🎙️ **Luyện nói General English**: luyện nói theo chủ đề, nhận phản hồi chi tiết có trích dẫn từ chính bài nói.
- 📝 **Thi thử IELTS Speaking**: đủ Part 1, 2, 3 với band điểm ước tính.
- 🤖 **Hội thoại với AI**: hội thoại theo tình huống với AI đóng vai, có nhận xét sau phiên.
- 🔤 **Từ vựng, ngữ pháp, phát âm**: học từ vựng theo chủ đề, bài học ngữ pháp, luyện phát âm từng từ đến mức âm vị.
- 🏆 **Động lực học**: XP, chuỗi ngày học, bảng xếp hạng tuần và lịch sử luyện tập.
- 🛡️ **Quản trị**: quản lý người dùng, chủ đề, câu hỏi, đề IELTS, từ vựng, ngữ pháp, tác vụ xử lý; thống kê và nhật ký thao tác.

## 🛠 Công nghệ

- **Frontend & API**: [Next.js 15](https://nextjs.org/) (App Router), [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/)
- **Cơ sở dữ liệu & xác thực**: [Supabase](https://supabase.com/) (PostgreSQL, Auth, Storage riêng tư)
- **Xử lý nền**: worker TypeScript lấy tác vụ từ PostgreSQL (`SKIP LOCKED`)
- **Kiểm thử**: [Vitest](https://vitest.dev/)

### Mô hình AI

| Bài toán                                          | Công nghệ                                                             |
| :------------------------------------------------ | :-------------------------------------------------------------------- |
| Nhận dạng tiếng nói                               | OpenAI GPT-4o Mini Transcribe                                         |
| Đánh giá bài nói, Quick Check, nhận xét hội thoại | OpenAI GPT-5.4-mini (Structured Outputs)                              |
| Hội thoại tình huống                              | OpenAI GPT-5.4-nano                                                   |
| Tổng hợp tiếng nói                                | OpenAI GPT-4o Mini TTS                                                |
| Đánh giá phát âm                                  | Azure Speech Pronunciation Assessment                                 |
| Lộ trình học                                      | Đề xuất dựa trên quy tắc (CEFR, chủ đề, quan hệ tiên quyết, điểm yếu) |

### Kiến trúc

Hệ thống là một modular monolith gồm hai tiến trình: **ứng dụng web** (giao diện người học, khu quản trị, API) và **worker** (chép lời, chấm bài nói chạy nền).

```
src/app/        Trang và API (Next.js App Router); (learn)/ là khu người học, admin/ là khu quản trị
src/modules/    Logic nghiệp vụ theo từng miền: practice, assessment, conversation, vocabulary, ...
src/worker/     Worker xử lý tác vụ STT và ASSESSMENT
supabase/       Migration SQL (lược đồ CSDL chính thức)
scripts/        Script nhập dữ liệu, sinh nội dung, quản trị
raw_data/       Dữ liệu câu hỏi và từ vựng gốc (CSV, JSONL)
docs/           Tài liệu kiến trúc, đặc tả, kế hoạch và báo cáo đồ án
```

Tài liệu kỹ thuật chi tiết (tiếng Anh) nằm ở [docs/README.md](docs/README.md).

## ⚙ Cài đặt và chạy

**Yêu cầu:** Node.js 20 trở lên, một project Supabase, khóa API OpenAI và khóa Azure Speech. FFmpeg được cài sẵn qua gói `ffmpeg-static`.

### 1. Clone repository

```bash
git clone https://github.com/huyelio/Speakora-AI-powered-English-Speaking-Practice.git
cd Speakora-AI-powered-English-Speaking-Practice
```

### 2. Cài thư viện

```bash
npm install
```

### 3. Cấu hình biến môi trường

Sao chép `.env.example` thành **hai** file cùng nội dung: `.env.local` (ứng dụng web đọc) và `.env` (worker và script đọc).

```env
PROJECT_URL=https://your-project-ref.supabase.co
PUBLISHABLE_KEY=...
SECRET_KEY=...              # service role key, chỉ dùng phía máy chủ
OPENAI_API_KEY=...
AZURE_SPEECH_KEY=...
AZURE_SPEECH_REGION=...
APP_URL=http://localhost:3000
```

Các biến `OPENAI_*_MODEL` và `OPENAI_*_VOICE` giữ giá trị mặc định trong `.env.example`.

> [!WARNING]
> Không thêm tiền tố `NEXT_PUBLIC_` cho `SECRET_KEY`, `OPENAI_API_KEY` hay khóa Azure.

### 4. Tạo cơ sở dữ liệu

Chạy lần lượt mọi file trong `supabase/migrations/` theo thứ tự tên file, trong SQL Editor của Supabase hoặc bằng Supabase CLI:

```bash
supabase db push
```

### 5. Nạp dữ liệu học

```bash
npm run questions:check                 # kiểm tra CSV câu hỏi (không ghi)
npm run questions:import -- raw_data    # nhập câu hỏi General English và IELTS
npm run vocabulary:import               # nhập kho từ vựng
npm run grammar:seed -- --publish       # nhập và xuất bản bài ngữ pháp
npm run tts:prebuild                    # (tùy chọn) tạo trước âm thanh cho từ vựng và câu hỏi
```

### 6. Chạy ứng dụng

Chạy **hai** tiến trình ở hai cửa sổ terminal:

```bash
npm run dev       # ứng dụng web tại http://localhost:3000
npm run worker    # worker chép lời và chấm bài
```

> [!NOTE]
> Không chạy worker thì bài nói sẽ dừng ở trạng thái "đang xử lý". Trình duyệt chỉ cho ghi âm trên `localhost` hoặc HTTPS.

Bản production:

```bash
npm run build
npm start
```

<details>
<summary><strong>🧪 Kiểm thử</strong></summary>

```bash
npm test                                # toàn bộ unit test (Vitest)
npx vitest run src/modules/practice     # test của một thư mục
npm run check                           # kiểm tra kiểu TypeScript
```

Test SQL tích hợp trong `src/modules/vocabulary-learning/` chỉ chạy khi đặt `V2_SQL_TEST=1` và cần Docker.

</details>

<details>
<summary><strong>📜 Script khác</strong></summary>

| Lệnh                                                | Tác dụng                                                                     |
| :-------------------------------------------------- | :--------------------------------------------------------------------------- |
| `npm run learning-path:seed-demo -- --password <p>` | Tạo tài khoản demo đang học giữa lộ trình                                    |
| `npm run learning-path:check`                       | Kiểm tra ngân hàng câu hỏi có đủ nội dung cho lộ trình                       |
| `npm run ielts:generate`                            | Dùng OpenAI soạn nháp đề IELTS (CSV trạng thái DRAFT) để quản trị viên duyệt |
| `npm run ielts:draft-sets -- <csv>`                 | Tạo đề IELTS nháp từ CSV đã nhập                                             |
| `npm run grammar:generate`                          | Dùng OpenAI soạn nháp bài ngữ pháp                                           |
| `npm run conversation:art`                          | Sinh ảnh minh họa cho các tình huống hội thoại                               |
| `npm run guest:purge`                               | Xóa phiên của khách đã hết hạn                                               |
| `npm run db:schema`                                 | Xuất ảnh chụp lược đồ ngân hàng câu hỏi                                      |
| `npm run demo:video`                                | Quay video demo theo kịch bản `docs/demo/kich-ban-quay-demo.md`              |

</details>

## 📄 Báo cáo đồ án

> [!TIP]
> Báo cáo trình bày khảo sát, lựa chọn công nghệ AI, phân tích thiết kế và cài đặt hệ thống.

<div align="center">
  <a href="docs/main.pdf" target="_blank">
    <img src="https://img.shields.io/badge/Xem_báo_cáo-PDF-red?style=for-the-badge&logo=adobeacrobatreader&logoColor=white" alt="Xem báo cáo" />
  </a>
  <p><i>Bấm vào nút trên để mở báo cáo.</i></p>
</div>

<details>
<summary><strong>Xuất PDF từ bản LaTeX</strong></summary>

Biên dịch [docs/main.tex](docs/main.tex) bằng XeLaTeX (ví dụ cài MiKTeX: `winget install MiKTeX.MiKTeX`), chạy hai lần để có mục lục và số hình:

```bash
cd docs
xelatex main.tex
xelatex main.tex
```

Ảnh dùng trong báo cáo cần đặt đúng đường dẫn mà `main.tex` khai báo: `ptit.png`, `UC/`, `SQ/`, `images/` (trong đó có `images/kien-truc.png`) và `anh-man-hinh/`. Thiếu `images/kien-truc.png` thì quá trình biên dịch dừng lại; các ảnh khác thiếu thì chỉ bị bỏ qua.

</details>

## 👥 Thành viên

| Họ và tên          | MSSV       | GitHub                                 |
| :----------------- | :--------- | :------------------------------------- |
| **Trần Quang Huy** | B22DCCN397 | [@huyelio](https://github.com/huyelio) |
| **Đỗ Đức Cảnh**    | B22DCCN086 | [@iAmKo0L](https://github.com/iAmKo0L) |

**Giảng viên hướng dẫn:** PGS. TS. Nguyễn Trọng Khánh

---

<div align="center">
  Made with ❤️ by the Speakora Team
</div>
