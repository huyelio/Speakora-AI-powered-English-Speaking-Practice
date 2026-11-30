# Weakness profile and pronunciation reviews (2026-11-29)

## Why

Weaknesses used to be the assessment's `recommendation_tags`. The model chose these tags without any definition in the prompt or any evidence. A roadmap review then came from the tags of a single session, and the dashboard took the tags shared by the two latest sessions, topic tags included. The report (§2.4, §3.3, §3.4.3) describes weaknesses as recurring, evidence-backed and judged by rules.

## What changed

- **Rules, not tags.** `src/modules/recommendations/weakness-sources.ts` derives weaknesses from:
  - per-criterion CEFR levels below the content level;
  - real corrections (an example whose corrected text differs from the transcript quote, ignored above the content level);
  - Azure pronunciation results: spoken words by the result page's rule (below 70), and word practice by `isWeakPronunciationResult`.

  FLUENCY and COHERENCE share one criterion, so both come from it. `recommendation_tags` are still produced and stored, but not read for weaknesses.
- **Recurring.** `weaknessProfile` marks a skill weak when it is weak in at least 2 of its 5 latest observations. Each conclusion keeps its sources and evidence. A pronunciation observation is weak with at least 2 different weak words. A source without data gives no observation.
- **One loader** (`loadLearnerWeakness`) with bounded queries is used by the dashboard, the General result and the roadmap. There is no new index and no change to `list_roadmap_launch_states`.
- **Roadmap reviews.**
  - A review needs the weakness in the profile and in the step's latest graded session.
  - PRONUNCIATION reviews point at the unit's PRONUNCIATION activity and list up to 5 weak words.
  - "Luyện các từ này" opens a word pronunciation session of the words found in the topic's word bank. Other words are only listed.
  - `/sync` records the review once a completed pronunciation session, created after the source session, holds every matched word (`complete_roadmap_pronunciation_review`, migration `202611290001_pronunciation_review.sql`).
- **Dashboard.** It does not rank topics by pronunciation, because a pronunciation weakness is about words, not topics.

## Behaviour changes to expect

- Reviews and `WEAKNESS_MATCH` appear less often: a weakness must recur. A learner with one graded session gets no review.
- At A1 only corrections can show a weakness, since no level is below A1.
- Topic tags such as TRAVEL no longer count as weaknesses on the dashboard.

## Report text to update

`docs/bao-cao-tot-nghiep.tex` in the repository is older than `docs/Báo cáo đồ án.pdf`: it still calls the roadmap a target design, and it has none of these sections. Apply the following sentences to the PDF's source.

- **§2.4.** Replace "Đề xuất dựa trên quy tắc … và điểm cần cải thiện." with:
  > Lộ trình được lập theo mục tiêu, mức nội dung, kiến thức tiên quyết và nội dung đã học. Điểm cần cải thiện được tổng hợp từ nhiều lượt luyện tập và dùng để đề xuất bài ôn có nguồn, không tự thay đổi cấu trúc lộ trình.
- **§3.3.** Add:
  > Kỹ năng cần cải thiện được suy ra bằng quy tắc, không do mô hình tự gắn nhãn: một tiêu chí được ghi nhận khi mức ước lượng thấp hơn mức nội dung hoặc khi phản hồi có câu sửa trích từ bài làm. Kỹ năng chỉ được xem là cần cải thiện khi lặp lại ở ít nhất hai trong năm lượt quan sát gần nhất; mỗi kết luận giữ mã bài và tiêu chí làm bằng chứng. Độ trôi chảy và mạch lạc dùng chung một tiêu chí nên không được tách riêng. Lượt thiếu dữ liệu không được tính là yếu.
- **§3.2.3.** Add:
  > Kỹ năng phát âm được tổng hợp từ cả bài nói và phiên luyện phát âm từ. Trong bài nói, từ cần luyện lại có độ chính xác dưới 70 hoặc có âm tiết dưới 70, thiếu hay thừa âm; trong luyện phát âm từ dùng quy tắc ở mục 3.6. Một lượt được ghi nhận khi có từ hai từ cần luyện lại; kỹ năng được xem là cần cải thiện khi điều này lặp lại ở ít nhất hai trong năm lượt gần nhất. Kết quả không quy đổi thành mức CEFR.
- **§3.4.3.** Replace "LLM cung cấp phản hồi, còn engine kiểm tra nhãn và ánh xạ tới nội dung ôn đã biên soạn." with:
  > LLM cung cấp phản hồi theo tiêu chí; engine suy ra kỹ năng cần cải thiện và ánh xạ tới nội dung ôn đã biên soạn. Gợi ý ôn phát âm kèm danh sách từ và bài nguồn, dẫn tới phiên luyện phát âm các từ có trong kho từ vựng của chủ đề.
- **§3.6.** Add:
  > Ôn phát âm chỉ được ghi nhận khi người học hoàn thành một phiên luyện phát âm mới, tạo sau bài nguồn và chứa đủ các từ được gợi ý; từ không có trong kho chỉ được hiển thị để lưu ý.
- **Database chapter.** Add `roadmap_review_completions`, with `PRONUNCIATION` and `review_pronunciation_session_id`.

## Verification

- Done:
  - unit, repository, migration and view tests;
  - `npm run check`;
  - `npm run build`;
  - migration applied to the live project (the new RPC answers `NOT_FOUND` for unknown ids);
  - `npm run test:e2e`: 3 of 3 against the dev server.
- The e2e suite now includes a pronunciation review test:
  - the seeded demo learner (`npm run learning-path:seed-demo`, now with grammar corrections and weak spoken words in two graded sessions) sees the review on Bước 3;
  - it opens a word pronunciation session of exactly the suggested words, and a second click resumes it;
  - once that session is completed, the sync records the review with `PRONUNCIATION_SESSION`.
- The run also updated assertions that were stale before this change: 9 preview steps since generated steps, the road's finish flag, the vocabulary quiz's auto-advance, and the today plan's wording.
- Pending:
  - `V2_SQL_TEST=1` run of the new RPC (needs Docker);
  - a manual run with real recording and grading.

## Known content gap

`social-situations`, the topic of Bước 1 and Bước 2 in the A1 roadmap, has no BEGINNER vocabulary in the bank. Pronunciation reviews on those steps can only list their words, without a practice button.
