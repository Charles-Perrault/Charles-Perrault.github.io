"""Optional verifier: compare authored tessellation's cut/color cells against a supplied official pCubes archive."""
import pathlib, subprocess, sys
from zipfile import ZipFile
import re,itertools,json,math
from collections import defaultdict
z=ZipFile(sys.argv[1]);p=next(n for n in z.namelist() if n.endswith('_Macro_For_Cubic_Sphere.xml'));s=z.read(p).decode()
cs={f'C{i}':float(a) for i,a in re.findall(r'C(\d+)\s*:=\s*K\s*\*\s*([0-9.]+)',s)}
vs=[[(-cs[k[1:]] if k.startswith('-C') else cs[k] if k.startswith('C') else 0) for k in map(str.strip,a.split(';'))] for a in re.findall(r'<Add Vector\s*=\s*"([^"]+)"',s)]
axes=[(.333526099730881,tuple(q/math.sqrt(3) for q in a),True) for a in [(-1,-1,-1),(1,1,-1),(1,-1,1),(-1,1,1)]]+[(.81,tuple(int(i==j) for i in range(3)),False) for j in range(3)]
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def clip(p,d,n,sign):
 ret=[]
 for i,a in enumerate(p):
  b=p[(i+1)%len(p)];x=sign*(dot(a,n)-d);y=sign*(dot(b,n)-d)
  if x>=-1.e-9:ret.append(a)
  if x>1.e-9 and y< -1.e-9 or y>1.e-9 and x< -1.e-9:ret.append([u+(v-u)*x/(x-y) for u,v in zip(a,b)])
 return ret
cells=defaultdict(set)
for color,ids in re.findall(r'<Face Color = "Colors\[(\d+)\]" VertexIndexes = "([^"]+)',s):
 q=[('',[vs[int(i)] for i in ids.split(';')])]

 for d,n,one_end in axes:
  q=[(s+str(k),h) for s,p in q for k,h in enumerate([clip(p,d,n,-1),clip(p,d,n,1)] if one_end else
     [clip(p,-d,n,-1),clip(clip(p,-d,n,1),d,n,-1),clip(p,d,n,1)])
     if len(h)>=3 and any(math.dist(v,h[0])>1e-8 for v in h[1:]) and
        any(abs(u[0]*v[1]-u[1]*v[0])+abs(u[0]*v[2]-u[2]*v[0])+abs(u[1]*v[2]-u[2]*v[1])>1e-10
            for a,b in itertools.combinations(h[1:],2)
            for u,v in [(tuple(t-c for t,c in zip(a,h[0])),tuple(t-c for t,c in zip(b,h[0])))])]

 for s,p in q:cells[s].add(int(color))

ours=json.loads(subprocess.check_output(['node','--input-type=module','-e',
  """import {pieces} from './geometry.mjs';
     console.log(JSON.stringify(Object.fromEntries(pieces.map(p=>[p.cell,
       Array.from(new Set(p.faces.map(f=>f.color))).sort()]))));"""],cwd=pathlib.Path(__file__).parent))
target={k:sorted(v) for k,v in cells.items()}
if ours!=target:
 print('Designed',len(ours),'Archive',len(target))
 print('Mismatches',[(k,ours.get(k),target.get(k)) for k in sorted(set(ours)|set(target)) if ours.get(k)!=target.get(k)])
 raise AssertionError('Cut masks/color regions differ from archive')

print(f'All {len(cells)} Yeet Ball Plus cut cells match the archive face color sets.')
