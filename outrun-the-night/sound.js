// All sound is synthesised: wind, rope, chimes and a slow chord that darkens with the sky.
const Sound=(()=>{
let ac,out,wind,windGain,pad,padGain,muted=false,run=0,lastMote=0;
const scale=[0,2,4,7,9,12,14,16,19,21,24];
function init(){
  if(ac){ac.resume();return}
  try{
    ac=new AudioContext();out=ac.createGain();out.gain.value=muted?0:.8;
    const comp=ac.createDynamicsCompressor();out.connect(comp).connect(ac.destination);
    const n=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),d=n.getChannelData(0);let b=0;
    for(let i=0;i<d.length;i++){b=b*.97+(Math.random()*2-1)*.12;d[i]=b}
    const s=ac.createBufferSource();s.buffer=n;s.loop=true;wind=ac.createBiquadFilter();wind.type='bandpass';wind.Q.value=.7;windGain=ac.createGain();windGain.gain.value=0;
    s.connect(wind).connect(windGain).connect(out);s.start();
    pad=ac.createBiquadFilter();pad.type='lowpass';pad.frequency.value=500;padGain=ac.createGain();padGain.gain.value=0;pad.connect(padGain).connect(out);
    [110,164.8,220.6,277.2,329.6].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain();o.type=i%2?'triangle':'sawtooth';o.frequency.value=f*(1+(i-2)*.0015);g.gain.value=.05;
      const l=ac.createOscillator(),lg=ac.createGain();l.frequency.value=.05+i*.03;lg.gain.value=.03;l.connect(lg).connect(g.gain);l.start();o.connect(g).connect(pad);o.start()});
  }catch{ac=null}
}
function note(f,d=.6,v=.14,type='sine',to=f){
  if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);
  g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0005,t+d);o.connect(g).connect(out);o.start(t);o.stop(t+d);
}
function tick(speed,light,on){
  if(!ac)return;const t=ac.currentTime;
  windGain.gain.setTargetAtTime(on?Math.min(1.1,speed/50):0,t,.15);wind.frequency.setTargetAtTime(180+speed*17,t,.15);
  padGain.gain.setTargetAtTime(on?.5:.25,t,.6);pad.frequency.setTargetAtTime(180+light*900,t,.5);
}
const play={
  mote(){const t=ac?ac.currentTime:0;run=t-lastMote<1.2?Math.min(run+1,scale.length-1):0;lastMote=t;note(440*2**(scale[run]/12),.7,.1);note(880*2**(scale[run]/12),.4,.04)},
  hook(){note(190,.16,.2,'triangle',420)},release(){note(330,.18,.07,'triangle',200)},
  arc(e){[0,4,7].forEach((k,i)=>setTimeout(()=>note(330*2**((k+Math.min(e.n,7)*2)/12),.8,.1,'triangle'),i*55))},
  cloud(){note(90,.7,.4,'sine',45)},wall(){note(120,.25,.35,'square',50)},
  crystal(){for(let i=0;i<6;i++)setTimeout(()=>note(1500+Math.random()*2200,.3,.05,'triangle'),i*28);note(150,.3,.3,'sawtooth',50)},
  over(){[0,-3,-7,-12].forEach((k,i)=>setTimeout(()=>note(330*2**(k/12),1.6,.14,'triangle'),i*260))}
};
return{init,tick,event:e=>ac&&play[e.k]?.(e),mute(m){muted=m;if(ac)out.gain.setTargetAtTime(m?0:.8,ac.currentTime,.03)}};
})();
