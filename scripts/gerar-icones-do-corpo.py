"""
22/12: os ícones das partes do corpo da Academia (assets/corpo/*.webp).

Recorta o corpo 3D das imagens de exercício guardadas pelo app, tira o fundo branco, acende o músculo
em laranja e põe sobre o verde da Academia, com luz de cima e sombra. Rodar: python scripts/gerar-icones-do-corpo.py
"""
import os
from PIL import Image,ImageDraw,ImageFilter,ImageChops
D=os.path.join(os.environ["APPDATA"],"elysium","exercicios",""); L=352; SS=704
# parte: (imagem, x, y, lado, máscaras a acender [polígonos na imagem], apagar o que já vinha aceso)
P={
 'peito':('cadeira-adutora',428,82,144,[[(497, 114), (480, 112), (462, 114), (450, 124), (443, 137), (447, 148), (456, 158), (470, 165), (485, 164), (497, 156)], [(504, 114), (521, 112), (539, 114), (551, 124), (558, 137), (554, 148), (545, 158), (531, 165), (516, 164), (504, 156)]],1),
 'costas':('puxada-alta',288,140,186,[],0),
 'trapezio':('encolhimento',612,6,140,[],0),
 'ombros':('elevacao-lateral',382,8,190,[],0),
 'biceps':('rosca-direta-halter',478,62,146,[],0),
 'triceps':('triceps-corda',282,92,140,[],0),
 'abdomen':('encolhimento',203,112,132,[[(246,157),(262,152),(267,155),(272,152),(290,157),(293,180),(290,206),(281,222),(271,238),(265,238),(254,222),(246,206),(243,180)]],1),
 'gluteos':('panturrilha-pe',331,154,114,[[(384,188),(374,200),(368,214),(371,230),(384,233),(388,226),(384,212),(388,198)],[(391,196),(398,186),(412,192),(420,206),(418,224),(408,234),(396,236),(389,228),(386,212)]],1),
 'quadriceps':('elevacao-lateral',398,238,164,[[(424,262),(440,256),(458,276),(468,300),(464,336),(452,352),(434,348),(422,322),(419,290)],[(536,262),(520,256),(502,276),(492,300),(496,336),(508,352),(526,348),(538,322),(541,290)]],1),
 'posteriores':('panturrilha-pe',345,204,116,[[(376,238),(386,235),(390,250),(390,280),(386,302),(376,302),(371,280),(369,258)],[(395,243),(405,238),(416,250),(420,275),(414,296),(404,304),(397,285),(392,262)]],1),
 'adutores':('elevacao-lateral',398,238,164,[[(456,268),(474,272),(478,290),(474,318),(468,320),(464,296)],[(504,268),(486,272),(482,290),(486,318),(492,320),(496,296)]],1),
 'panturrilhas':('panturrilha-pe',334,292,116,[],0),
 'cardio':('esteira',222,-4,480,[],0),
}
def fundo_branco(g,menor):
    m=g.point(lambda v:255 if v>=242 else 0); W,H=m.size; px=m.load(); fora=Image.new('L',m.size,0)
    for y in range(0,H,3):
        for x in range(0,W,3):
            if px[x,y]==255:
                antes=m.copy(); ImageDraw.floodfill(m,(x,y),128); reg=ImageChops.difference(antes,m).point(lambda v:255 if v else 0)
                if reg.histogram()[255]>menor: fora=ImageChops.lighter(fora,reg)
                px=m.load()
    return fora
cache={}
def base(n):
    if n not in cache:
        im=Image.open(D+n+'.jpg').convert('RGB'); r,g,b=im.split(); fora=fundo_branco(ImageChops.darker(ImageChops.darker(r,g),b),{'triceps-corda':3000,'elevacao-lateral':14,'puxada-alta':14}.get(n,90))
        a=ImageChops.invert(fora).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(.8)); 
        if n=='panturrilha-pe': a.paste(0,(445,0,a.width,a.height))
        cache[n]=(im,a)
    return cache[n]
def fundo(n):
    f=Image.new('RGB',(n,n)); p=f.load()
    for y in range(n):
        for x in range(n):
            dx=(x/n-.42); dy=(y/n-.3); t=min(1,(dx*dx+dy*dy)**.5/.86); t=t*t*(3-2*t)
            p[x,y]=tuple(int(a+(b-a)*t) for a,b in zip((58,112,88),(9,24,19)))
    return f
FUNDO=fundo(132).resize((SS,SS),Image.BICUBIC)
# O corpo solto, sem fundo, num enquadramento mais aberto: entra nas cenas da Início sem cara de colagem.
SOLTO={'peito':(388,18,226),'costas':(282,66,248),'trapezio':(572,0,220),'ombros':(332,0,290),'biceps':(424,0,250),'triceps':(272,29,220),'abdomen':(150,6,246),
 'gluteos':(292,104,186),'quadriceps':(372,188,216),'posteriores':(300,150,176),'adutores':(372,188,216),'panturrilhas':(296,250,186),'cardio':(270,-6,500)}
