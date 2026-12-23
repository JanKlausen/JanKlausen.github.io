# Rolig ventemusikk til glasset står og venter: 12 takter, der de åtte siste går i løkke.
import json,subprocess,random,numpy as np,sys
import song as S
S.piano.clear();S.bass.clear();S.cel.clear()
for v in S.drum.values(): v.clear()
ch=['A3 C4 D4 G4','F3 A3 C4 E4','Bb3 D4 F4 A4','Bb3 D4 E4 A4','A3 C4 D4 G4','G3 C4 E4','Bb3 D4 F4 A4','Bb3 D4 F4 G4']
bs=[41,38,43,36,41,45,43,36]
fig=[[(0,'C5'),(1,'F5'),(2,'G5')],[(0,'A5'),(1.5,'F5'),(2,'E5')],[(0,'D5'),(1,'F5'),(2,'A5')],[(0,'G5'),(1.5,'E5')],
[(0,'C5'),(1,'F5'),(2,'A5')],[(0,'G5'),(1.5,'E5'),(2,'C5')],[(0,'D5'),(1,'F5'),(2,'Bb5')],[(0,'A5'),(1.5,'G5')]]
bell=[[(2.5,'C6')],[],[(2,'D6'),(2.5,'F6')],[],[(2.5,'C6')],[],[(2,'F6'),(2.5,'D6')],[(2,'C6')]]
def bar(at,i):
    S.R=random.Random(40+i)
    S.pn(at,0,2.9,ch[i],40,roll=.03)
    for b,n in fig[i]: S.pn(at,b,1.3,n,52-(4 if b else 0),late=.015)
    S.bass.append([S.T(at,0),2.4*S.Q,bs[i],76]);S.bass.append([S.T(at,2),.9*S.Q,bs[i]+(7 if bs[i]<43 else -5),58])
    for b,n in bell[i]: S.cel.append([S.T(at,b)+.01,1.2*S.Q,S.N(n)+12,48])
    for b,v in((0,46),(1,34),(2,40)): S.drum['bells'].append([S.T(at,b),.3,83,v])
    S.drum['swirl'].append([S.T(at,0),S.Q*1.9,40,64]);S.drum['brush'].append([S.T(at,1),.2,38,48]);S.drum['brush'].append([S.T(at,2),.2,38,42])
for k in range(20): bar(k,(k+4)%8)
S.TOTAL=20*S.BAR+3
jobs=[dict(name='v_bass',bank=S.J('acoustic-bass'),program=32,length=S.TOTAL,notes=S.bass),dict(name='v_cel',bank=S.J('celesta'),program=8,length=S.TOTAL,notes=S.cel)]
for k in('bells','swirl','brush'): jobs.append(dict(name='v_'+k,bank=S.G,program=40,drums=1,length=S.TOTAL,notes=S.drum[k]))
json.dump(jobs,open('jobs_v.json','w'));json.dump(S.piano,open('piano.json','w'))
subprocess.run(['node','stems.mjs','jobs_v.json'],check=True)
import mix as M
from scipy.signal import fftconvolve
r=lambda x:20*np.log10(np.sqrt((x[4*44100:30*44100]**2).mean()))
b=np.tanh(M.st('v_bass')*12);tr=[(M.flt(M.piano(),'highpass',70),-22,.24),(M.pan(b+.35*M.flt(b,'bandpass',[500,1400]),.05),-25,.05),(M.pan(M.st('v_cel'),.35),-35,.4)]
for k,p,g,w in(('bells',.55,-41,.3),('swirl',-.15,-40,.15),('brush',-.25,-42,.2)): tr.append((M.flt(M.pan(M.st('v_'+k),p),'highpass',180),g,w))
dry=0;snd=0
for x,g,w in tr: x=x*10**((g-r(x))/20);dry=dry+x;snd=snd+x*w
I=M.ir();m=dry+1.5*np.stack([fftconvolve(snd[:,c],I[:,c])[:len(dry)] for c in(0,1)],1)
A,B=int(4*S.BAR*44100),int(12*S.BAR*44100);n=22050
print('løkke',4*S.BAR,12*S.BAR,'feil dB',20*np.log10(np.sqrt(((m[A:A+n]-m[B:B+n])**2).mean())/np.sqrt((m[A:A+n]**2).mean())+1e-9),'topp',abs(m).max(),'rms',r(m))
m=np.clip(m*.63,-.9,.9)[:B+int(.5*44100)].astype('f4');m.tofile('v.f32')
subprocess.run('ffmpeg -v error -y -f f32le -ar 44100 -ac 2 -i v.f32 -c:a libmp3lame -b:a 128k ventemusikk.mp3',shell=True)
