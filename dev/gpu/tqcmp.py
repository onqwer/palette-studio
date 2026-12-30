import numpy as np, sys
from PIL import Image
L=lambda n:np.asarray(Image.open('out/'+n+'.png').convert('RGB')).astype(int)
N=['basic off','round off','phys-round off','splatter off','basic m6','round m6','phys-round m6','flat m6']
for b in sys.argv[2:]:
    A,B=L(sys.argv[1]),L(b);print(b)
    for i,n in enumerate(N):
        x,y=(i%2)*640,(i//2)*440;d=np.abs(A[y:y+440,x:x+640]-B[y:y+440,x:x+640]).max(2);print(f'  {n:15s} changed {(d>0).sum():6d} max {d.max():3d} mean(changed) {d[d>0].mean() if d.any() else 0:.2f}')
