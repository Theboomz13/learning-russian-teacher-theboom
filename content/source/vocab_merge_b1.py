import json,sys
sys.path.insert(0,'/tmp/c2')
from vocab_extra_b1 import X
norm=lambda w:w.lower().replace('ё','е').strip()
prev=[json.load(open(p,encoding='utf8')) for p in ['/tmp/c2/A1.json','/tmp/c2/A2.json']]
seen={norm(v['ru']) for L in prev for l in L for v in l['vocab']}
P='/tmp/c2/B1.json';L=json.load(open(P,encoding='utf8'))
seen|={norm(v['ru']) for l in L for v in l['vocab']}
added=0
for l in L:
    ex=X.get(l['order'])
    if not ex: continue
    have={norm(v['ru']) for v in l['vocab']}
    for r in ex.strip().split('\n'):
        ru,th=[x.strip() for x in r.split('|')]
        k=norm(ru)
        if k in seen: continue
        seen.add(k);l['vocab'].append(dict(ru=ru,th=th));added+=1
json.dump(L,open(P,'w',encoding='utf8'),ensure_ascii=False,indent=1)
print('B1 added',added,'cumulative unique',len(seen))
