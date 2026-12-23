import numpy as np,json,glob,subprocess
from mix import flt,ir,SR
from scipy.signal import fftconvolve
r=np.random.default_rng(4)
room=ir(.45,5).mean(1);room=room/np.sqrt((room**2).sum());hall=ir(1.4,6).mean(1);hall/=np.sqrt((hall**2).sum())
def T(d):return np.arange(int(d*SR))/SR
def modes(t,fs,ds,am):
    return sum(a*np.exp(-t/d)*np.sin(2*np.pi*f*t+r.random()*.6) for f,d,a in zip(fs,ds,am))
def fin(x,wet,imp,peak,d):
    y=np.zeros(int(d*SR));y[:min(len(x),len(y))]=x[:len(y)]
    y=y+wet*fftconvolve(y,imp)[:len(y)];y[-800:]*=np.linspace(1,0,800);return y/abs(y).max()*peak
def nut(glass):
    t=T(.3);k=r.uniform(.88,1.14)
    # selve nøtta: tørt, hult skall
    body=modes(t,np.array([1050,1720,2650])*k,[.007,.005,.003],[1,.6,.35])
    n=r.standard_normal(len(t))*np.exp(-t/.0014);n=flt(n,'bandpass',[1200,7000])
    x=body+.8*n/abs(n).max()
    if glass:
        g=np.array([2130,3240,4390,5870,7600])*r.uniform(.985,1.015,5)
        x=x*.8+modes(t,g,np.array([.05,.042,.03,.02,.012])*r.uniform(.6,1.2),np.array([.34,.4,.26,.16,.1])*r.uniform(.5,1.2,5))
        x+=.35*modes(t,[620*k],[.018],[1]) # luften i glasset
    else: x=x+.7*modes(t,[330*k,560*k],[.014,.01],[1,.7]) # bordplate
    a=np.clip(t/.0004,0,1);return x*a
def lidclick():
    t=T(.35);x=np.zeros(len(t))
    for s,a in((0,.5),(.055,.35),(.10,1)):
        i=int(s*SR);u=t[:len(t)-i];x[i:]+=a*(modes(u,[1480,2370,3620,5230],[.02,.016,.011,.008],[1,.7,.5,.3])+.8*r.standard_normal(len(u))*np.exp(-u/.002)+.9*modes(u,[240],[.02],[1]))
    return flt(x,'lowpass',8000)
def pop():
    t=T(.4);f=170+520*np.exp(-t/.012);x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.035)
    return x+.25*flt(r.standard_normal(len(t))*np.exp(-t/.004),'highpass',1500)+.25*modes(t,[1480,2370],[.05,.03],[1,.6])*(t>.004)
def silk(d=.9):
    t=T(d);n=r.standard_normal(len(t));e=np.sin(np.pi*np.clip(t/d,0,1)**.6)**2
    fl=.75+.25*np.sin(2*np.pi*23*t+3*np.sin(9*t));return (flt(n,'bandpass',[1500,5200])*e+.6*flt(n,'bandpass',[4500,10000])*e**2)*fl
clips={};out=[np.zeros(int(.1*SR))];
tick=np.zeros(int(.1*SR));tick[:20]=.9;out.append(tick);pos=.2
def add(n,x):
    global pos;clips.setdefault(n,[]).append([round(pos,4),round(len(x)/SR,3)]);out.append(x);out.append(np.zeros(int(.06*SR)));pos=sum(map(len,out))/SR
