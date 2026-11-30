from pathlib import Path
import re,collections
p=Path('docs/bao-cao-tot-nghiep.tex');s=p.read_text(encoding='utf-8')
old=Path('tmp/report-before-chapter4-assembly.tex').read_text(encoding='utf-8')
a=r'\chapter{PHÂN TÍCH YÊU CẦU VÀ THIẾT KẾ HỆ THỐNG}';b=r'\chapter{CÀI ĐẶT VÀ KIỂM THỬ HỆ THỐNG}'
assert s.split(a)[0]==old.split(a)[0]
assert s.split(b)[1]==old.split(b)[1]
ch=s.split(a)[1].split(b)[0]
specs=re.findall(r'\\label\{tab:uc-(\d+)\}',ch)
seq=ch.split(r'\section{Thiết kế sơ đồ tuần tự cho từng chức năng}')[1]
seqs=re.findall(r'\\subsection\{UC-(\d+):',seq)
assert specs==seqs==[f'{n:02}' for n in range(1,26)],(specs,seqs)
assert r'\begin{enumerate}' not in seq
dbs=re.findall(r'\\label\{tab:db-([^}]+)\}',ch)
assert len(dbs)==len(set(dbs))==38,len(dbs)
for block in ch.split(r'\subsubsection{Bảng ')[1:]:
 block=block.split(r'\end{longtable}')[0]
 cols=re.findall(r'\\path\{([^}]+)\} &',block)
 assert len(cols)==len(set(cols)),(block[:50],cols)
assert len(re.findall(r'\}\{fig:use-case-tong-quan\}',ch))==1
assert len(re.findall(r'\}\{fig:erd-tong-quan\}',ch))==1
assert not re.search(r'UC/UC\d',ch)
clean=re.sub(r'(?<!\\)%[^\n]*','',s)
stack=[]
for m in re.finditer(r'\\(begin|end)\{([^}]+)\}',clean):
 kind,env=m.groups()
 if kind=='begin':stack.append(env)
 else: assert stack and stack.pop()==env,(env,m.start())
assert not stack,stack
labels=re.findall(r'\\label\{([^}]+)\}',clean)
labels+=re.findall(r'\\hinh(?:baocao|chobosung)\{[^\n]*?\}\{[^\n]*?\}\{(fig:[^}]+)\}',clean)
# Placeholder macro has label as second argument.
labels+=re.findall(r'\\hinhchobosung\{[^\n]*?\}\{(fig:[^}]+)\}',clean)
refs=re.findall(r'\\(?:ref|pageref)\{([^}]+)\}',clean)
assert not set(refs)-set(labels),set(refs)-set(labels)
print('PASS: other chapters unchanged; 25 UC tables and 25 sequence subsections; 38 unique dictionaries; one UC overview and one ERD; environments and references valid.')
