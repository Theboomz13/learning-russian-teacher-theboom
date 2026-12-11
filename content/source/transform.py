import json,re,sys,importlib
sys.path.insert(0,'/tmp/c2')
CYR=re.compile('[а-яёА-ЯЁ]');THAI=re.compile('[ก-๙]')
def sections(content):
    out=[];cur=None
    for ln in content.split('\n'):
        if ln.startswith('## '):cur=[ln];out.append(cur)
        elif cur is None:cur=[ln];out.append(cur)
        else:cur.append(ln)
    return out
def dlg_block(D):
    b=[]
    for i,(t,lines) in enumerate(D,1):
        b.append(f'## บทสนทนาที่ {i}: {t}')
        b.append('tts:'+' '.join(r for r,_ in lines))
        for r,th in lines:b+=['— '+r,'~ '+th]
    return b
def transform(path,mod):
    M=importlib.import_module(mod);L=json.load(open(path,encoding='utf8'))
    for l in L:
        o=l['order']
        if o not in M.D:continue
        secs=sections(l['content']);new=[];notes=[];placed=False
        for s in secs:
            h=s[0]
            if h.startswith('## ') and 'บทสนทนา' in h:
                keep=False
                for ln in s[1:]:
                    if 'คำอธิบาย' in ln:keep=True
                    if keep and not ln.startswith('tts:') and ln.strip():notes.append(ln)
                if not placed:new.append('@@DLG@@');placed=True
                continue
            if h.startswith('## ') and 'ข้อความ' in h:
                body=[x for x in s[1:] if not x.startswith('tts:')]
                ru=[x for x in body if CYR.search(x) and not THAI.search(x)]
                s=[h,'tts:'+' '.join(ru).replace('́','')]+body
            new.append(s)
        if not placed:
            new.insert(1 if len(new)>1 else 0,'@@DLG@@')
        blk=dlg_block(M.D[o])+(['คำอธิบายบทสนทนา']+[n for n in notes if n.strip()!='คำอธิบายบทสนทนา'] if notes else [])
        text,refs=M.G[o]
        gb=['## ไวยากรณ์อย่างละเอียด (ตามหลักวิชาการ)']+text.strip().split('\n')+['อ้างอิง: '+' · '.join(M.R[k] for k in refs)]
        # insert grammar before culture or summary
        idx=next((i for i,s in enumerate(new) if s!='@@DLG@@' and s[0].startswith('## ') and ('วัฒนธรรม' in s[0])),None)
        if idx is None: idx=next((i for i,s in enumerate(new) if s!='@@DLG@@' and s[0].startswith('## สรุป')),len(new))
        new.insert(idx,gb)
        lines=[]
        for s in new:
            if s=='@@DLG@@':lines+=blk
            else:lines+=s
        lines=[re.sub(r'^## \d+\.\s*','## ',x) for x in lines]
        l['content']='\n'.join(lines)
    json.dump(L,open(path,'w',encoding='utf8'),ensure_ascii=False,indent=1)
    print(path,[ (l['order'],len(l['content'])) for l in L])
if __name__=='__main__':transform(sys.argv[1],sys.argv[2])