for i in range(10):add('glass',fin(nut(True),.22,room,.8,.38))
for i in range(6):add('bord',fin(nut(False),.25,room,.8,.3))
add('lokk',fin(lidclick(),.25,room,.7,.45));add('plopp',fin(pop(),.3,room,.8,.5));add('silke',fin(silk(),.2,room,.5,1.0))
J=glob.glob('node_modules/@jean-is/sounds/celesta.*')[0]
ns=[78,81,83,86,88,90] # D-dur pentaton, som musikken
json.dump([dict(name='v',bank=J,program=8,length=12,notes=[[i*2.0,1.3,n,88] for i,n in enumerate(ns)])],open('t.json','w'));subprocess.run(['node','stems.mjs','t.json'])
v=np.fromfile('out/v.f32','f4').reshape(-1,2).mean(1)
for i in range(6):add('toner',fin(v[i*2*SR:(i*2+2)*SR],.35,hall,.6,2.2))
def crack():
    t=T(.45);x=np.zeros(len(t))
    for s0,a in((0,1),(.006,.7),(.019,.55),(.034,.4),(.058,.3),(.09,.2),(.13,.13)):
        i=int(s0*SR);u=t[:len(t)-i];k=r.uniform(.8,1.3)
        n=flt(r.standard_normal(len(u))*np.exp(-u/.0035),'bandpass',[900,9000]);n/=abs(n).max()
        x[i:]+=a*(n+.6*modes(u,np.array([1250,2100,3300])*k,[.012,.008,.005],[1,.7,.4]))
    return x+1.1*modes(t,[190,330],[.03,.02],[1,.6])
add('sprekk',fin(crack(),.35,room,.85,.6))
def snap(): # mindre skall som sprekker mot bordet
    t=T(.3);x=np.zeros(len(t))
    for s0,a in((0,1),(.008+.006*r.random(),.6),(.022+.012*r.random(),.4),(.05+.03*r.random(),.22)):
        i=int(s0*SR);u=t[:len(t)-i];k=r.uniform(1.1,1.7)
        n=flt(r.standard_normal(len(u))*np.exp(-u/.0025),'bandpass',[1200,10000]);n/=abs(n).max()
        x[i:]+=a*(n+.6*modes(u,np.array([1250,2100,3300])*k,[.009,.006,.004],[1,.7,.4]))
    return x+.8*modes(t,[300*r.uniform(.85,1.2),520],[.018,.012],[1,.6])
for i in range(6):add('knekk',fin(snap(),.3,room,.8,.36))
# Glasset: sprekk, knus og skår som lander
def ping(t,lo,hi,d):
    f=np.exp(r.uniform(np.log(lo),np.log(hi)));return modes(t,[f,f*r.uniform(1.4,1.7),f*r.uniform(2.1,2.7)],[d,d*.7,d*.4],[1,.6,.35])
def split(k):
    t=T(.5);x=np.zeros(len(t))
    for j in range(5+3*k):
        i=int((0 if j==0 else r.uniform(0,.12+.05*k))*SR);u=t[:len(t)-i];a=1 if j==0 else r.uniform(.15,.55)
        n=flt(r.standard_normal(len(u))*np.exp(-u/.0018),'bandpass',[2500,14000]);n/=abs(n).max()
        x[i:]+=a*(n+.35*ping(u,2600,6500,.03))
    return x
def smash():
    t=T(2.0);x=1.3*modes(t,[92,151,240],[.07,.05,.04],[1,.7,.5])
    n=flt(r.standard_normal(len(t)),'bandpass',[1800,15000]);x+=1.1*n/abs(n).max()*(np.exp(-t/.05)+.35*np.exp(-t/.28))*np.clip(t/.001,0,1)
    for j in range(150):
        s0=min(1.6,r.exponential(.22));i=int(s0*SR);u=t[:len(t)-i];x[i:]+=r.uniform(.05,.3)*np.exp(-s0*1.1)*ping(u,2200,9500,r.uniform(.02,.11))*np.clip(u/.0004,0,1)
    return np.tanh(x*.9)
for i in range(3):add('sprikk',fin(split(i),.3,room,.8,.55))
add('knus',fin(smash(),.3,hall,.9,2.6))
for i in range(6):
    t=T(.4);add('klirr',fin(sum((.6**j)*np.r_[np.zeros(int(j*.035*SR)),ping(T(.4-j*.035),3200,8500,.05)[:len(t)-int(j*.035*SR)],np.zeros(len(t))][:len(t)] for j in range(3)),.3,room,.7,.42))
x=np.concatenate(out).astype('f4');x.tofile('fx.f32')
subprocess.run('ffmpeg -v error -y -f f32le -ar 44100 -ac 1 -i fx.f32 -c:a libmp3lame -b:a 112k effekter.mp3',shell=True)
json.dump(clips,open('clips.json','w'));print(clips,len(x)/SR)
