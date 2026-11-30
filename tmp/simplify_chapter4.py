from pathlib import Path
import re,json
p=Path('docs/bao-cao-tot-nghiep.tex');s=p.read_text(encoding='utf-8')
Path('tmp/report-before-uc-consolidation.tex').write_text(s,encoding='utf-8')
a=s.index(r'\chapter{PHÂN TÍCH YÊU CẦU VÀ THIẾT KẾ HỆ THỐNG}');b=s.index(r'\chapter{CÀI ĐẶT VÀ KIỂM THỬ HỆ THỐNG}',a)
ch=s[a:b]
catalog=json.loads(Path('tmp/chapter4-uc-catalog.json').read_text(encoding='utf-8'))
def old(n):return dict(catalog[n-1])
ucs=[]
def add(title,actor,fr,desc,pre,post,steps,alt):
 ucs.append(dict(n=len(ucs)+1,title=title,actor=actor,fr=fr,desc=desc,pre=pre,post=post,steps=steps,alt=alt))
add('Quản lý tài khoản và xác thực','Khách, Người học, Quản trị viên','FR-01, FR-16','Đăng ký, đăng nhập, đăng xuất và khôi phục mật khẩu.','Có email hợp lệ để đăng ký hoặc tài khoản để đăng nhập.','Tài khoản hoặc phiên xác thực được cập nhật theo thao tác.',['Người sử dụng chọn đăng ký, đăng nhập, khôi phục mật khẩu hoặc đăng xuất.','Hệ thống kiểm tra dữ liệu và thực hiện luồng tương ứng qua Auth.','Khi đăng nhập, máy chủ kiểm tra vai trò và trạng thái rồi chuyển tới khu vực phù hợp.'],'Đăng ký chỉ tạo LEARNER. Khôi phục dùng liên kết email hợp lệ; đăng xuất kết thúc phiên. Dữ liệu sai, liên kết hết hạn hoặc tài khoản DISABLED được thông báo; client không tự cấp quyền ADMIN.')
u=old(5);u['n']=2;ucs.append(u)
add('Đánh giá đầu vào','Khách, Người học','FR-02, FR-04--FR-06, FR-12','Thực hiện Quick Check và nhận mức CEFR ước lượng.','Có bộ câu hỏi đã xuất bản; tài khoản ACTIVE hoặc phiên khách hợp lệ.','Lưu bài làm và kết quả cho đúng chủ phiên; tài khoản có thể dùng kết quả hợp lệ để cập nhật hồ sơ.',['Người sử dụng bắt đầu Quick Check; hệ thống xác định tài khoản hoặc tạo/đọc phiên khách.','Hệ thống giao ba câu hỏi; người sử dụng ghi âm và nộp bài.','Hệ thống nhận dạng, đánh giá và trả mức ước lượng, nhận xét, gợi ý.'],'Khách và Người học dùng cùng nội dung, quy trình và tiêu chí. Kết quả khách được truy cập qua phiên khách và không tự ghi vào hồ sơ tài khoản. Dữ liệu thiếu không tự quy thành mức thấp.')
u=old(6);u['n']=4;ucs.append(u)
add('Luyện IELTS Speaking','Khách, Người học','FR-04--FR-06, FR-12','Luyện IELTS Speaking theo bộ đề và nhận phản hồi.','Bộ đề đã xuất bản; tài khoản ACTIVE hoặc phiên khách hợp lệ.','Bài nộp và kết quả được lưu cho đúng chủ phiên.',['Người sử dụng chọn bộ đề; hệ thống xác định chủ phiên và chụp câu hỏi, thời gian, thứ tự.','Người sử dụng thực hiện các phần, ghi âm và nộp câu trả lời.','Hệ thống xử lý bài nói và cung cấp phản hồi theo tiêu chí IELTS.'],'Khách sử dụng cùng bộ đề, số câu, thời gian và tiêu chí với Người học; không tạo bộ đề hoặc luồng đánh giá riêng. Lỗi xử lý được thử lại trên bài đã nộp; band là kết quả ước lượng.')
for src in [8,9,10]:
 u=old(src);u['n']=len(ucs)+1;ucs.append(u)
