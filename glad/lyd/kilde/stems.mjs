import {SpessaSynthProcessor,SoundBankLoader} from 'spessasynth_core';import fs from 'fs';
const jobs=JSON.parse(fs.readFileSync(process.argv[2]));const SR=44100;const cache={};
const load=f=>cache[f]??=(()=>{const b=fs.readFileSync(f);return SoundBankLoader.fromArrayBuffer(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))})();
for(const j of jobs){const s=new SpessaSynthProcessor(SR,{effectsEnabled:false,eventsEnabled:false});s.soundBankManager.addSoundBank(load(j.bank),'m');await s.ready;
 const ch=j.drums?9:0;s.programChange(ch,j.program);for(const c of [91,93])s.controllerChange(ch,c,0);
 const ev=[];for(const [t,d,n,v] of j.notes){ev.push([t,1,n,v]);ev.push([t+d,0,n,0])}ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const N=Math.ceil(j.length*SR);const L=new Float32Array(N),R=new Float32Array(N);let i=0,k=0;
 while(i<N){while(k<ev.length&&ev[k][0]*SR<=i){const [,on,n,v]=ev[k++];on?s.noteOn(ch,n,v):s.noteOff(ch,n)}
  const c=Math.min(24,N-i);s.process(L,R,i,c);i+=c}
 const o=new Float32Array(N*2);for(let q=0;q<N;q++){o[q*2]=L[q];o[q*2+1]=R[q]}fs.writeFileSync(`out/${j.name}.f32`,Buffer.from(o.buffer));console.log(j.name,s.midiChannels[ch].preset?.name,Math.max(...[0,1].map(z=>{let m=0;for(const x of [L,R][z])m=Math.max(m,Math.abs(x));return m})).toFixed(3))}
