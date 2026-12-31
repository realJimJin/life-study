"""Synthetic RGBD occupancy candidate only. Neither safety proof nor real navigation."""
import math
from collections import Counter,deque
CELL=.25; N=16; Y=6; X0=Z0=-2.; FLOOR=0.; CONF=180
MAX_RAY_STEPS=2048; MAX_TOTAL_RAY_STEPS=20_000_000
def ray(f,u,v):
    fx,fy,cx,cy=f['K']; a,b,c=(u-cx)/fx,-(v-cy)/fy,-1.
    x,y,z,w=f['q']; t=(2*(y*c-z*b),2*(z*a-x*c),2*(x*b-y*a))
    return (a+w*t[0]+y*t[2]-z*t[1],b+w*t[1]+z*t[0]-x*t[2],c+w*t[2]+x*t[1]-y*t[0])
def voxel(p):
    i,j,k=math.floor((p[0]-X0)/CELL),math.floor((p[1]-FLOOR)/CELL),math.floor((p[2]-Z0)/CELL)
    return (i,j,k) if 0<=i<N and 0<=j<Y and 0<=k<N else None
def column(p):
    i,k=math.floor((p[0]-X0)/CELL),math.floor((p[2]-Z0)/CELL)
    return (i,k) if 0<=i<N and 0<=k<N else None
def candidate(frames):
    if not 1<=len(frames)<=8 or len({f['id'] for f in frames})!=len(frames):raise ValueError('distinct bounded views required')
    total=0;previous=[]
    for f in frames:
        if len(f['p'])!=3 or len(f['q'])!=4 or len(f['K'])!=4 or not all(math.isfinite(x) for x in (*f['p'],*f['q'],*f['K'])) or abs(sum(x*x for x in f['q'])-1)>1e-5 or min(f['K'][:2])<=0:raise ValueError('invalid pose/intrinsics')
        if any(math.dist(f['p'],p)<.05 for p in previous):raise ValueError('duplicated/insufficient camera baseline')
        previous.append(f['p']);d,c=f['d'],f['c'];W=len(d[0]) if d else 0
        if not(1<=len(d)<=720 and 1<=W<=1280) or len(c)!=len(d) or any(len(r)!=W for r in [*d,*c]):raise ValueError('unaligned RGBD')
        if any(type(x) is not int or not 0<=x<=255 for r in c for x in r):raise ValueError('confidence must be uint8')
        total+=len(d)*W
    if total>200000:raise ValueError('explicit reviewed downsample required; no silent truncation')
    free,floor,occupied=Counter(),Counter(),set();work=0
    for f in frames:
        voxels,floors=set(),set();o=f['p']
        for v,row in enumerate(f['d']):
            for u,d in enumerate(row):
                if not math.isfinite(d) or not .1<=d<=12 or f['c'][v][u]<CONF:continue
                r=ray(f,u,v)
                length=d*math.hypot(*r)
                if not math.isfinite(length) or length>MAX_RAY_STEPS*(CELL/4):raise ValueError('ray work budget exceeded')
                steps=math.ceil(length/(CELL/4))
                if steps>MAX_RAY_STEPS or work+steps>MAX_TOTAL_RAY_STEPS:raise ValueError('ray work budget exceeded')
                work+=steps
                p=tuple(a+b*d for a,b in zip(o,r))
                if not all(math.isfinite(q) for q in p):raise ValueError('invalid ray endpoint')
                col=column(p)
                if col is not None:
                    if abs(p[1]-FLOOR)<=.06:floors.add(col)
                    elif FLOOR+.06<p[1]<=FLOOR+Y*CELL:occupied.add(col)
                for i in range(steps):
                    if (1-i/steps)*length<.08:continue
                    q=voxel(tuple(a+b*d*i/steps for a,b in zip(o,r)))
                    if q is not None:voxels.add(q)
        free.update(voxels);floor.update(floors)
    known={(x,z) for x in range(N) for z in range(N) if floor[x,z]>=2 and (x,z) not in occupied and all(free[x,y,z]>=2 for y in range(Y))}
    walkable={(x,z) for x,z in known if all((x+a,z+b) in known for a in (-1,0,1) for b in (-1,0,1))}
    return {'supported':known,'candidate':walkable,'occupied':occupied,'floorSupport':floor,'voxelSupport':free}
def route(grid,start,goal):
    w=grid['candidate']
    if start not in w or goal not in w:return None
    q=deque([start]);prev={start:None}
    while q:
        x,z=q.popleft()
        if (x,z)==goal:
            out=[];p=goal
            while p is not None:out.append(p);p=prev[p]
            return out[::-1]
        for p in [(x-1,z),(x+1,z),(x,z-1),(x,z+1)]:
            if p in w and p not in prev:prev[p]=(x,z);q.append(p)
    return None
