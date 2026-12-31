import math,unittest
from unittest.mock import patch
from navmesh_candidate import candidate,route,ray
def hit_box(o,r):
    t0,t1=0.,math.inf
    for p,d,a,b in zip(o,r,(-.25,0,-.5),(.25,1,.5)):
        if abs(d)<1e-9:
            if p<a or p>b:return math.inf
        else:
            q,w=(a-p)/d,(b-p)/d;t0=max(t0,min(q,w));t1=min(t1,max(q,w))
            if t0>t1:return math.inf
    return t0 if t1>=t0 and t0>0 else math.inf
def fixture(px,box=False,hole=False):
    n=96;f={'id':str(px),'p':(px,3.,0.),'q':(-math.sqrt(.5),0.,0.,math.sqrt(.5)),'K':(40.,40.,(n-1)/2,(n-1)/2),'d':[],'c':[]}
    for v in range(n):
        row=[];cr=[]
        for u in range(n):
            r=ray(f,u,v);t=-f['p'][1]/r[1]
            if box:t=min(t,hit_box(f['p'],r))
            p=tuple(a+b*t for a,b in zip(f['p'],r));row.append(t);cr.append(0 if hole and abs(p[0])<.3 else 255)
        f['d'].append(row);f['c'].append(cr)
    return f
class CandidateTest(unittest.TestCase):
    def test_open_detour_unknown_one_view(self):
        start,goal=(3,8),(12,8)
        opened=candidate([fixture(-.15),fixture(.15)]);self.assertEqual(len(route(opened,start,goal)),10)
        obstructed=candidate([fixture(-.15,box=True),fixture(.15,box=True)]);p=route(obstructed,start,goal);self.assertIsNotNone(p);self.assertGreater(len(p),10);self.assertTrue(all(x not in obstructed['occupied'] for x in p))
        unknown=candidate([fixture(-.15,hole=True),fixture(.15,hole=True)]);self.assertIsNone(route(unknown,start,goal));self.assertFalse(unknown['candidate'] & {(7,z) for z in range(16)})
        self.assertFalse(candidate([fixture(0)])['candidate'])
    def test_schema_and_duplicate_pose(self):
        a=fixture(-.15);b={**a,'id':'duplicate'}
        with self.assertRaises(ValueError):candidate([a,b])
        with self.assertRaises(ValueError):candidate([a,{**fixture(.15),'q':(0,0,0,0)}])
        with self.assertRaises(ValueError):candidate([{**a,'c':[]}])
    def test_clearance_not_just_occupancy(self):
        g=candidate([fixture(-.15,box=True),fixture(.15,box=True)])
        self.assertTrue(g['occupied']);self.assertTrue(g['supported']-g['candidate'])
        for x,z in g['candidate']:self.assertTrue(all((x+i,z+j) in g['supported'] for i in (-1,0,1) for j in (-1,0,1)))
    def test_per_ray_work_cap(self):
        f=fixture(0);f['K']=(1e-300,1e-300,*f['K'][2:])
        with self.assertRaisesRegex(ValueError,'ray work budget'):candidate([f])
    def test_total_work_cap(self):
        with patch('navmesh_candidate.MAX_TOTAL_RAY_STEPS',1):
            with self.assertRaisesRegex(ValueError,'ray work budget'):candidate([fixture(0)])
if __name__=='__main__':unittest.main()
