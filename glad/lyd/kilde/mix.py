import numpy as np,json,subprocess,os,glob
from scipy.signal import fftconvolve,butter,sosfilt,resample_poly
from song import TOTAL,BAR,L0
SR=44100;N=int(TOTAL*SR)
names={0:'C',3:'D#',6:'F#',9:'A'}
LAY=[3,5,7,9,11];cache={}
def smp(n,l):
    if (n,l) not in cache:
        f=f'node_modules/@audio-samples/piano-velocity{l}/audio/{names[n%12]}{n//12-1}v{l}.ogg'
        a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','2','-ar',str(SR),'-t','7','-'],capture_output=True).stdout,'f4').reshape(-1,2)
        e=abs(a).max(1);s=np.argmax(e>e.max()*.02);cache[n,l]=a[max(0,s-60):]
    return cache[n,l]
def piano():
    o=np.zeros((N+SR*8,2),'f4')
    for t,d,n,v in json.load(open('piano.json')):
        l=min(range(5),key=lambda i:abs(LAY[i]*8-6-v)); base=min((k for k in range(21,109,3)),key=lambda k:abs(k-n))
        a=smp(base,LAY[l]);r=2**((n-base)/12);L=min(int((d+.45)*SR),int((len(a)-2)/r))
        x=np.arange(L)*r;i=x.astype(int);f=(x-i)[:,None].astype('f4');y=a[i]*(1-f)+a[i+1]*f
        y=y*(v/(LAY[l]*8-6))**.8
        env=np.ones(L,'f4');k=int(d*SR)
        if k<L: env[k:]=np.exp(-np.arange(L-k)/SR/.085)
        env[-200:]*=np.linspace(1,0,200)
        s=int(t*SR);o[s:s+L]+=y*env[:,None]
    return o[:N]
def st(n):
    a=np.fromfile(f'out/{n}.f32','f4').reshape(-1,2);o=np.zeros((N,2),'f4');m=min(N,len(a));o[:m]=a[:m];return o
def flt(x,kind,f,o=2):return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x,axis=0).astype('f4')
def pan(x,p):
    m=x.mean(1);a=(p+1)*np.pi/4;return np.stack([m*np.cos(a),m*np.sin(a)],1)*1.41
def rms(x):
    w=x[int(20*SR):int(80*SR)];return 20*np.log10(np.sqrt((w**2).mean())+1e-9)
def ir(T60=1.5,seed=1):
    r=np.random.default_rng(seed);n=int(SR*2);t=np.arange(n)/SR;o=np.zeros((n,2),'f4')
    for lo,hi,k in((120,500,1.1),(500,2000,1),(2000,5000,.72),(5000,11000,.42)):
        o+=(flt(r.standard_normal((n,2)),'bandpass',[lo,hi])*np.exp(-6.9*t/(T60*k))[:,None]).astype('f4')
    o*=np.clip((t-.012)/.02,0,1)[:,None]
    for i in range(9):
        d=int((.009+.0065*i+r.random()*.004)*SR);o[d,i%2]+=.9*.8**i*abs(o).max()*3
    return o/np.sqrt((o**2).sum(0))
if __name__=='__main__':
    tr={'piano':(flt(piano(),'highpass',70),-20.0,.16)}
    b=flt(st('bass'),'highpass',38);b=np.tanh(b/abs(b).max()*1.8);b=b+.35*flt(b,'bandpass',[500,1400]);tr['bass']=(pan(b,.05),-21.5,.05)
    tr['cel']=(pan(st('cel'),.35),-33,.35)
    for k,p,g,w in(('kick',0,-37,.05),('brush',-.25,-37.5,.16),('swirl',-.15,-38,.12),('hat',-.4,-42,.12),('ride',.4,-37,.14),('cym',.3,-45,.2),('bells',.55,-37,.22)):
        x=pan(st(k),p); 
        if k!='kick':x=flt(x,'highpass',180)
        tr[k]=(x,g,w)
    dry=np.zeros((N,2),'f4');snd=np.zeros((N,2),'f4')
    for k,(x,g,w) in tr.items():
        x=x*10**((g-rms(x))/20);print(k,'topp %.2f'%abs(x).max());dry+=x;snd+=x*w
    I=ir();wet=np.stack([fftconvolve(snd[:,c],I[:,c])[:N] for c in(0,1)],1)
    m=dry+wet*1.5
    # varm klang, forsiktig kompressor
    m=m+.12*flt(m,'highpass',6000)-.1*flt(m,'bandpass',[250,450])
    e=np.abs(m).max(1);
    from scipy.ndimage import maximum_filter1d,uniform_filter1d
    env=np.sqrt(uniform_filter1d((m**2).mean(1),int(.06*SR)));g=np.minimum(1,(env/.12+1e-9)**-.3);m=m*uniform_filter1d(g,int(.03*SR))[:,None]
    m*=10**(-0.2/20)
    pk=maximum_filter1d(abs(m).max(1),int(.004*SR));g=np.minimum(1,.84/np.maximum(pk,1e-6));g=uniform_filter1d(-maximum_filter1d(-g,int(.004*SR)) if 0 else g,int(.004*SR));m=np.clip(m*g[:,None],-.9,.9)
    end=int(((L0+36)*BAR+.5)*SR);m=m[:end].astype('f4')
    m.tofile('mix.f32');print('rms',rms(m),'lengde',end/SR)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','44100','-ac','2','-i','mix.f32','-c:a','libmp3lame','-b:a','160k','musikk.mp3'])
    A,B=int((L0+4)*BAR*SR),int((L0+36)*BAR*SR);n=SR//4
    print('løkkefeil dB',20*np.log10(np.sqrt(((m[A:A+n]-m[B:B+n])**2).mean())/np.sqrt((m[A:A+n]**2).mean())+1e-9))
