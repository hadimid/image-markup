# Draws src/icon.ico. Run from the repo root: python build/icon.py (needs Pillow)
from PIL import Image,ImageDraw
import math
S=1024;im=Image.new('RGBA',(S,S));d=ImageDraw.Draw(im)
d.rounded_rectangle((32,32,992,992),200,fill='#1240e0')
d.ellipse((400,160,848,608),outline='white',width=68)
d.line((200,824,430,594),fill='#ffd400',width=76);d.polygon([(545,479),(490,690),(334,534)],fill='#ffd400')
im.resize((256,256),Image.LANCZOS).save('src/icon.ico',sizes=[(n,n) for n in(16,20,24,32,48,64,128,256)])
