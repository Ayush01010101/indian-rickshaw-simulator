from PIL import Image
import sys
size,count=map(int,sys.argv[1:3])
for i in range(count):
 path='.tools/%s.image'%i
 im=Image.open(path).convert('RGBA')
 im.thumbnail((size,size),Image.Resampling.LANCZOS)
 if sys.argv[3]=='cars4':
  import numpy as np
  arr=np.array(im)
  r,g,b,a=arr.astype(float).transpose(2,0,1)
  mask=(g>b*1.4)&(g>r*1.03)
  arr[mask,0]=g[mask];arr[mask,1]=g[mask]*.18;arr[mask,2]=g[mask]*.13
  im=Image.fromarray(arr)
 if im.getchannel('A').getextrema()[0]==255 and im.width>128:im.convert('RGB').save(path,'JPEG',quality=90)
 else:im.save(path,'PNG')
