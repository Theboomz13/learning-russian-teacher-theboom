import sys;sys.path.insert(0,'/tmp/c2')
import common,c1_p1,c1_p2,c1_p3,c1_p4
common.LESSONS[:]=[l for l in common.LESSONS if l['level']=='C1']
common.save('/tmp/c2/C1.json');print(len(common.LESSONS))