def fazer(nome,solto=False):
    arq,x,y,l,masc,apagar=P[nome]; im,a=base(arq)
    if solto:
        x,y,l=SOLTO[nome]; a=a.copy()
        if nome=='triceps': a.paste(0,(412,0,a.width,a.height))  # o halter do vizinho e o cabo
        if arq=='panturrilha-pe':  # a foto acaba em 445: some antes, em vez de cortar reto
            rampa=Image.new('L',im.size,255); d=ImageDraw.Draw(rampa)
            for xx in range(400,im.width): d.line((xx,0,xx,im.height),fill=int(255*max(0,(444-xx)/44)))
            a=ImageChops.multiply(a,rampa)
        if nome=='ombros': ImageDraw.Draw(a).rectangle((354,94,380,108),fill=255)  # furo no antebraço
    box=(x,y,x+l,y+l)
    r,g,b=im.split(); t=ImageChops.subtract(r,g)  # quanto está aceso
    luz=ImageChops.subtract(r,t.point(lambda v:int(v*.5))) if solto and apagar else r
    aceso=t.point(lambda v:min(255,int(v*1.55)))
    if apagar: aceso=Image.new('L',im.size,0)
    for m in masc:
        k=Image.new('L',(im.width*3,im.height*3),0); ImageDraw.Draw(k).polygon([(px*3,py*3) for px,py in m],fill=235)
        aceso=ImageChops.lighter(aceso,k.filter(ImageFilter.GaussianBlur(3.5)).resize(im.size,Image.LANCZOS))
    c=lambda i,f=Image.LANCZOS:i.crop(box).resize((SS,SS),f)
    luz=c(luz); aceso=c(aceso); al=c(a)
    # contraste: a figura é quase branca; escurece os meios-tons para o volume aparecer em tamanho pequeno
    curva=[int(255*min(1,max(0,((v/255-.30)/.70)))**1.45) if v>76 else 0 for v in range(256)]
    v=luz.point(curva); v=ImageChops.lighter(v,luz.point(lambda q:int(q*.34)))
    mult=lambda q,k:q.point(lambda z:int(z*k))
    cinza=Image.merge('RGB',(mult(v,.93),mult(v,.96),mult(v,.97)))
    # aceso: laranja quente, com o relevo do músculo
    vm=luz.point(lambda q:int(255*min(1,(q/255)**1.9*1.12)))
    lar=Image.merge('RGB',(vm.point(lambda q:min(255,int(q*.75+72))),vm.point(lambda q:int(q*.50+8)),vm.point(lambda q:int(q*.26+4))))
    fig=Image.composite(lar,cinza,aceso)
    if solto:
        # A sombra do corpo é o verde da cena, não preto: é o que faz a figura pertencer ao fundo.
        tom=lambda a,b:v.point(lambda q:int(a+(b-a)*q/255))
        fig=Image.composite(lar,Image.merge('RGB',(tom(10,186),tom(62,236),tom(46,214))),aceso)
        # Embaixo e dos lados ela some aos poucos.
        some=Image.new('L',(SS,SS)); q=some.load()
        for yy in range(SS):
            fy=min(1,max(0,(1-yy/SS)/.34)); fy=fy*fy*(3-2*fy)
            for xx in range(SS):
                fx=min(1,max(0,min(xx,SS-1-xx)/SS/.13)); q[xx,yy]=int(255*fy*fx*fx*(3-2*fx))
        fig.putalpha(ImageChops.multiply(al,some)); return fig.resize((560,560),Image.LANCZOS)
    out=FUNDO.copy()
    som=al.filter(ImageFilter.GaussianBlur(16)); s2=Image.new('L',som.size,0); s2.paste(som,(8,14)); som=s2.point(lambda q:int(q*.62)); out.paste((2,8,6),(0,0),som)
    brilho=aceso.filter(ImageFilter.GaussianBlur(34)).point(lambda q:int(q*.30)); out.paste((255,130,70),(0,0),brilho)
    out.paste(fig,(0,0),al)
    # escurece a borda de baixo para o corte não ficar seco
    g2=Image.new('L',(1,SS)); 
    for yy in range(SS): g2.putpixel((0,yy),int(max(0,(yy/SS-.72)/.28)**1.6*190))
    out.paste((9,24,19),(0,0),g2.resize((SS,SS)))
    return out.resize((L,L),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.1,60,2))
if __name__=='__main__':
    destino=os.path.join(os.path.dirname(__file__),'..','assets','corpo'); os.makedirs(destino,exist_ok=True)
    os.makedirs(os.path.join(destino,'solto'),exist_ok=True)
    for n in P:
        fazer(n).save(os.path.join(destino,f'{n}.webp'),quality=88,method=6)
        fazer(n,True).save(os.path.join(destino,'solto',f'{n}.webp'),quality=80,method=6)
