from pathlib import Path
import ast,re,shutil
p=Path('docs/bao-cao-tot-nghiep.tex');s=p.read_text(encoding='utf-8')
Path('tmp/report-before-final-uc-diagram.tex').write_text(s,encoding='utf-8')
tree=ast.parse(Path('tmp/detail_uc_specs.py').read_text(encoding='utf-8'))
old=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='data' for t in n.targets))
# tuple = trigger, pre, post, failure, main, alternatives, exceptions.
def spec(pre,post,steps,exceptions,alts=[]):return ('',pre,post,'',steps,alts,exceptions)
reg=spec('Khách chưa có tài khoản và truy cập được hộp thư đăng ký.','Tài khoản Người học được tạo; chuyển tới đăng nhập hoặc xác minh email theo cấu hình xác thực.',[
'Khách chọn Đăng ký tài khoản trên trang công khai.', 'Hệ thống hiển thị biểu mẫu email, mật khẩu và xác nhận mật khẩu.', 'Khách nhập thông tin, đồng ý các điều kiện được hiển thị và gửi đăng ký.', 'Hệ thống kiểm tra trường bắt buộc, định dạng email, chính sách mật khẩu và hai mật khẩu khớp nhau.', 'Hệ thống yêu cầu dịch vụ xác thực tạo tài khoản với vai trò Người học.', 'Hệ thống thông báo tạo tài khoản thành công và hướng dẫn xác minh email nếu cần; sau đó người dùng đăng nhập.'],[
'4a. Thiếu trường bắt buộc: thông báo tại trường, giữ dữ liệu không nhạy cảm và yêu cầu bổ sung ở bước 3.', '4b. Email sai định dạng, mật khẩu không đáp ứng chính sách hoặc xác nhận không khớp: nêu lỗi tương ứng, không gửi tạo tài khoản.', '5a. Email không đủ điều kiện tạo tài khoản hoặc dịch vụ từ chối: thông báo phù hợp; cho chuyển đăng nhập/khôi phục, không tạo thêm hồ sơ hay cấp quyền quản trị.', '5b. Mất kết nối hoặc lỗi dịch vụ: không xác nhận thành công; người dùng kiểm tra email hoặc thử đăng nhập trước khi đăng ký lại.'])
login=spec('Người học hoặc Quản trị viên có tài khoản; chưa có phiên đăng nhập hợp lệ.','Phiên đăng nhập hợp lệ được thiết lập, người dùng tới khu vực đúng vai trò.',[
'Người dùng chọn Đăng nhập.', 'Hệ thống hiển thị biểu mẫu email và mật khẩu.', 'Người dùng nhập thông tin và gửi yêu cầu.', 'Hệ thống kiểm tra dữ liệu và yêu cầu dịch vụ xác thực kiểm tra tài khoản.', 'Hệ thống đọc vai trò và trạng thái tài khoản hiện tại sau khi xác thực thành công.', 'Hệ thống thiết lập phiên, chuyển Người học tới thiết lập hồ sơ hoặc khu học; Quản trị viên tới khu quản trị.'],[
'4a. Thiếu thông tin hoặc email sai định dạng: báo tại biểu mẫu và trở về bước 3.', '4b. Sai thông tin hoặc email chưa được xác minh theo yêu cầu: không cho vào khu vực có bảo vệ; người dùng nhập lại hoặc thực hiện xác minh.', '4c. Dịch vụ không phản hồi: báo chưa đăng nhập được và cho thử lại; không coi yêu cầu đang lỗi là phiên hợp lệ.', '5a. Tài khoản bị khóa: từ chối truy cập dù xác thực mật khẩu thành công; thông báo trạng thái và kết thúc luồng.'],[
'2a. Chọn Quên mật khẩu: nhập email, nhận liên kết khôi phục; mở liên kết hợp lệ, nhập mật khẩu mới rồi quay lại đăng nhập. Liên kết hết hạn phải yêu cầu lại; cập nhật mật khẩu không tự mở khóa tài khoản.'])
def admin(kind,fields,validation):
 return spec('Quản trị viên đã đăng nhập; tài khoản ACTIVE có vai trò ADMIN.','Dữ liệu '+kind+' và nhật ký thay đổi được lưu nhất quán; phiên đã giao giữ bản chụp nội dung.',[
'Quản trị viên mở chức năng quản lý '+kind+'.', 'Hệ thống kiểm tra quyền và hiển thị danh sách với tìm kiếm, lọc và phân trang.', 'Quản trị viên chọn tạo mới hoặc mở bản ghi cần chỉnh sửa.', 'Hệ thống hiển thị biểu mẫu; Quản trị viên nhập hoặc sửa '+fields+'.', 'Quản trị viên chọn lưu nháp hoặc xuất bản; hệ thống kiểm tra '+validation+'.', 'Hệ thống kiểm tra phiên bản, lưu dữ liệu cùng trạng thái và audit trong một giao dịch.', 'Hệ thống hiển thị bản đã lưu; bản xuất bản hợp lệ được cấp cho các hoạt động mới.'],[
'2a. Không đủ quyền hoặc tài khoản bị khóa: từ chối truy cập chức năng quản trị.', '5a. Dữ liệu thiếu, sai miền hoặc trùng khóa nội dung: báo lỗi theo trường, giữ dữ liệu nhập để sửa ở bước 4.', '5b. Chưa đủ điều kiện xuất bản: không xuất bản; cho bổ sung dữ liệu hoặc lưu nháp hợp lệ.', '6a. Phiên bản đã được thay đổi bởi yêu cầu khác: từ chối ghi đè, yêu cầu tải bản hiện tại để đối chiếu.', '6b. Ghi dữ liệu hoặc audit thất bại: rollback giao dịch; báo lỗi và cho gửi lại cùng khóa yêu cầu.', '3c. Yêu cầu xóa bản đã sử dụng hoặc có tham chiếu: từ chối xóa, hướng dẫn ẩn để giữ lịch sử.'],[
'3a. Chọn Ẩn: xác nhận thao tác; hệ thống kiểm tra quyền/phiên bản, chuyển ARCHIVED và ghi audit. Ngừng cấp nội dung mới, giữ các phiên đã tạo.', '3b. Chọn Xóa: xác nhận; hệ thống chỉ xóa bản DRAFT chưa tham chiếu, ghi audit cùng giao dịch. Hủy xác nhận thì không thay đổi dữ liệu.'])
topic=admin('chủ đề luyện nói','tên, mã đường dẫn, mô tả, mức nội dung và các câu hỏi thuộc chủ đề','trường chủ đề, nội dung câu hỏi, thời gian và quan hệ chủ đề--câu hỏi')
exam=admin('đề thi IELTS','mã đề, tên, nguồn, danh sách câu theo từng Part, thứ tự và thời gian','mã đề duy nhất, câu nguồn, cấu trúc các phần, thời gian và quyền sử dụng nguồn')
exam[4].insert(4,'Quản trị viên xem trước bộ đề theo đúng thứ tự người dùng sẽ thực hiện và điều chỉnh câu hỏi nếu cần.')
# Inserting the preview changes subsequent step references.
exam=list(exam);exam[6]=[x.replace('5a.','6a.').replace('5b.','6b.').replace('6a. Phiên','7a. Phiên').replace('6b. Ghi','7b. Ghi') for x in exam[6]];exam=tuple(exam)
vocab=admin('kho từ vựng','từ/cụm từ, nghĩa, ví dụ, IPA, chủ đề, mức và nguồn','từ/ nghĩa/ví dụ không rỗng, mức hợp lệ và khóa phân biệt nghĩa')
grammar=admin('nội dung ngữ pháp','tiêu đề, giải thích, mẫu câu, ví dụ, chủ đề và cấp độ','giải thích, ví dụ, cấp độ và liên kết học liệu')
learn_grammar=spec('Người học đã đăng nhập bằng tài khoản ACTIVE; có học liệu ngữ pháp đã xuất bản.','Người học xem được nội dung và ghi nhận đã học khi chủ động xác nhận; không tự coi là thành thạo.',[
'Người học mở danh sách ngữ pháp hoặc mở bài từ bước lộ trình.', 'Hệ thống đọc học liệu đã xuất bản theo lựa chọn và kiểm tra quyền truy cập.', 'Người học chọn bài; hệ thống hiển thị giải thích, mẫu câu và các ví dụ kèm nghĩa.', 'Người học đọc nội dung, đối chiếu ví dụ và chọn Đã học khi hoàn tất.', 'Hệ thống lưu xác nhận đúng người và phiên bản bài; nếu mở từ lộ trình thì cập nhật hoạt động tương ứng.', 'Giao diện hiển thị trạng thái và cho quay lại danh sách hoặc tiếp tục bước học.'],[
'2a. Không có học liệu phù hợp: thông báo chưa có nội dung, cho thay lựa chọn.', '2b. Tài khoản hết quyền: từ chối đọc dữ liệu có bảo vệ và yêu cầu đăng nhập phù hợp.', '3a. Bài không còn khả dụng: thông báo và trở về danh sách; hoạt động đã được giao sử dụng snapshot hợp lệ theo phiên bản.', '5a. Lưu xác nhận thất bại: không hiển thị đã hoàn thành; giữ nội dung để đọc và cho thử lưu lại.'],[
'4a. Rời bài trước khi xác nhận: không ghi đã học. Mở lại bài đã học vẫn được xem nội dung; không tạo completion trùng.'])
titles=['Đăng ký tài khoản','Đăng nhập','Quản lý người dùng','Quản lý chủ đề luyện nói','Quản lý đề thi IELTS','Quản lý kho từ vựng','Quản lý nội dung ngữ pháp','Làm bài đánh giá năng lực','Thi IELTS Speaking','Học từ vựng','Luyện phát âm','Học ngữ pháp','Xem lộ trình học đề xuất','Luyện nói theo chủ đề','Hội thoại tình huống với AI','Xem lịch sử học','Quản lý hồ sơ và mục tiêu học tập']
actors=['Khách','Người học, Quản trị viên']+['Quản trị viên']*5+['Khách, Người học']*2+['Người học']*8
items=[reg,login,old[11],topic,exam,vocab,grammar,old[2],old[4],old[5],old[6],learn_grammar,old[10],old[3],old[7],old[9],old[1]]
descs=['Tạo tài khoản để sử dụng các chức năng dành cho Người học.','Xác thực và truy cập khu vực theo vai trò.','Tìm kiếm, xem thông tin quản trị và khóa/mở khóa người dùng.','Biên soạn chủ đề và câu hỏi luyện nói.','Biên soạn, kiểm tra và xuất bản bộ đề IELTS.','Quản lý từ, nghĩa, ví dụ và dữ liệu phát âm.','Biên soạn bài ngữ pháp và mẫu câu.','Thực hiện Quick Check để nhận mức CEFR ước lượng.','Thực hiện bộ IELTS và nhận phản hồi theo tiêu chí.','Học từ theo thẻ và lưu kết quả tự đánh giá.','Ghi âm từ và nhận phân tích phát âm.','Học giải thích, mẫu câu và ví dụ ngữ pháp.','Nhận và thực hiện lộ trình phù hợp mục tiêu, mức nội dung và thời gian.','Thực hành trả lời câu hỏi trong một chủ đề.','Trao đổi với AI theo vai trò và mục tiêu tình huống.','Xem các phiên đã học và mở lại bài làm, kết quả.','Thiết lập và cập nhật hồ sơ cùng mục tiêu học.']
# History is a dedicated goal in the fixed diagram, not a dashboard bundle.
items[15]=spec('Người học đã đăng nhập; tài khoản ACTIVE.','Danh sách phiên thuộc tài khoản và bài làm được chọn được hiển thị đúng quyền.',[
'Người học chọn Xem lịch sử học.', 'Hệ thống xác minh tài khoản, truy vấn các phiên thuộc người học theo thứ tự thời gian và phạm vi trang.', 'Hệ thống hiển thị loại bài, thời điểm, trạng thái và thao tác tiếp tục hoặc xem lại phù hợp.', 'Người học chọn một phiên hoặc yêu cầu trang tiếp theo.', 'Với phiên được chọn, hệ thống kiểm tra lại quyền và tải bài làm, trạng thái, phản hồi đã lưu.', 'Hệ thống hiển thị kết quả; khi người học yêu cầu nghe bản ghi, kiểm tra quan hệ bản ghi--phiên trước khi cấp âm thanh.'],[
'2a. Chưa có lịch sử: hiển thị trạng thái trống và liên kết bắt đầu học.', '2b. Truy vấn thất bại: báo lỗi tải, cho thử lại; không hiển thị như chưa từng học.', '4a. Con trỏ phân trang không hợp lệ: cho quay lại trang đầu.', '5a. Phiên bị xóa hoặc không còn quyền: từ chối mở và tải lại danh sách.', '5b. Phiên chưa có kết quả hoặc tác vụ lỗi: hiển thị tiến độ/lỗi; cho tiếp tục hoặc retry đủ điều kiện trên bài nguồn.', '6a. Âm thanh lỗi: thông báo riêng, vẫn giữ bản chép lời và phản hồi hợp lệ.'])
# Rewrite internal UC cross-references because results are part of each task/history.
def clean(t):
 return t.replace('theo UC-09','trong trang kết quả của phiên').replace('qua UC-09','trong trang kết quả của phiên').replace('UC-09 kiểm tra lại','Hệ thống kiểm tra lại').replace('theo UC-11','trong trang kết quả của phiên')
