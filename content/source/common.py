import json, random
LESSONS=[]
def V(s):
    out=[]
    for r in s.strip().split('\n'):
        p=[x.strip() for x in r.split('|')]
        out.append(dict(ru=p[0],th=p[-1]))
    return out
def dictation(vocab, n=4, seed=0):
    """ข้อฟังแล้วพิมพ์ (Аудирование) + ดูความหมายแล้วพิมพ์ (Лексика) สร้างจากคำศัพท์"""
    rnd=random.Random(seed); vs=[v for v in vocab if len(v['ru'])<=22]
    pick=rnd.sample(vs,min(n,len(vs)))
    lis=[f"@tts:{v['ru']}\nฟังแล้วพิมพ์คำที่ได้ยินเป็นอักษรรัสเซีย\n={v['ru']}" for v in pick[:n//2]]
    lex=[f"พิมพ์คำภาษารัสเซียที่แปลว่า \"{v['th']}\"\n={v['ru']}" for v in pick[n//2:]]
    return lex, lis
def add(level,order,head,title,obj,content,vocab,lex,read,listen,write,speak,seed=None):
    vv=V(vocab)
    slex,slis=dictation(vv,4,seed if seed is not None else int(order*10))
    parts=['#Лексика и грамматика\n'+'\n\n'.join([lex.strip()]+slex),
           '#Чтение\n'+read.strip(),
           '#Аудирование\n'+'\n\n'.join([listen.strip()]+slis),
           '#Письмо\n'+write.strip(),
           '#Говорение\n'+speak.strip()]
    LESSONS.append(dict(level=level,order=order,headword=head,title=title,objectives=obj.strip(),
        content=content.strip(),vocab=vv,exercises='\n\n'.join(parts),published=False))
def save(path):
    json.dump(sorted(LESSONS,key=lambda x:x['order']),open(path,'w',encoding='utf8'),ensure_ascii=False,indent=1)
