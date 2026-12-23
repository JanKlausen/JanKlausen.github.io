# Egen melodi laget for denne siden: rolig, salmeaktig, D-dur, 4/4.
# python3 song.py musikk | vente
import glob,json,random,re,subprocess,sys,numpy as np
import mix as M
from scipy.signal import fftconvolve
from scipy.ndimage import maximum_filter1d,uniform_filter1d
P={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def N(s):
    m=re.match(r'([A-G])([#b]?)(\d)',s);return P[m[1]]+{'':0,'#':1,'b':-1}[m[2]]+12*(int(m[3])+1)
def J(n):return glob.glob('node_modules/@jean-is/sounds/'+n+'.*')[0]
Q=.855;BAR=4*Q
R=random.Random(7)
mode=sys.argv[1]
piano=[];tr={k:[] for k in('stryk','cello','kor','cel','klokke','bass')}
def t(b,q):return (b*4+q)*Q
def pn(b,q,d,n,v,late=0):piano.append([max(0,t(b,q)+late+R.gauss(0,.007)),d*Q,N(n) if isinstance(n,str) else n,max(10,v+R.gauss(0,2.5))])
def add(k,b,q,d,n,v):tr[k].append([max(0,t(b,q)+R.gauss(0,.006)),d*Q,N(n) if isinstance(n,str) else n,v])
mel=[[(0,1.5,'A4'),(1.5,.5,'B4'),(2,1,'D5'),(3,1,'E5')],
[(0,1.5,'F#5'),(1.5,.5,'E5'),(2,2,'B4')],
[(0,1,'G4'),(1,1,'B4'),(2,1.5,'D5'),(3.5,.5,'F#5')],
[(0,3,'E5'),(3,1,'A4')],
[(0,1.5,'D5'),(1.5,.5,'E5'),(2,1,'F#5'),(3,1,'A5')],
[(0,1.5,'B5'),(1.5,.5,'A5'),(2,2,'F#5')],
[(0,1,'E5'),(1,.5,'F#5'),(1.5,.5,'E5'),(2,1,'D5'),(3,1,'B4')],
[(0,3,'A4'),(3,1,'D5')],
[(0,1.5,'C5'),(1.5,.5,'D5'),(2,1,'E5'),(3,1,'C5')],
[(0,1,'B4'),(1,1,'D5'),(2,2,'G5')],
[(0,1.5,'F#5'),(1.5,.5,'E5'),(2,1,'D5'),(3,1,'C#5')],
[(0,3,'E5'),(3,1,'A4')],
[(0,1.5,'A4'),(1.5,.5,'B4'),(2,1,'D5'),(3,1,'E5')],
[(0,1.5,'F#5'),(1.5,.5,'A5'),(2,1,'G5'),(3,1,'E5')],
[(0,1,'F#5'),(1,.5,'E5'),(1.5,.5,'D5'),(2,1,'B4'),(3,1,'C#5')],
[(0,4,'D5')]]
# (slag, lengde, bass, klang)
har=[[(0,2,'D2','D3 F#3 A3'),(2,2,'F#2','D3 F#3 A3')],
[(0,2,'B1','D3 F#3 B3'),(2,2,'G2','D3 G3 B3')],
[(0,2,'E2','E3 G3 B3'),(2,2,'G2','D3 G3 B3')],
[(0,2,'A2','E3 A3 D4'),(2,2,'A2','E3 A3 C#4')],
[(0,2,'D2','D3 F#3 A3'),(2,2,'F#2','D3 A3 D4')],
[(0,2,'G2','D3 G3 B3'),(2,2,'F#2','D3 F#3 A3')],
[(0,2,'E2','E3 G3 B3'),(2,2,'G2','D3 G3 B3')],
[(0,2,'A2','E3 A3 D4'),(2,2,'A2','E3 G3 C#4')],
[(0,4,'C2','E3 G3 C4')],
[(0,2,'G2','D3 G3 B3'),(2,2,'E2','E3 G3 B3')],
[(0,2,'B1','D3 F#3 B3'),(2,2,'F#2','C#3 F#3 A3')],
[(0,2,'E2','E3 G3 B3'),(2,2,'A2','E3 A3 C#4')],
[(0,2,'D2','D3 F#3 A3'),(2,2,'B1','D3 F#3 B3')],
[(0,2,'F#2','D3 F#3 A3'),(2,2,'A2','E3 G3 C#4')],
[(0,2,'B1','D3 F#3 B3'),(2,1,'G2','D3 G3 B3'),(3,1,'A2','E3 G3 A3')],
[(0,4,'D2','D3 F#3 A3')]]
arc=[0,3,4,2,4,8,5,0,3,7,6,2,3,8,4,-3]
def melodi(at,v,okt,harm):
    for i,m in enumerate(mel):
        for k,(q,d,n) in enumerate(m):
            x=N(n)+okt
            # små forslag, som i folketoner
            if (i,q) in((1,0),(5,0),(13,0)): piano.append([t(at+i,q)-.075,.09,x-2,v-12])
            pn(at+i,q,d*1.02,x,v+arc[i]+(3 if q in(0,2) else -2),late=.014)
            if harm(i) and d>=1 and q in(0,2):
                c=[h for h in har[i] if h[0]<=q][-1][3];pc={N(z)%12 for z in c.split()}
                y=[z for z in range(x-9,x-2) if z%12 in pc]
                if y: pn(at+i,q,d,y[-1],v-14+arc[i],late=.006)
def venstre(at,v,flyt):
    for i,h in enumerate(har):
        for q,d,b,c in h:
            c=[N(x) for x in c.split()];b=N(b)
            if not flyt(i):
                pn(at+i,q,d,b+12 if b<36 else b,v+2);
                for k,x in enumerate(c): pn(at+i,q+.06*k+(.0),d-.1,x,v-6)
            else:
                pn(at+i,q,d,b,v+3)
                seq=[b+12 if b+12<c[0] else c[0],c[1],c[2],c[1]] if d>=2 else [c[0],c[2]]
                seq=(seq*2)[:int(d*2)]
                for k,x in enumerate(seq):
                    if k: pn(at+i,q+k*.5,d-k*.5,x,v-8+(2 if k==2 else 0))
def stryk(at,rng,v,k='stryk',okt=0):
    for i in rng:
        for q,d,b,c in har[i]:
            for x in c.split(): add(k,at+i,q,d+.12,N(x)+okt,v+arc[i])
def cello(at,rng,v):
    linje={0:[(0,4,'F#3')],1:[(0,2,'D3'),(2,2,'G3')],2:[(0,2,'B3'),(2,2,'A3')],3:[(0,2,'D4'),(2,2,'C#4')],4:[(0,2,'A3'),(2,2,'D4')],5:[(0,2,'G3'),(2,2,'A3')],6:[(0,2,'B3'),(2,2,'G3')],7:[(0,2,'D4'),(2,2,'C#4')],
    8:[(0,2,'G3'),(2,2,'E3')],9:[(0,2,'G3'),(2,2,'B3')],10:[(0,2,'D4'),(2,2,'A3')],11:[(0,2,'B3'),(2,2,'C#4')],12:[(0,2,'A3'),(2,2,'B3')],13:[(0,2,'A3'),(2,2,'G3')],14:[(0,2,'F#3'),(2,1,'G3'),(3,1,'A3')],15:[(0,4,'F#3')]}
    for i in rng:
        for q,d,n in linje[i]: add('cello',at+i,q,d+.06,n,v+arc[i])
def bass(at,rng,v):
    for i in rng:
        for q,d,b,c in har[i]: add('bass',at+i,q,d*.97,b if N(b)>=35 else N(b)+12,v+arc[i])
def glitter(at,m):
    for i,q,n in m: add('cel',at+i,q,1.5,n,46)
def vers2(at,seed):
    global R;R=random.Random(seed)
    melodi(at,62,0,lambda i:True);venstre(at,46,lambda i:True)
    stryk(at,range(16),54);stryk(at,range(4,14),46,'kor',12);cello(at,range(16),62);bass(at,range(16),58)
    glitter(at,[(3,1,'A5'),(3,2,'D6'),(3,2.5,'E6'),(7,1,'E6'),(7,2,'C#6'),(11,1,'B5'),(11,2,'E6'),(15,1,'A5'),(15,1.5,'D6'),(15,2,'F#6')])
    add('klokke',at,0,4,'D4',50);add('klokke',at+8,0,4,'G3',40)
if mode=='musikk':
    for k,n in enumerate('D3 A3 D4 E4 A4 D5 E5 A5'.split()): piano.append([.1+k*.24,3.2-k*.2,N(n),38+k*2])
    add('stryk',0,1,3.2,'D3',36);add('stryk',0,1,3.2,'A3',36)
    glitter(0,[(0,2.6,'D6'),(0,3.1,'A6')])
    melodi(1,56,0,lambda i:i>=4);venstre(1,42,lambda i:i>=2)
    stryk(1,range(2,16),42);cello(1,range(4,16),56);bass(1,range(4,16),50);stryk(1,range(8,14),38,'kor',12)
    glitter(1,[(3,1,'A5'),(3,2,'D6'),(7,1,'E6'),(7,2,'C#6'),(15,1,'A5'),(15,1.5,'D6'),(15,2,'F#6')])
    add('klokke',5,0,4,'D4',54)
    vers2(17,3);vers2(33,3);LO,HI=19,35
else:
    R=random.Random(5)
    v=[('D2','D3 A3 D4','A4 D5 E5',''),('G2','D3 G3 B3','B4 D5 A5','D6'),('B1','D3 F#3 B3','F#4 B4 E5',''),('A2','E3 A3 D4','A4 E5 D5','A5')]
    for b in range(8):
        R=random.Random(20+b%4);bs,c,m,g=v[(b+2)%4];x=N(bs)
        pn(b,0,4,x if x>=36 else x+12,36)
        for k,n in enumerate(c.split()): pn(b,.5+k*.5,3.4-k*.5,n,32)
        for k,n in enumerate(m.split()): pn(b,[2,2.5,3][k],1.6,n,40+k*2,late=.01)
        for n in c.split(): add('stryk',b,0,4.15,n,38)
        if g: add('cel',b,3.5,1.5,g,40)
    LO,HI=2,6
TOTAL=(HI+(16 if mode=='musikk' else 2))*BAR+2
TOTAL=min(TOTAL,(HI+3)*BAR)
prog=dict(stryk=('strings-fast',48),cello=('cello',42),kor=('voice-oohs',52),cel=('celesta',8),klokke=('tubular-bells',14),bass=('contrabass',43))
jobs=[dict(name=mode[0]+'_'+k,bank=J(f),program=p,length=TOTAL,notes=[[a,b,c,int(max(1,min(127,d)))] for a,b,c,d in tr[k] if a<TOTAL-.1]) for k,(f,p) in prog.items() if tr[k]]
json.dump(jobs,open('jobs_s.json','w'));json.dump([p for p in piano if p[0]<TOTAL-.2],open('piano.json','w'))
subprocess.run(['node','stems.mjs','jobs_s.json'],check=True)
SR=M.SR;M.N=int(TOTAL*SR);w0,w1=((20,60) if mode=='musikk' else (6,20))
db=lambda x:20*np.log10(np.sqrt((x[w0*SR:w1*SR]**2).mean())+1e-9)
f=M.flt;sett=dict(piano=(-19.5,0,.3),stryk=(-26,-.1,.5),cello=(-27,.28,.4),kor=(-31,.1,.6),cel=(-38,.4,.6),klokke=(-41,-.3,.7),bass=(-27,.05,.2))
if mode!='musikk': sett.update(piano=(-22.5,0,.35),stryk=(-29,0,.6))
dry=0;snd=0
for k in ['piano']+[k for k in prog if tr[k]]:
    g,p,w=sett[k];x=f(M.piano(),'highpass',45) if k=='piano' else M.st(mode[0]+'_'+k)
    if k=='piano': x=x-.35*f(x,'highpass',4500,1) # mykere hamre
    elif k in('stryk','kor'): x=f(f(x,'highpass',130),'lowpass',5200,1)
    else: x=M.pan(x,p)
    g=10**((g-db(x))/20);print(k,'topp %.2f'%abs(x*g).max(),'nivå %.1f'%db(x*g));dry=dry+x*g;snd=snd+x*g*w
I=M.ir(2.6,3);m=dry+1.7*np.stack([fftconvolve(snd[:,c],I[:,c])[:len(dry)] for c in(0,1)],1)
e=np.sqrt(uniform_filter1d((m**2).mean(1),int(.15*SR)));m*=uniform_filter1d(np.minimum(1,(e/.12+1e-9)**-.25),int(.08*SR))[:,None]
m*=10**((( -18 if mode=='musikk' else -22)-db(m))/20)
pk=maximum_filter1d(abs(m).max(1),int(.006*SR));m*=uniform_filter1d(np.minimum(1,.84/np.maximum(pk,1e-6)),int(.006*SR))[:,None]
A,B=round(LO*BAR*SR),round(HI*BAR*SR);n=SR//2
print('LØKKE',LO*BAR,HI*BAR,'feil dB %.1f'%(20*np.log10(np.sqrt(((m[A:A+n]-m[B:B+n])**2).mean())/np.sqrt((m[A:A+n]**2).mean())+1e-9)),'topp',abs(m).max())
m=np.clip(m,-.9,.9)[:B+SR//2].astype('f4');m.tofile(f'{mode}.f32')
print('per takt',[int(round(20*np.log10(np.sqrt((m[int(i*BAR*SR):int((i+1)*BAR*SR)]**2).mean())+1e-9))) for i in range(HI)])
subprocess.run(f"ffmpeg -v error -y -f f32le -ar 44100 -ac 2 -i {mode}.f32 -c:a libmp3lame -b:a {'160k' if mode=='musikk' else '128k'} {'musikk' if mode=='musikk' else 'ventemusikk'}.mp3",shell=True)