header=r'''\chapter{PHÂN TÍCH YÊU CẦU VÀ THIẾT KẾ HỆ THỐNG}
\label{chap:system-design}
\tieudetrang{CHƯƠNG 4: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG}

\section{Tổng quan về nghiệp vụ}

Speakora hỗ trợ học nói tiếng Anh thông qua đánh giá năng lực, học kiến thức nền, luyện nói và hội thoại với AI. Người sử dụng chọn nội dung, thực hiện bài học hoặc nộp bản ghi và nhận phản hồi. Hệ thống lưu kết quả cho đúng chủ phiên; với tài khoản Người học, hồ sơ và lịch sử phục vụ theo dõi quá trình học và đề xuất lộ trình. Quản trị viên quản lý người dùng và học liệu để duy trì nội dung khả dụng.

\subsection{Khách}

Khách là người truy cập chưa đăng nhập. Khách được đăng ký tài khoản, làm bài đánh giá năng lực và thi IELTS Speaking. Hai chức năng làm bài dùng cùng bộ nội dung, quy trình và tiêu chí với Người học; khách xem kết quả thuộc phiên truy cập của mình. Dữ liệu khách được quản lý theo phiên có thời hạn, không tạo hồ sơ, lộ trình hoặc lịch sử tài khoản.

\subsection{Người học}

Người học là người sử dụng có tài khoản để đăng nhập, làm bài đánh giá năng lực, thi IELTS Speaking, học từ vựng, luyện phát âm và học ngữ pháp. Người học xem lộ trình đề xuất, luyện nói theo chủ đề, hội thoại tình huống với AI, xem lịch sử học và quản lý hồ sơ, mục tiêu. Người học chỉ truy cập dữ liệu cá nhân được cấp quyền; không quản trị tài khoản hay kho nội dung.

\subsection{Quản trị viên}

Quản trị viên đăng nhập bằng tài khoản được cấp quyền quản trị để quản lý người dùng, chủ đề luyện nói, đề thi IELTS, kho từ vựng và nội dung ngữ pháp. Quyền quản lý người dùng gồm tìm kiếm, xem thông tin cần thiết và khóa/mở khóa tài khoản Người học. Quyền quản lý học liệu gồm tạo, sửa, kiểm tra, xuất bản, ẩn và xóa bản nháp đủ điều kiện; các thay đổi được lưu nhật ký. Quyền quản trị không mặc định cho phép đọc bản ghi âm và phản hồi riêng tư của người học.

\section{Phân tích yêu cầu chức năng}
\subsection{Sơ đồ use case tổng quan}

\hinhbaocao{UC/UC-tong-quan.jpg}{Sơ đồ use case tổng quan của Speakora}{fig:use-case-tong-quan}{0.78\textheight}

\subsection{Đặc tả use case}

'''
def row(k,v):return k+' & '+clean(v)+r' \\ \hline'+'\n'
out=header
for n,(title,actor,desc,d) in enumerate(zip(titles,actors,descs,items),1):
 name='UC-%02d: %s'%(n,title);_,pre,post,_,steps,alts,errs=d
 out+='\\subsubsection{'+name+'}\n\n\\begingroup\n\\small\n\\setstretch{1.1}\n\\captionsetup{position=top}\n\\begin{longtable}{|>{\\raggedright\\arraybackslash}p{\\dimexpr0.23\\linewidth-2\\tabcolsep-1.5\\arrayrulewidth\\relax}|>{\\raggedright\\arraybackslash}p{\\dimexpr0.77\\linewidth-2\\tabcolsep-1.5\\arrayrulewidth\\relax}|}\n\\caption{Đặc tả trường hợp '+title.lower()+'}\\label{tab:uc-%02d}\\\\\n\\hline\n'%n
 for k,v in [('Tên trường hợp',name),('Mô tả',desc),('Tác nhân',actor),('Điều kiện tiên quyết',pre),('Kết quả sau',post)]:out+=row(k,v)
 for i,v in enumerate(steps,1):out+=row('Luồng sự kiện chính' if i==1 else '',str(i)+'. '+v)
 # Branch numbering references main step, as in the approved example.
 branches=[]
 for text in alts+errs:
  if re.match(r'^\d+[a-z]\. ',text):branches.append(text);continue
  m=re.search(r'[Bb]ước (\d+)',text);step=int(m[1]) if m else 1
  prefix=re.sub(r'^[AE]\d+ -- (?:Tại |Sau |Trước |Với )?[Bb]ước [^:]+:\s*','',text)
  prefix=re.sub(r'^[AE]\d+ --\s*','',prefix)
  branches.append((step,prefix))
 counts={}
 for j,v in enumerate(branches):
  if isinstance(v,tuple):
   step,text=v;counts[step]=counts.get(step,0)+1;v=str(step)+chr(96+counts[step])+'. '+text
  out+=row('Ngoại lệ / luồng thay thế' if j==0 else '',v)
 out+='\\end{longtable}\n\\endgroup\n\n'
