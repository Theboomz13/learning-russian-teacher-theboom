import sys;sys.path.insert(0,'/tmp/c2')
import common,c2_p1,c2_p2,c2_p3
common.LESSONS[:]=[l for l in common.LESSONS if l['level']=='C2']
common.save('/tmp/c2/C2.json');print(len(common.LESSONS))
