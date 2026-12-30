import numpy as np
from PIL import Image
L=lambda n:np.asarray(Image.open('out/'+n+'.png').convert('RGB')).astype(float)
N=['basic off','round off','phys-round off','splatter off','basic m6','round m6','phys-round m6','flat m6']
for a,b,t in [('sym-old','sym-old1b','same seed old/old'),('sym-old','sym-old2','other seed old/old'),('sym-old','sym-new','same seed old/new'),('sym-old','sym-new2','other seed old/new')]:
    A,B=L(a),L(b);print(t)
    for i,n in enumerate(N):
        x,y=(i%2)*640,(i//2)*440;p,q=A[y:y+440,x:x+640],B[y:y+440,x:x+640];m=(p.min(2)<250)|(q.min(2)<250);d=np.abs(p-q).max(2)[m]
        print(f'  {n:15s} mean {d.mean():5.2f} p95 {np.percentile(d,95):5.1f} max {d.max():4.0f} bias {(q-p).mean(2)[m].mean():+5.2f} area {(p.min(2)<250).sum()} {(q.min(2)<250).sum()}')