start=s.index(r'\chapter{PHÂN TÍCH YÊU CẦU');end=s.index(r'\section{Phân tích yêu cầu phi chức năng}',start)
s=s[:start]+out+s[end:]
# Keep database/NFR/class design; align sequence headings with the frozen diagram.
start=s.index(r'\section{Thiết kế sơ đồ tuần tự cho từng chức năng}');end=s.index(r'\chapter{CÀI ĐẶT',start)
seq='\\section{Thiết kế sơ đồ tuần tự cho từng chức năng}\n\n'
for n,(title,d) in enumerate(zip(titles,items),1):
 seq+='\\subsection{UC-%02d: %s}\n\n\\hinhchobosung{Biểu đồ tuần tự -- UC-%02d: %s}{fig:sequence-main-%02d}{Vẽ luồng chính theo bảng đặc tả UC-%02d; giữ đúng tác nhân, bước gọi và phản hồi. Các luồng khách và tài khoản của cùng chức năng dùng chung sơ đồ, khác ở kiểm tra chủ phiên.}\n\n'%(n,title,n,title,n,n)
s=s[:start]+seq+s[end:]
p.write_text(s,encoding='utf-8')
dest=Path('docs/UC/UC-tong-quan.jpg');dest.parent.mkdir(parents=True,exist_ok=True)
shutil.copyfile(Path('C:/Users/hienn/OneDrive/Documents/VPProjects/UC Tổng quan.jpg'),dest)
print('Updated 17 use cases and copied the unchanged approved diagram.')
