// Headless checks of the physics: node test.js
const Sim=require('./sim.js'),assert=require('assert');
function run(seed,policy,max=240){
  const S=Sim.create(seed),inp={hold:false,steer:0},n={},mem={};let ys=[],vs=[],maxStretch=0,maxV=0;
  while(!S.over&&S.t<max){
    policy(S,inp,mem);const ev=[];Sim.step(S,inp,ev);ev.forEach(e=>n[e.k]=(n[e.k]||0)+1);
    const sp=Math.hypot(...S.v);maxV=Math.max(maxV,sp);vs.push(sp);ys.push(S.p[1]);
    assert(S.p.concat(S.v).every(Number.isFinite),'position went bad');
    if(S.hook>=0){const g=Sim.gate(seed,S.hook);maxStretch=Math.max(maxStretch,Math.hypot(g.x-S.p[0],g.y-S.p[1],g.z-S.p[2])-S.L)}
  }
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  return{t:S.t,dist:S.dist,v:avg(vs),y:avg(ys),maxV,maxStretch,n};
}
// Lets go at a chosen angle, reacts late by up to `slop` degrees, hooks again once falling
const swinger=(angle,slop,steers)=>(S,inp,m)=>{
  if(S.hook>=0){const g=Sim.gate(S.seed,S.hook),a=Math.atan2(g.z-S.p[2],g.y-S.p[1])*57.3;m.want??=angle+(Sim.hash(S.seed,S.hook,99)-.5)*2*slop;inp.hold=a<m.want}
  else{m.want=null;inp.hold=S.v[1]<3&&Sim.target(S)>=0}
  inp.steer=0;
  if(!steers)return;
  const i=Sim.nearGate(S),c=Sim.crystal(S.seed,i),p=S.p;
  if(c&&!S.broke[i]&&Math.abs(c.x-p[0])<6&&p[2]>c.z)inp.steer=c.x>p[0]?-1:1;
  else for(let k=i;k<i+2;k++){const q=Sim.motes(S.seed,k).find((q,j)=>!S.got[k+'.'+j]&&p[2]-q.z>3);if(q){inp.steer=Math.max(-1,Math.min(1,(q.x-p[0])*.25));break}}
};
const bots={idle:()=>{},'always holding':(S,i)=>{i.hold=true},'button masher':(S,i)=>{i.hold=S.t%1<.5},beginner:swinger(35,35),good:swinger(42,12,true),expert:swinger(33,4,true)};
const med={};
for(const[name,b]of Object.entries(bots)){
  const r=Array.from({length:12},(_,s)=>run(s*7919+1,b)).sort((a,b)=>a.dist-b.dist),m=r[6];med[name]=m;
  assert(r.every(x=>x.maxStretch<.01),'rope stretched');assert(r.every(x=>x.maxV<90),'runaway speed');
  console.log(name.padEnd(15),`${m.dist.toFixed(0)}m ${m.t.toFixed(0)}s  range ${r[0].dist.toFixed(0)}-${r[11].dist.toFixed(0)}m  speed ${m.v.toFixed(0)} max ${m.maxV.toFixed(0)}  height ${m.y.toFixed(0)}`,JSON.stringify(m.n));
}
assert.deepStrictEqual(run(5,bots.good),run(5,bots.good),'runs must be repeatable');
assert(med.idle.dist<med.beginner.dist&&med.beginner.dist<med.good.dist&&med.good.dist<=med.expert.dist*1.1,'skill must pay');
assert(med.expert.t<239,'night must win in the end');
console.log('all checks passed');