add('Xem kết quả luyện tập','Khách, Người học','FR-06, FR-12','Xem trạng thái, phản hồi, bản chép lời và nghe lại bài nói.','Có bài luyện thuộc tài khoản hoặc phiên khách còn hiệu lực.','Hiển thị đúng kết quả được phép truy cập.',['Người sử dụng mở kết quả; máy chủ xác minh chủ phiên.','Hệ thống đọc trạng thái và trả phản hồi khi đã hoàn tất.','Người sử dụng xem bản chép lời, nghe bản ghi hoặc yêu cầu xử lý lại tác vụ thất bại.'],'Chưa hoàn tất hiển thị đang xử lý. Không có quyền hoặc phiên khách hết hạn thì từ chối. Nội dung phản hồi cùng loại bài không thay đổi theo việc có tài khoản hay không.')
add('Theo dõi lịch sử và hoạt động học tập','Người học','FR-10','Xem lịch sử bài nói, tiến độ ngày, XP và chuỗi ngày học.','Tài khoản ACTIVE.','Hiển thị dữ liệu thuộc tài khoản.',['Người học mở bảng điều khiển hoặc lịch sử.','Hệ thống tổng hợp hoạt động theo tài khoản, ngày địa phương và phân trang lịch sử.','Người học chọn một phiên để xem kết quả theo UC-09.'],'Chưa có dữ liệu hiển thị trạng thái trống; lỗi truy vấn được thông báo riêng. Không coi lịch sử bài nói là lịch sử đầy đủ mọi loại hoạt động.')
u=old(14);u['n']=11;u['alt']=u['alt'].replace('UC-11','UC-09');ucs.append(u)
u=old(19);u['n']=12;ucs.append(u)
add('Quản lý nội dung học tập','Quản trị viên','FR-14--FR-16','Quản lý chủ đề, câu hỏi, từ vựng, ngữ pháp/mẫu câu và bộ đề.','Tài khoản ACTIVE có vai trò ADMIN.','Nội dung, phiên bản, trạng thái và audit được cập nhật nhất quán.',['Admin chọn nhóm nội dung, tìm kiếm và mở bản ghi hoặc tạo mới.','Nhập/sửa dữ liệu theo loại: chủ đề và câu hỏi; từ, nghĩa, IPA; giải thích và ví dụ; bộ đề và thứ tự câu.','Hệ thống kiểm tra dữ liệu, nguồn, tham chiếu và phiên bản trước khi lưu.','Admin lưu nháp, xuất bản, ẩn hoặc xóa; hệ thống kiểm tra điều kiện và ghi audit cùng giao dịch.'],'Chỉ xuất bản dữ liệu đầy đủ, hợp lệ; chỉ xóa nháp chưa tham chiếu. Nội dung đã sử dụng giữ snapshot trong phiên. Tạo/sửa/xóa và xuất bản là các thao tác của UC này, không tách thành UC riêng.')
overview='\\hinhchobosung{Sơ đồ use case tổng quan của Speakora}{fig:use-case-tong-quan}{Vẽ một Use Case Diagram với 13 UC chính và ba tác nhân. Khách nối UC-01, UC-03, UC-05, UC-09; Người học nối UC-01--11; Quản trị viên nối UC-01, UC-12, UC-13. Các UC-03, UC-05, UC-09 dùng chung cho Khách và Người học. Không tách UC theo thao tác CRUD hoặc theo loại chủ phiên.}\n\n'
overview+='\\begin{longtable}{@{}p{1.6cm}p{8cm}p{4.7cm}@{}}\n\\toprule\n\\textbf{Mã} & \\textbf{Use case} & \\textbf{Tác nhân} \\\\\n\\midrule\\endhead\n'
for u in ucs:overview+='UC-%02d & %s & %s \\\\\n'%(u['n'],u['title'],u['actor'])
overview+='\\bottomrule\n\\caption{Các use case chính của hệ thống}\\label{tab:uc-index}\\\\\n\\end{longtable}\n\n\\subsection{Đặc tả các use case}\n\n'
for u in ucs:
 name='UC-%02d: %s'%(u['n'],u['title'])
 overview+='\\subsubsection{'+name+'}\n\n\\noindent\\textbf{Yêu cầu liên quan:} '+u['fr']+'.\n\n\\begingroup\n\\small\n\\setstretch{1.1}\n\\begin{longtable}{|p{0.22\\linewidth}|p{\\dimexpr0.78\\linewidth-4\\tabcolsep-3\\arrayrulewidth\\relax}|}\n\\hline\n'
 for title,key in [('Tên use case',None),('Mô tả','desc'),('Tác nhân','actor'),('Tiền điều kiện','pre'),('Hậu điều kiện','post')]:overview+=title+' & '+(name if key is None else u[key])+r' \\ \hline'+'\n'
 overview+='Luồng chính & \\begin{luongusecase}\n'+''.join('\\item '+v+'\n' for v in u['steps'])+'\\end{luongusecase} \\\\ \\hline\nThay thế/ngoại lệ & '+u['alt']+' \\\\ \\hline\n\\caption{Đặc tả '+name+'}\\label{tab:uc-%02d}\\\\\n\\end{longtable}\n\\endgroup\n\n'%u['n']
