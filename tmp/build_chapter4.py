from pathlib import Path
import re,json
p=Path('docs/bao-cao-tot-nghiep.tex')
base=Path('tmp/chapter4-base-dictionary.tex').read_text(encoding='utf-8')
def esc(s): return s.replace('_',r'\_')
def row(n,t,d): return '\\path{'+n+'} & '+esc(t)+' & '+esc(d)+r' \\'+'\n'
def extend(name,fields):
 global base
 pat=r'(\\subsubsection\{Bảng '+re.escape(esc(name))+r'\}.*?)(?=\\subsubsection|\\subsection\{Toàn vẹn|\Z)'
 m=re.search(pat,base,re.S)
 assert m,name
 block=m.group(1)
 block=block.replace('\\bottomrule', ''.join(row(*f) for f in fields)+'\\bottomrule',1)
 base=base[:m.start()]+block+base[m.end():]
base=base.replace('gồm 27 bảng thuộc schema', 'được thiết kế với 38 bảng thuộc schema').replace('ERD gồm 27 bảng public','ERD gồm 38 bảng public')
base=base.replace('Kho nội dung được tách', 'Thiết kế tái sử dụng 27 bảng nghiệp vụ và bổ sung 11 bảng cho quyền, khách, học liệu, bộ đề, nhật ký và lộ trình. Các phần bổ sung là thiết kế cần triển khai bằng migration. Kho nội dung được tách',1)
extend('profiles',[('locale','TEXT NN','Ngôn ngữ vi hoặc en; mặc định vi.')])
extend('vocabulary_items',[('cefr_level','TEXT NULL','Mức A1--C2 của nội dung; không suy tự động từ ba mức độ khó.')])
base=re.sub(r'\\path\{guest_token_hash\}[^\n]*\n','',base)
extend('practice_sessions',[
 ('guest_session_id','UUID FK NULL','Tham chiếu guest_sessions.id; chủ sở hữu khi dùng thử.'),
 ('trial_type','TEXT NULL','QUICK_CHECK hoặc IELTS_MOCK, chỉ có ở phiên khách.'),
 ('practice_set_id','UUID FK NULL','Tham chiếu practice_sets.id; bắt buộc với bộ đề dùng thử.')])
base=base.replace('Chủ sở hữu là tài khoản hoặc mã khách, đúng một trong hai.', 'CHECK đúng một trong user\\_id và guest\\_session\\_id có giá trị. Phiên khách bắt buộc có trial\\_type và practice\\_set\\_id; phiên tài khoản có trial\\_type NULL. UNIQUE(guest\\_session\\_id, trial\\_type) giữ một lần dùng thử mỗi loại. Hết hạn truy cập được suy từ phiên khách, không thêm trạng thái job.')
for name in ['topics','question_groups','questions','vocabulary_items']:
 start=base.index('\\subsubsection{Bảng '+esc(name)+'}')
 end=base.find('\\subsubsection',start+20)
 if end<0: end=len(base)
 block=base[start:end]
 if r'\path{status}' in block:
  block=re.sub(r'\\path\{status\}[^\n]*',lambda _:row('status','TEXT NN','DRAFT, PUBLISHED hoặc ARCHIVED; mặc định DRAFT.').rstrip(),block)
 else: block=block.replace('\\bottomrule',row('status','TEXT NN','DRAFT, PUBLISHED hoặc ARCHIVED; mặc định DRAFT.')+'\\bottomrule',1)
 block=block.replace('Trạng thái DRAFT, ACTIVE hoặc ARCHIVED.','Trạng thái DRAFT, PUBLISHED hoặc ARCHIVED.')
 base=base[:start]+block+base[end:]
 fields=[('created_by','UUID FK NULL','Tham chiếu auth.users.id; người tạo, NULL với dữ liệu seed.'),('updated_by','UUID FK NULL','Tham chiếu auth.users.id; người sửa gần nhất.')]
 if r'\path{version}' not in block: fields.append(('version','INTEGER NN','Phiên bản từ 1; tăng khi sửa nội dung.'))
 extend(name,fields)
