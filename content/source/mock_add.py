import json,sys
sys.path.insert(0,'/tmp/c2')
import mock_a1,mock_a2
for lv,m,ex,path in [('A1',mock_a1,'ТЭУ','/tmp/c2/A1.json'),('A2',mock_a2,'ТБУ','/tmp/c2/A2.json')]:
    L=[x for x in json.load(open(path,encoding='utf8')) if x['order']!=101]
    L.append(dict(level=lv,order=101,headword=ex,title=f'ข้อสอบจำลอง {ex} (ระดับ {lv}) ครบ 5 ทักษะ',
        objectives=f'ฝึกทำข้อสอบเสมือนจริงตามโครงสร้าง {ex} และดูคะแนนแยกทักษะเทียบเกณฑ์ผ่าน 66%',
        content=m.CONTENT,vocab=[],exercises=m.EXERCISES,published=False))
    json.dump(L,open(path,'w',encoding='utf8'),ensure_ascii=False,indent=1)
    print(lv,'mock',len(m.EXERCISES))
