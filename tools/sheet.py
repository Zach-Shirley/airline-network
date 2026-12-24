from PIL import Image; import os
os.chdir(os.path.join(os.path.dirname(__file__),'..','shots')); L=[('scenarios.png',683,(0,0)),('over.png',683,(0,390)),('p-2choose.png',300,(700,0)),('p-3start.png',300,(1010,0)),('wide-hub.png',844,(0,780)),('wide-map.png',844,(850,680))]
W=Image.new('RGB',(1700,1180))
for f,w,p in L:
    if os.path.exists(f): i=Image.open(f).convert('RGB'); W.paste(i.resize((w,int(i.height*w/i.width))),p)
W.save('sheet.png')