extend('topics',[('tags','TEXT[] NN','Nhãn tìm kiếm, mặc định mảng rỗng.')])
extend('vocabulary_items',[('normalized_term','TEXT NN','Từ đã chuẩn hóa để kiểm tra trùng.'),('sense_key','TEXT NN','Khóa phân biệt nghĩa; mặc định main. UNIQUE(topic_id, normalized_term, sense_key).')])
base=base[:base.index('\\subsection{Toàn vẹn')]
# Column dictionaries for designed tables. NN = required; NULL = optional.
tables=[
('user_roles','Vai trò tài khoản.',[
('user_id','UUID PK FK','Tham chiếu auth.users.id.'),('role','TEXT NN','LEARNER hoặc ADMIN; đăng ký công khai chỉ nhận LEARNER.'),('assigned_by','UUID FK NULL','Tham chiếu auth.users.id; NULL khi cấp quản trị ban đầu.'),('updated_at','TIMESTAMPTZ NN','Thời điểm thay đổi; mặc định now().')], 'Một vai trò mỗi tài khoản. Chỉ luồng quản trị được cấp quyền mới thay đổi vai trò; không lấy từ metadata do client tự sửa.'),
('account_statuses','Trạng thái truy cập tài khoản.',[
('user_id','UUID PK FK','Tham chiếu auth.users.id.'),('status','TEXT NN','ACTIVE hoặc DISABLED; mặc định ACTIVE.'),('disabled_at','TIMESTAMPTZ NULL','Có giá trị khi DISABLED.'),('disabled_reason','TEXT NULL','Lý do bắt buộc khi khóa.'),('updated_by','UUID FK NULL','Tham chiếu auth.users.id.'),('updated_at','TIMESTAMPTZ NN','Thời điểm thay đổi.')], 'Trạng thái và thời điểm/lý do khóa phải nhất quán. Kiểm tra trạng thái hiện tại trên mỗi thao tác có bảo vệ, kể cả khi JWT còn hiệu lực.'),
('guest_sessions','Phiên khách và hạn mức dùng thử.',[
('id','UUID PK','Định danh phía máy chủ.'),('token_hash','TEXT NN UQ','Giá trị băm token ngẫu nhiên; token thô chỉ ở cookie HttpOnly.'),('status','TEXT NN','ACTIVE, EXPIRED hoặc PURGING.'),('quick_check_used','SMALLINT NN','0 hoặc 1; mặc định 0.'),('ielts_used','SMALLINT NN','0 hoặc 1; mặc định 0.'),('created_at','TIMESTAMPTZ NN','Thời điểm tạo.'),('expires_at','TIMESTAMPTZ NN','created_at cộng 24 giờ.')], 'Hạn mức được giữ trong cùng giao dịch tạo phiên luyện, không tăng lại khi retry. Cookie không tự cấp quyền sau expires_at. Hạn mức theo phiên kết hợp giới hạn tần suất theo IP, không bảo đảm nhận diện một người qua nhiều trình duyệt.'),
('grammar_items','Học liệu ngữ pháp và mẫu câu.',[
('id','UUID PK','Định danh học liệu.'),('topic_id','UUID FK NULL','Tham chiếu topics.id.'),('title','TEXT NN','Tiêu đề không rỗng.'),('explanation','TEXT NN','Giải thích ngắn.'),('examples','JSONB NN','Mảng ví dụ có câu tiếng Anh và giải thích; không rỗng khi xuất bản.'),('cefr_level','TEXT NN','A1--C2.'),('tags','TEXT[] NN','Nhãn nội dung; mặc định rỗng.'),('status','TEXT NN','DRAFT, PUBLISHED hoặc ARCHIVED.'),('version','INTEGER NN','Từ 1.'),('created_by','UUID FK NULL','Tham chiếu auth.users.id.'),('updated_by','UUID FK NULL','Tham chiếu auth.users.id.'),('created_at','TIMESTAMPTZ NN','Thời điểm tạo.'),('updated_at','TIMESTAMPTZ NN','Thời điểm sửa.')], 'Xuất bản phải đủ giải thích, ví dụ và mức nội dung; hoạt động đã giao giữ snapshot học liệu.'),
('practice_sets','Bộ đề mẫu được biên soạn.',[
('id','UUID PK','Định danh bộ đề.'),('code','TEXT NN UQ','Mã bộ đề.'),('kind','TEXT NN','IELTS_MOCK hoặc QUICK_CHECK.'),('title','TEXT NN','Tên hiển thị.'),('description','TEXT NULL','Mô tả phạm vi rút gọn.'),('status','TEXT NN','DRAFT, PUBLISHED hoặc ARCHIVED.'),('guest_enabled','BOOLEAN NN','Cho phép dùng thử; mặc định false.'),('source_ref','TEXT NULL','Nguồn nội dung; bắt buộc khi xuất bản.'),('rights_confirmed','BOOLEAN NN','Đã xác nhận quyền sử dụng; mặc định false.'),('version','INTEGER NN','Từ 1.'),('created_by','UUID FK NULL','Tham chiếu auth.users.id.'),('updated_by','UUID FK NULL','Tham chiếu auth.users.id.'),('created_at','TIMESTAMPTZ NN','Thời điểm tạo.'),('updated_at','TIMESTAMPTZ NN','Thời điểm sửa.')], 'Chỉ cấp bộ PUBLISHED với các câu hợp lệ; khách cần thêm guest_enabled. IELTS mô phỏng rút gọn có năm câu Part 1, 1, 2, 3, 3; Quick Check có ba câu. Kiểm tra số lượng và cấu trúc trong giao dịch xuất bản/tạo phiên.'),
('practice_set_questions','Câu hỏi có thứ tự trong bộ đề.',[
('id','UUID PK','Định danh mục.'),('set_id','UUID FK NN','Tham chiếu practice_sets.id.'),('question_id','UUID FK NN','Tham chiếu questions.id.'),('sequence_no','SMALLINT NN','Vị trí từ 1.'),('prep_seconds','INTEGER NULL','Thời gian chuẩn bị ghi đè, không âm.'),('answer_seconds','INTEGER NULL','Thời gian trả lời ghi đè, lớn hơn 0.')], 'UNIQUE(set_id, sequence_no) và UNIQUE(set_id, question_id). Khi tạo phiên, sao chụp câu và cấu hình vào session_questions, không đọc bộ đề động để thay đổi bài đang làm.'),
('admin_audit_logs','Nhật ký thao tác quản trị.',[
('id','UUID PK','Định danh sự kiện.'),('actor_id','UUID FK NULL','Tham chiếu auth.users.id; SET NULL khi xóa tài khoản.'),('actor_role','TEXT NN','Vai trò tại thời điểm thao tác.'),('action','TEXT NN','CREATE, UPDATE, PUBLISH, ARCHIVE, DELETE, DISABLE hoặc ENABLE.'),('target_type','TEXT NN','Loại đối tượng tác động.'),('target_id','UUID NN','Định danh đa hình, không khai báo FK.'),('reason','TEXT NULL','Lý do khóa/ẩn khi nghiệp vụ yêu cầu.'),('metadata','JSONB NN','Tóm tắt thay đổi; không lưu mật khẩu, token hay nội dung bài nói riêng tư.'),('request_id','UUID NN UQ','Khóa chống ghi lặp thao tác.'),('created_at','TIMESTAMPTZ NN','Thời điểm ghi.')], 'Ghi cùng giao dịch thay đổi dữ liệu; người dùng thông thường không có quyền sửa/xóa nhật ký.'),
('learning_paths','Lộ trình cá nhân theo phiên bản.',[
('id','UUID PK','Định danh lộ trình.'),('user_id','UUID FK NN','Tham chiếu auth.users.id.'),('goal_code','TEXT NN','Mục tiêu giao tiếp.'),('content_level','TEXT NN','Mức nội dung đã xác nhận.'),('daily_minutes','INTEGER NN','5, 10, 15, 20 hoặc 30.'),('status','TEXT NN','ACTIVE hoặc ARCHIVED.'),('revision','INTEGER NN','Phiên bản lộ trình từ 1.'),('catalog_version','TEXT NN','Phiên bản danh mục đã chọn.'),('steps_snapshot','JSONB NN','Mảng bước và hoạt động với mã, phiên bản, thứ tự, tiên quyết, thời lượng và học liệu nguồn.'),('created_at','TIMESTAMPTZ NN','Thời điểm tạo.'),('updated_at','TIMESTAMPTZ NN','Thời điểm sửa.')], 'Chỉ mục duy nhất có điều kiện theo user_id khi ACTIVE. Danh mục có thể được phát hành bằng dữ liệu seed có phiên bản. Mã bước trong JSON không phải FK; đổi mục tiêu giữ lộ trình cũ ARCHIVED.'),
('roadmap_activity_progress','Tiến độ hoạt động được giao.',[
('id','UUID PK','Định danh tiến độ.'),('user_id','UUID FK NN','Tham chiếu auth.users.id.'),('activity_id','TEXT NN','Mã hoạt động trong danh mục.'),('activity_version','TEXT NN','Phiên bản hoạt động.'),('state','TEXT NN','NOT_STARTED, IN_PROGRESS hoặc DONE.'),('completion_source','TEXT NULL','ACKNOWLEDGED hoặc SOURCE_SESSION.'),('practice_session_id','UUID FK NULL','Tham chiếu practice_sessions.id khi hoàn thành bài nói.'),('completed_at','TIMESTAMPTZ NULL','Có khi DONE.')], 'UNIQUE(user_id, activity_id, activity_version). Bài nói cần phiên nguồn đúng người, đúng launch, COMPLETED và đánh giá hợp lệ; không xét điểm để hoàn thành. Khách không ghi tiến độ lộ trình.'),
('roadmap_launches','Liên kết hoạt động với phiên thực hành.',[
('id','UUID PK','Định danh lần mở.'),('user_id','UUID FK NN','Tham chiếu auth.users.id.'),('path_id','UUID FK NN','Tham chiếu learning_paths.id.'),('step_id','TEXT NN','Mã bước trong snapshot; không phải FK.'),('activity_id','TEXT NN','Mã hoạt động đã giao.'),('activity_version','TEXT NN','Phiên bản hoạt động.'),('purpose','TEXT NN','INITIAL, REPEAT hoặc REVIEW.'),('review_item_id','TEXT NULL','Mã gợi ý ôn trong snapshot.'),('practice_session_id','UUID FK NULL UQ','Tham chiếu practice_sessions.id; có khi BOUND.'),('request_id','UUID NN','Khóa yêu cầu từ client.'),('payload_hash','TEXT NN','Kiểm tra cùng khóa có cùng dữ liệu.'),('state','TEXT NN','PENDING hoặc BOUND.'),('created_at','TIMESTAMPTZ NN','Thời điểm tạo.')], 'UNIQUE(user_id, request_id). Tạo phiên và bind trong một giao dịch; BOUND bắt buộc có phiên. Một phiên không tính cho nhiều hoạt động. Retry cùng khóa trả cùng lần mở.'),
('roadmap_daily_plans','Kế hoạch ngày được lưu ổn định.',[
('id','UUID PK','Định danh kế hoạch.'),('user_id','UUID FK NN','Tham chiếu auth.users.id.'),('local_date','DATE NN','Ngày địa phương.'),('timezone_snapshot','TEXT NN','Múi giờ lúc lập kế hoạch.'),('path_id','UUID FK NN','Tham chiếu learning_paths.id.'),('path_revision','INTEGER NN','Revision lộ trình được sử dụng.'),('revision','INTEGER NN','Phiên bản kế hoạch từ 1.'),('items_snapshot','JSONB NN','Tối đa bốn hoạt động hiện hành, tối đa một gợi ý ôn; giữ mục đã hủy để truy vết.'),('updated_at','TIMESTAMPTZ NN','Thời điểm cập nhật.')], 'UNIQUE(user_id, local_date). Thay thời gian chỉ sắp lại phần chưa làm, không xóa lịch sử. Gợi ý ôn giữ kết quả nguồn và cần lần thực hiện mới để tính đã ôn.')]
for name,desc,fields,rules in tables:
 base+='\n\\subsubsection{Bảng '+esc(name)+'}\n\n'+desc+'\n\n\\begingroup\n\\small\n\\setstretch{1.05}\n\\begin{longtable}{@{}p{0.26\\linewidth}p{0.18\\linewidth}p{\\dimexpr0.56\\linewidth-4\\tabcolsep\\relax}@{}}\n\\toprule\n\\textbf{Thuộc tính} & \\textbf{Kiểu} & \\textbf{Mô tả và ràng buộc} \\\\\n\\midrule\\endfirsthead\n\\toprule\n\\textbf{Thuộc tính} & \\textbf{Kiểu} & \\textbf{Mô tả và ràng buộc} \\\\\n\\midrule\\endhead\n'
 base+=''.join(row(*f) for f in fields)+'\\bottomrule\n\\caption{Đặc tả bảng '+esc(name)+'}\\label{tab:db-'+name.replace('_','-')+'}\\\\\n\\end{longtable}\n\\endgroup\n\n'+esc(rules)+'\n'
