# «O Tannenbaum» (folkemelodi, fri) i eget jazzarrangement, F-dur, jazzvals.
import json,glob,random,re,sys
BAR=1.71;Q=BAR/3
G='node_modules/generaluser/GeneralUser.sf2';J=lambda n:glob.glob('node_modules/@jean-is/sounds/'+n+'.*')[0]
P={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def N(s):
    m=re.match(r'([A-G])([#b]?)(\d)',s);return P[m[1]]+{'':0,'#':1,'b':-1}[m[2]]+12*(int(m[3])+1)
def sw(b): # svingte åttedeler
    i=int(b//1);f=b-i;return i+(f*1.28 if f<=.5 else .64+(f-.5)*.72)
piano=[];bass=[];cel=[];drum={k:[] for k in('kick','brush','swirl','hat','ride','cym','bells')}
R=random.Random(3)
def T(bar,b):return (bar*3+sw(b))*Q
def pn(bar,b,d,n,v,late=0,roll=0):
    ns=n.split() if isinstance(n,str) else n
    for i,x in enumerate(ns):
        x=N(x) if isinstance(x,str) else x
        t=T(bar,b)+late+R.gauss(0,.005)+i*roll
        piano.append([max(0,t),T(bar,b+d)-T(bar,b),x,max(8,min(120,v+R.gauss(0,4)+(3 if i==len(ns)-1 and len(ns)>1 else 0)))])
V={'F':'A3 C4 D4 G4','F6':'A3 D4 G4','Am':'G3 C4 E4','D7':'F#3 C4 Eb4 A4','Gm':'Bb3 D4 F4 A4','C7':'Bb3 D4 E4 A4','C7b':'Bb3 Db4 E4 A4','Cs':'Bb3 D4 F4 G4','F7':'A3 Eb4 G4','Bb':'A3 C4 D4 F4','Eb':'G3 Db4 F4 C5','A7':'G3 C#4 F4 B4'}
# akkorder per takt: (slag, akkord)
A1=[[(0,'F')],[(0,'Am'),(2,'D7')],[(0,'Gm'),(2,'C7')],[(0,'F6'),(2,'Cs')]]
A2=[[(0,'F')],[(0,'Am'),(2,'D7')],[(0,'Gm'),(2,'C7b')],[(0,'F6'),(2,'F7')]]
Bc=[[(0,'Bb')],[(0,'Eb')],[(0,'Gm'),(2,'C7b')],[(0,'F6'),(2,'Cs')]]
A3=[[(0,'F')],[(0,'Am'),(2,'D7')],[(0,'Gm'),(2,'C7')],[(0,'F6')]]
form=A1+A2+Bc+A3
mA=[[(0,.5,'F5'),(.5,.5,'F5'),(1,1.5,'F5'),(2.5,.5,'G5')],[(0,.5,'A5'),(.5,.5,'A5'),(1,1.5,'A5'),(2.5,.5,'A5')],[(0,.5,'G5'),(.5,.5,'A5'),(1,1,'Bb5'),(2,1,'E5')],[(0,1,'G5'),(1,1.3,'F5')]]
mB=[[(0,.5,'C6'),(.5,.5,'A5'),(1,1.5,'D6'),(2.5,.5,'C6')],[(0,.5,'C6'),(.5,.5,'Bb5'),(1,1.5,'Bb5'),(2.5,.5,'Bb5')],[(0,.5,'Bb5'),(.5,.5,'G5'),(1,1.5,'C6'),(2.5,.5,'Bb5')],[(0,.5,'Bb5'),(.5,.5,'A5'),(1,1.3,'A5')]]
mel=mA+[list(x) for x in mA]+mB+[list(x) for x in mA]
pick={3:'C5',7:'C6',11:'C5',15:None}
# akkordtoner under melodien i B-delen (tykkere høyrehånd)
under={0:'F5 A5',4:'D5 F5'}
def head(at,dyn,thick,celesta,last):
    for i in range(16):
        for b,d,n in mel[i]:
            # litt jazzfrasering: siste gang i A3 kommer tonen en åttedel før
            v=dyn+(8 if b in(1,) else 0)+(4 if b==0 else 0)
            ns=[n]
            x=N(n)
            if thick(i) and d>=1:
                ch=[c for c,_ in [(0,0)]];c=[k for bb,k in form[i] if bb<=b][-1]
                tones={N(z)%12 for z in V[c].split()}
                inner=[y for y in range(x-9,x-2) if y%12 in tones][-2:]
                ns=inner+[n]
            pn(at+i,b,d*.96,ns,v,late=.012)
            if celesta(i): cel.append([T(at+i,b)+.012,d*Q,x+12 if x<84 else x,62+R.gauss(0,4)])
        p=pick.get(i)
        if p: pn(at+i,2.5,.5,p,dyn-4,late=.012)
        # små svar i pausene
        if i in(3,11) and thick(i): 
            for b,n in((1.5,'C6'),(2,'D6')): pn(at+i,b,.45,n,dyn-22)
        if i==7 and thick(7): pn(at+i,1.5,.4,'Eb6',dyn-20)
def comp(at,bars,v,style):
    for i in range(16):
        if i not in bars: continue
        for k,(b,c) in enumerate(form[i]):
            ns=V[c].split()
            if style=='rolig': pn(at+i,b,(3 if len(form[i])==1 else (2 if b==0 else 1))*.98,ns[:3] if c!='F' else ns,v-(4 if b else 0),roll=.018)
            else:
                if len(form[i])==1:
                    pn(at+i,0,1.2,ns[:4],v); pn(at+i,1.5,.8,ns[:4],v-7)
                    if R.random()<.35: pn(at+i,2.5,.3,ns[1:3],v-14)
                elif b==0: pn(at+i,[0,.5][i%3==1],1.1,ns[:4],v)
                else: pn(at+i,b-(.5 if i%2 else 0),.7,ns[:4],v-3)
walk=[[41,45,48],[45,40,38],[43,38,36],[41,36,40],[41,43,44],[45,48,50],[43,46,48],[41,45,45],[46,50,52],[51,46,44],[43,38,36],[41,36,40],[41,40,38],[45,43,38],[43,50,48],[41,36,40]]
def bs(at,i,mode,last=None):
    w=walk[i]
    if mode=='to': # rolig: grunntone og ett anslag
        two=[(0,1.9,w[0]),(2,.95,w[2])]
        for b,d,n in two: bass.append([T(at+i,b)+R.gauss(0,.005),d*Q,n,84])
    else:
        for b in range(3): bass.append([T(at+i,b)+.004+R.gauss(0,.005),Q*.93,w[b],[98,86,90][b]+R.gauss(0,3)])
        if i%4==2: bass.append([T(at+i,1.5),Q*.3,w[1],58])
def dr(bar,level,ride,bells,fill=False):
    d=drum;g=lambda:R.gauss(0,.004)
    d['swirl'].append([T(bar,0)+g(),Q*1.9,40,int(92*level)]);d['swirl'].append([T(bar,2),Q*.95,40,int(70*level)])
    for b,v in((1,78),(1.5,44),(2,70)): d['brush'].append([T(bar,b)+g(),.2,38,int((v+R.gauss(0,5))*level)])
    if R.random()<.4: d['brush'].append([T(bar,2.5),.2,38,int(40*level)])
    d['hat'].append([T(bar,1)+g(),.2,44,int(84*level)])
    d['kick'].append([T(bar,0)+g(),.2,36,int(50*level)])
    if ride:
        for b,v in((0,72),(1,84),(1.5,52),(2,76)): d['ride'].append([T(bar,b)+g(),Q,51,int((v+R.gauss(0,4))*level)])
    if bells:
        for b,v in((0,86),(1,66),(2,72)): d['bells'].append([T(bar,b)-.03+g(),.3,83,int((v+R.gauss(0,5))*bells)])
    if fill:
        for b,v in((1,60),(1.33,50),(1.67,64),(2,72),(2.33,66),(2.67,84)): d['brush'].append([(bar*3+b)*Q+g(),.2,39 if b>2 else 38,int(v*level)])
# --- Intro: båndet flyr ---
up='C3 G3 Bb3 D4 F4 A4 C5 F5 A5 C6'.split()
for i,n in enumerate(up): piano.append([.12+i*.135-.0035*i*i*.5,2.6-i*.13,N(n),44+i*3])
for i,n in enumerate(('A6','C7','F6','G6')): cel.append([1.5+i*.19,.8,N(n),50-i*4])
pn(1,0.3,1.9,'C3 Bb3 Db4 E4 A4',50,roll=.045)
pn(1,2.5,.5,'C5',58)
# --- Tema 1 (takt 2-17) ---
H=2
def drums_head(at,lo,bell,start):
    for i in range(start,16): dr(at+i,lo,i>=8,bell if (i>=4) else bell*.8,fill=i in(7,15))
head(H,68,lambda i:i>=8,lambda i:i>=12,False)
comp(H,range(0,4),46,'rolig');comp(H,range(4,16),50,'sving')
for i in range(2,4): bs(H,i,'to')
for i in range(4,16): bs(H,i,'gå')
for b in (1.5,2,2.5): drum['brush'].append([T(H+3,b),.2,38,50+int(b*10)])
drums_head(H,.92,.75,4)
drum['cym']+= [[T(H+4,0),2.5,49,34],[T(H+8,0),3,49,58]]
# --- Løkke: solo 16 + tema 16 ---
solo=[[(.5,.5,'C5'),(1,.5,'D5'),(1.5,.5,'F5'),(2,.5,'A5'),(2.5,.5,'G5')],
[(0,1.2,'E5'),(1.5,.5,'C5'),(2,.5,'Eb5'),(2.5,.5,'C5')],
[(0,.5,'Bb4'),(.5,.5,'D5'),(1,.5,'F5'),(1.5,.5,'A5'),(2,.5,'G5'),(2.5,.5,'E5')],
[(0,.5,'C5'),(.5,.5,'D5'),(1,1.4,'F5')],
[(0,.95,'A5 C6'),(1,.5,'G5 Bb5'),(1.5,.5,'F5 A5'),(2,.9,'D5 F5')],
[(0,.95,'E5 G5'),(1,.5,'C5 E5'),(1.5,.4,'D5 F5'),(2,.9,'Eb5 F#5')],
[(0,.5,'D5 F5'),(.5,.5,'C5 Eb5'),(1,.9,'Bb4 D5'),(2,.9,'Bb4 E5')],
[(0,1.6,'A4 C5 F5'),(2,.5,'A5'),(2.5,.5,'C6')],
[(0,.95,'D6'),(1,.5,'C6'),(1.5,.5,'A5'),(2,.5,'F5'),(2.5,.5,'D5')],
[(0,.95,'Db6'),(1,.5,'Bb5'),(1.5,.5,'G5'),(2,.5,'F5'),(2.5,.5,'Eb5')],
[(0,.5,'D5'),(.5,.5,'F5'),(1,.5,'A5'),(1.5,.5,'Bb5'),(2,.5,'G5'),(2.5,.5,'E5')],
[(0,1.2,'F5'),(1.5,.5,'G5'),(2,.5,'F5'),(2.5,.5,'D5')],
[(0,.5,'A4 C5'),(.5,.5,'C5'),(1,.95,'F5'),(2,.5,'G5'),(2.5,.5,'A5')],
[(0,.95,'C6'),(1,.5,'A5'),(1.5,.5,'F#5'),(2,.5,'Eb5'),(2.5,.5,'C5')],
[(0,.5,'D5'),(.5,.5,'Bb4'),(1,.5,'A4'),(1.5,.5,'G4'),(2,.5,'E5'),(2.5,.5,'D5')],
[(0,1.4,'A4 C5'),(2.5,.5,'C5')]]
def loop(at,seed):
    global R;R=random.Random(seed)
    for i,line in enumerate(solo):
        for b,d,n in line: pn(at+i,b,d*.97,n,66+(7 if b%1 else 0)+(6 if len(line)<4 and b==0 else 0)+[0,2,5,0][i%4],late=.014)
        if i in(4,7,12): piano.append([T(at+i,0)-.045,.06,N('Ab5') if i==4 else N('E5') if i==7 else N('Ab4'),50])
    comp(at,range(16),46,'sving')
    for i in range(16): bs(at,i,'gå');dr(at+i,.88,True,0 if i<12 else .5,fill=i==15)
    h=at+16
    head(h,70,lambda i:True,lambda i:i<4 or i>=12,False)
    comp(h,range(16),50,'sving')
    for i in range(16): bs(h,i,'gå');dr(h+i,.95,i%16>=4,.75,fill=i in(7,15))
    drum['cym']+=[[T(h,0),3,49,50],[T(h+8,0),3,49,56]]
L0=H+16;loop(L0,11);loop(L0+32,11)
TOTAL=(L0+64)*BAR+3
if __name__=='__main__':
    jobs=[dict(name='bass',bank=J('acoustic-bass'),program=32,length=TOTAL,notes=bass),dict(name='cel',bank=J('celesta'),program=8,length=TOTAL,notes=cel)]
    for k,v in drum.items(): jobs.append(dict(name=k,bank=G,program=40,drums=1,length=TOTAL,notes=[[a,b,c,max(1,min(127,int(d)))] for a,b,c,d in v]))
    for j in jobs:
        for n in j['notes']: n[0]=max(0,n[0]);n[3]=max(1,min(127,int(n[3])))
    json.dump(jobs,open('jobs.json','w'));json.dump(piano,open('piano.json','w'))
    print(TOTAL,'løkke fra',(L0+4)*BAR,'til',(L0+36)*BAR)