start=ch.index(r'\hinhchobosung{Sơ đồ use case tổng quan');end=ch.index(r'\section{Phân tích yêu cầu phi chức năng}',start)
ch=ch[:start]+overview+ch[end:]
# Remove guest-only product variants; retain ownership and temporary data lifecycle.
ch=ch.replace('Khách sử dụng hai trải nghiệm công khai là đánh giá đầu vào mẫu và bài IELTS Speaking mô phỏng rút gọn.','Khách được đánh giá đầu vào và luyện IELTS Speaking bằng cùng chức năng, bộ nội dung và tiêu chí đánh giá với Người học. Các use case này không tách riêng theo trạng thái đăng nhập.')
ch=ch.replace('Bắt đầu bài mẫu được công khai','Đánh giá đầu vào, luyện IELTS và xem kết quả').replace('Làm bài dùng thử công khai & Có & Không cần phiên khách & Không cần','Đánh giá đầu vào và luyện IELTS & Có & Có & Không mặc định')
ch=ch.replace('Thời hạn dùng thử và kết quả','Thời hạn truy cập dữ liệu khách').replace('Xóa cookie không phải cơ chế hạn mức duy nhất; máy chủ kiểm tra thêm tần suất theo nguồn truy cập.','Máy chủ kiểm tra tần suất yêu cầu để kiểm soát tải xử lý.')
ch=re.sub(r'    \\item Mỗi phiên khách được tạo tối đa[^\n]+',r'    \\item Khách và Người học thực hiện cùng luồng nghiệp vụ của chức năng được phép truy cập. Khác biệt nằm ở chủ sở hữu và lưu trữ: khách dùng cookie phiên, còn tài khoản lưu lịch sử cá nhân. Phiên khách hết hạn không được đọc, nộp hoặc yêu cầu xử lý lại.',ch)
ch=re.sub(r'    \\item Quick Check mẫu[^\n]+',r'    \\item Quick Check gồm ba câu theo cấu hình chung. Bộ IELTS quy định số câu, thứ tự phần và thời gian thống nhất cho Khách và Người học. Chỉ nội dung PUBLISHED được cấp cho phiên mới.',ch)
ch=ch.replace('khách không được cộng XP hoặc tạo baseline tài khoản','kết quả khách không tự cộng XP hoặc cập nhật hồ sơ tài khoản')
ch=ch.replace('Tạo phiên dùng thử không Auth user; giới hạn loại bài, số lượt và thời hạn.','Cấp quyền theo phiên khách cho các chức năng chung; kiểm tra chủ sở hữu, thời hạn và tần suất yêu cầu.')
ch=ch.replace('Tạo phiên/hạn mức','Tạo phiên/bản chụp').replace('không cấp hạn mức guest mới hoặc cộng thưởng lặp','không tạo phiên trùng hoặc cộng thưởng lặp').replace('Hiển thị rõ mẫu rút gọn, mức ước lượng','Hiển thị rõ cấu trúc bài, mức ước lượng')
ch=ch.replace('chỉ cấp bài mẫu đủ điều kiện','cấp cùng chức năng đánh giá đầu vào và IELTS theo quyền truy cập')
ch=re.sub(r'\\path\{(?:trial_type|quick_check_used|ielts_used|guest_enabled)\}[^\n]*\n','',ch)
ch=ch.replace('chủ sở hữu khi dùng thử','chủ sở hữu khi chưa đăng nhập').replace('bắt buộc với bộ đề dùng thử','bộ đề được chọn cho Quick Check hoặc IELTS')
ch=re.sub(r'CHECK đúng một trong user\\_id và guest\\_session\\_id có giá trị\.[^\n]+',r'CHECK đúng một trong user\\_id và guest\\_session\\_id có giá trị. Loại chức năng lưu ở session\\_kind, bộ đề tham chiếu practice\\_set\\_id; không tạo loại bài riêng cho khách. Hết hạn được kiểm tra từ guest\\_sessions. Chế độ IELTS/GENERAL; số câu và thứ tự được kiểm tra theo bộ đề chung. Trạng thái IN\\_PROGRESS, PROCESSING, COMPLETED hoặc FAILED.',ch)
ch=ch.replace('Phiên khách và hạn mức dùng thử.','Phiên truy cập của khách.')
ch=re.sub(r'Hạn mức được giữ trong cùng giao dịch[^\n]+','Cookie xác định chủ phiên và không tự cấp quyền sau expires\\_at. Giới hạn tần suất áp dụng ở lớp tiếp nhận yêu cầu; không đặt hạn mức một bài mỗi loại trong mô hình dữ liệu.',ch)
ch=ch.replace('Bộ đề mẫu được biên soạn.','Bộ đề được biên soạn dùng chung cho các chủ phiên.').replace('IELTS\\_MOCK hoặc QUICK\\_CHECK','IELTS hoặc QUICK\\_CHECK').replace('Mô tả phạm vi rút gọn.','Mô tả cấu trúc và yêu cầu của bộ đề.')
ch=re.sub(r'Chỉ cấp bộ PUBLISHED với các câu hợp lệ;[^\n]+','Chỉ cấp bộ PUBLISHED với các câu hợp lệ. Bộ IELTS lưu thứ tự phần và cấu hình thời gian; Quick Check có ba câu. Kiểm tra cấu trúc trong giao dịch xuất bản/tạo phiên. Khách và Người học chọn từ cùng danh mục; cùng một bộ đề có cùng cấu hình và tiêu chí đánh giá.',ch)
ch=ch.replace('giao dịch giữ hạn mức đồng thời tạo phiên và bản chụp câu hỏi','giao dịch tạo phiên và bản chụp câu hỏi giống luồng tài khoản')
# Renumber sequence diagrams to match the thirteen main functions.
start=ch.index(r'\section{Thiết kế sơ đồ tuần tự cho từng chức năng}')
guides=[
'Thể hiện thao tác xác thực và Auth; đăng nhập đọc vai trò và trạng thái. Đăng ký, đăng xuất và khôi phục là các luồng trong cùng nhóm chức năng.',
'Xác thực tài khoản, đọc và cập nhật hồ sơ cùng mục tiêu trong giao dịch.',
'Giao diện bắt đầu Quick Check; máy chủ xác định tài khoản hoặc cookie khách, tạo phiên từ bộ câu chung; nộp bài, worker nhận dạng và đánh giá; trả kết quả. Chỉ tài khoản cập nhật hồ sơ.',
'Tạo phiên General theo chủ đề, lưu snapshot; tiếp nhận bản ghi và tác vụ; worker nhận dạng, đánh giá rồi lưu kết quả.',
'Xác định tài khoản hoặc phiên khách; chọn cùng bộ IELTS, chụp cấu hình; tiếp nhận bài và dùng chung worker STT/assessment. Hai chủ thể dùng cùng luồng, không tách sơ đồ khách.',
'Tạo phiên thẻ từ, hiển thị nội dung và lưu tự đánh giá; hoàn tất khi đủ thẻ.',
'Tạo phiên, nộp bản ghi, phân tích Azure và lưu kết quả phát âm theo mục.',
'Tạo tình huống, lưu lượt người học, sinh và lưu lời đáp, lặp trao đổi rồi kết thúc phiên.',
'Xác minh chủ phiên bằng tài khoản hoặc cookie; đọc trạng thái, đánh giá, bản chép lời; trả âm thanh khi yêu cầu có quyền. Dùng một sơ đồ đọc kết quả chung.',
'Đọc tài khoản, tổng hợp mục tiêu ngày, XP, streak và lịch sử phân trang; trả dữ liệu hiển thị.',
'Đọc hồ sơ, lộ trình và kế hoạch ngày; xác nhận lộ trình, tạo launch gắn hoạt động; cập nhật completion từ kết quả hợp lệ.',
'Kiểm tra ADMIN và ACTIVE; tìm người học; cập nhật khóa/mở khóa cùng audit trong giao dịch.',
'Kiểm tra ADMIN; đọc hoặc sửa nội dung theo nhóm, kiểm tra phiên bản và dữ liệu; lưu nháp/xuất bản/ẩn/xóa hợp lệ cùng audit. Các loại nội dung dùng chung cơ chế quản trị.'
]
seq='\\section{Thiết kế sơ đồ tuần tự cho từng chức năng}\n\n'
for u,g in zip(ucs,guides):
 name='UC-%02d: %s'%(u['n'],u['title'])
 seq+='\\subsection{'+name+'}\n\n\\hinhchobosung{Biểu đồ tuần tự -- '+name+'}{fig:sequence-main-%02d}{%s}\n\n'%(u['n'],g)
ch=ch[:start]+seq
p.write_text(s[:a]+ch+s[b:],encoding='utf-8')
print('Consolidated chapter 4 to 13 shared main UCs; other chapters preserved.')
