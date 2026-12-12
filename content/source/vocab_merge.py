import json,sys
sys.path.insert(0,'/tmp/c2')
from vocab_extra import X
norm=lambda w:w.lower().replace('ё','е').strip()
P=['/tmp/c2/A1.json','/tmp/c2/A2.json']
D=[json.load(open(p,encoding='utf8')) for p in P]
seen={norm(v['ru']) for L in D for l in L for v in l['vocab']}
added=0
for p,L in zip(P,D):
    for l in L:
        ex=X.get(l['order'])
        if not ex: continue
        ths={v['th'] for v in l['vocab']}
        for r in ex.strip().split('\n'):
            ru,th=[x.strip() for x in r.split('|')]
            k=norm(ru)
            if k in seen or th in ths: continue
            seen.add(k);ths.add(th);l['vocab'].append(dict(ru=ru,th=th));added+=1
    json.dump(L,open(p,'w',encoding='utf8'),ensure_ascii=False,indent=1)
    print(p,[(l['order'],len(l['vocab'])) for l in L if l['vocab']])
print('added',added)
