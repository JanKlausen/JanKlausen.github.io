import numpy as np,json,subprocess,os,glob
from scipy.signal import fftconvolve,butter,sosfilt,resample_poly
# Felles hjelpere for song.py og fx.py. song.py setter N (antall lydprøver) før bruk.
SR=44100;N=0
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
def ir(T60=1.5,seed=1):
    r=np.random.default_rng(seed);n=int(SR*2);t=np.arange(n)/SR;o=np.zeros((n,2),'f4')
    for lo,hi,k in((120,500,1.1),(500,2000,1),(2000,5000,.72),(5000,11000,.42)):
        o+=(flt(r.standard_normal((n,2)),'bandpass',[lo,hi])*np.exp(-6.9*t/(T60*k))[:,None]).astype('f4')
    o*=np.clip((t-.012)/.02,0,1)[:,None]
    for i in range(9):
        d=int((.009+.0065*i+r.random()*.004)*SR);o[d,i%2]+=.9*.8**i*abs(o).max()*3
    return o/np.sqrt((o**2).sum(0))