base+=r'''
\subsection{Toàn vẹn và truy cập dữ liệu}

Vai trò và trạng thái tài khoản được kiểm tra phía máy chủ trước các yêu cầu có bảo vệ. Admin quản lý thông tin tài khoản và nội dung, không mặc định được đọc bản ghi âm hay phản hồi riêng tư của người học. RLS giới hạn dữ liệu theo chủ sở hữu; quyền dịch vụ không thay thế kiểm tra quyền ở nghiệp vụ.

Với khách, giao dịch giữ hạn mức đồng thời tạo phiên và bản chụp câu hỏi. Tác vụ dùng chung worker nhưng không cập nhật XP, streak, hồ sơ hoặc lộ trình. Worker kiểm tra hạn dùng trước lời gọi AI và trước ghi kết quả; yêu cầu đọc hết hạn bị từ chối ngay cả khi tác vụ dọn dữ liệu chưa chạy. Token thô không lưu trong cơ sở dữ liệu và không truyền trong URL.

Tác vụ dọn đánh dấu PURGING, ngăn xử lý mới, xóa tệp âm thanh rồi mới xóa metadata và các bản ghi phụ thuộc. Nếu xóa Storage thất bại, giữ metadata để thử lại; không mất đường dẫn khi tệp còn tồn tại. Xóa dữ liệu khách không ảnh hưởng phiên tài khoản.

Các thao tác quản trị thay đổi nội dung và ghi audit trong cùng giao dịch. Kiểm tra revision tránh ghi đè bản sửa mới hơn. Nội dung xuất bản phải có nguồn và đủ các thuộc tính bắt buộc; ẩn nội dung ngăn cấp bài mới, còn bản chụp của phiên đã tạo được giữ. Chỉ xóa cứng bản nháp chưa được tham chiếu. Trạng thái PUBLISHED được ánh xạ thống nhất với cờ khả dụng khi chuyển đổi schema, không duy trì hai điều kiện trái ngược nhau.

Khóa lũy đẳng và ràng buộc duy nhất chống tạo bài, tác vụ và thưởng trùng. Storage và PostgreSQL không thuộc một giao dịch; khi mất phản hồi cần đối chiếu khóa trước khi dọn tệp. Các FK dùng CASCADE cho dữ liệu phụ thuộc bị xóa cùng phiên khách, RESTRICT cho nguồn nội dung đang tham chiếu và SET NULL cho người thao tác trong audit. Liên kết trong JSONB và định danh đa hình được kiểm tra bởi nghiệp vụ, không mô tả như FK vật lý.

'''
Path('tmp/chapter4-new-dictionary.tex').write_text(base,encoding='utf-8')
seq=Path('tmp/chapter4-base-sequences.tex').read_text(encoding='utf-8')
seq=seq[:seq.index('\\subsection{UC-14:')]
catalog=json.loads(Path('tmp/chapter4-uc-catalog.json').read_text(encoding='utf-8'))
guides={14:'Kiểm tra tài khoản, đọc lộ trình và kế hoạch ngày; xác nhận preview, tạo launch và bind phiên đúng hoạt động; cập nhật completion từ kết quả hợp lệ. Tách các pha thành hình nếu cần.',15:'Trình duyệt yêu cầu trải nghiệm; máy chủ tạo hoặc đọc cookie HttpOnly, kiểm tra thời hạn và trả danh sách bộ đề dùng thử đã xuất bản.',16:'Kiểm tra cookie, thời hạn và giới hạn tần suất; giữ hạn mức QUICK CHECK cùng giao dịch tạo phiên ba câu; tiếp nhận bài và dùng worker chung để lưu kết quả tạm.',17:'Kiểm tra phiên khách và hạn mức IELTS; chọn bộ đề xuất bản cho khách, chụp năm câu theo Part 1/1/2/3/3; nộp bài và xử lý nền dùng chung.',18:'Đọc cookie, kiểm tra quyền phiên và thời hạn trước truy vấn trạng thái, kết quả hoặc âm thanh; không ghi hồ sơ và thưởng.',19:'Kiểm tra ADMIN và trạng thái ACTIVE; đọc danh sách tài khoản người học; thao tác khóa hoặc mở khóa ghi trạng thái và audit trong một giao dịch.',20:'Kiểm tra ADMIN; tải và sửa chủ đề, câu hỏi với version; kiểm tra tham chiếu và lưu thay đổi cùng audit. Xuất bản theo UC-24.',21:'Kiểm tra ADMIN; kiểm tra từ, nghĩa, ví dụ, IPA và khóa phân biệt nghĩa; lưu dữ liệu cùng audit với kiểm tra phiên bản.',22:'Kiểm tra ADMIN; kiểm tra giải thích, ví dụ và CEFR; lưu học liệu mẫu câu cùng audit.',23:'Kiểm tra ADMIN; đọc câu nguồn, sắp thứ tự bộ đề; kiểm tra cấu trúc Quick Check hoặc IELTS rút gọn, lưu bộ đề và audit trong giao dịch.',24:'Kiểm tra ADMIN và version; kiểm tra tính đầy đủ và tham chiếu; giao dịch xuất bản, ẩn hoặc xóa nháp hợp lệ cùng audit; giữ snapshot phiên cũ.',25:'Kiểm tra tài khoản ACTIVE; tạo Quick Check ba câu thuộc tài khoản, tiếp nhận bài và gọi pipeline xử lý chung; lưu mức ước lượng hợp lệ với nguồn QUICK CHECK vào hồ sơ.'}
for uc in catalog[13:]:
 n=uc['n']; title=uc['title']
 seq+='\\subsection{UC-%02d: %s}\n\n\\hinhchobosung{Biểu đồ tuần tự -- UC-%02d: %s}{fig:sequence-uc-%02d}{%s}\n\n'%(n,title,n,title,n,guides[n])
seq+='% RÀ SOÁT PHẠM VI MỚI: Hình đăng nhập cần đọc role/status; IELTS tài khoản chọn bộ đề đã xuất bản; mọi chức năng tài khoản kiểm tra ACTIVE. Các hình đang có cần đối chiếu lại trước nghiệm thu.\n'
Path('tmp/chapter4-new-sequences.tex').write_text(seq,encoding='utf-8')
current=p.read_text(encoding='utf-8')
start=current.index('\\chapter{PHÂN TÍCH YÊU CẦU VÀ THIẾT KẾ HỆ THỐNG}')
end=current.index('\\chapter{CÀI ĐẶT VÀ KIỂM THỬ HỆ THỐNG}',start)
Path('tmp/report-before-chapter4-assembly.tex').write_text(current,encoding='utf-8')
p.write_text(current[:start]+Path('tmp/chapter4-new-front.tex').read_text(encoding='utf-8')+base+seq+current[end:],encoding='utf-8')
print('Updated chapter 4: 25 use cases, 38 table dictionaries; preserved other chapters.')
