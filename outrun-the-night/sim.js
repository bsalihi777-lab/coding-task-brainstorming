// Outrun the Night: world and physics. No drawing here, so it also runs in Node (see test.js).
// Units are metres and seconds. Forward is -z. The state is plain JSON.
const Sim=(()=>{
const PUMP=30,ARC=.03,REEL=12,SLING=1.35;   // swing thrust, light per clean arc, reel speed, clean-release boost
const G=22,DT=1/240,DRAG=.004,RANGE=58,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const hash=(seed,i,k)=>{let h=(seed^Math.imul(i+1,374761393)^Math.imul(k+7,668265263))|0;h=Math.imul(h^h>>>13,1274126177);h=Math.imul(h^h>>>15,2246822519);return((h^h>>>16)>>>0)/4294967296};

// Every gate is a pure function of the seed and its number, so a run can be rebuilt from nothing.
const cache=new Map;
function gate(seed,i){
  const key=seed+':'+i;let g=cache.get(key);if(g)return g;
  const r=k=>hash(seed,i,k),a=hash(seed,-1,1)*6,b=hash(seed,-1,2)*6,ease=Math.min(1,i/8);
  const cx=ease*(17*Math.sin(i*.34+a)+11*Math.sin(i*.17+b)),z=-(34+38*i+(r(0)-.5)*7*ease);
  g={i,cx,z,x:cx+(r(1)-.5)*9*ease,y:46+(r(2)-.5)*9*ease,towers:[-1,1].map((s,j)=>({x:cx+s*(25+r(3+j)*8),z:z+(r(5+j)-.5)*8,w:4.5+r(7+j)*3,d:4.5+r(9+j)*3,top:56+r(11+j)*26,kind:Math.floor(r(13+j)*3)}))};
  cache.set(key,g);if(cache.size>400)cache.delete(cache.keys().next().value);return g;
}
// Five motes follow the arc between gate i and the next one.
function motes(seed,i){
  const a=gate(seed,i),b=gate(seed,i+1),bend=(hash(seed,i,20)-.5)*Math.min(12,i);
  return[.2,.35,.5,.65,.8].map(t=>({x:a.x+(b.x-a.x)*t+Math.sin(t*Math.PI)*bend,y:19+Math.sin(t*Math.PI)*11,z:a.z+(b.z-a.z)*t}));
}
function crystal(seed,i){
  if(i<7||hash(seed,i,30)>Math.min(.65,.2+i*.008))return null;
  const a=gate(seed,i),b=gate(seed,i+1),s=hash(seed,i,31)<.5?-1:1;
  return{x:(a.x+b.x)/2+s*(3.5+hash(seed,i,32)*4),y:24+hash(seed,i,33)*8,z:(a.z+b.z)/2,r:2.6};
}
const create=seed=>({seed,t:0,p:[0,48,0],v:[0,6,-30],hook:-1,L:0,light:1,dist:0,combo:0,got:{},broke:{},bump:0,over:false,motes:0,arcs:0});
const nearGate=S=>Math.max(0,Math.floor((-S.p[2]-34)/38));

function target(S){
  for(let i=Math.max(0,nearGate(S)-1),n=i+5;i<n;i++){
    const g=gate(S.seed,i),ahead=S.p[2]-g.z;
    if(ahead>7&&Math.hypot(g.x-S.p[0],g.y-S.p[1],ahead)<RANGE)return i;
  }
  return -1;
}
function release(S,ev){
  const g=gate(S.seed,S.hook),ahead=g.z-S.p[2],below=g.y-S.p[1],ang=Math.atan2(ahead,below)*57.3;
  S.hook=-1;
  if(ang>28&&ang<62&&S.v[1]>4){S.combo++;S.arcs++;const m=1+(SLING-1)*clamp((95-Math.hypot(...S.v))/45,0,1);S.v[1]*=1+(m-1)*.4;S.v[2]*=m;S.light=Math.min(1,S.light+ARC+.005*Math.min(S.combo,6));ev.push({k:'arc',n:S.combo})}
  else{S.combo=0;ev.push({k:'release'})}
}
// One fixed step. input = {hold, steer:-1..1}. Things that happened are pushed to ev.
function step(S,input,ev){
  if(S.over)return;
  const p=S.p,v=S.v;S.t+=DT;S.bump=Math.max(0,S.bump-DT);
  if(input.hold&&S.hook<0){const i=target(S);if(i>=0){const g=gate(S.seed,i);S.hook=i;S.L=Math.hypot(g.x-p[0],g.y-p[1],g.z-p[2]);ev.push({k:'hook',i})}}
  else if(!input.hold&&S.hook>=0)release(S,ev);

  // Forces: gravity, quadratic drag, steering, a gentle pull into line with the next lantern
  const sp=Math.hypot(v[0],v[1],v[2]),near=nearGate(S);let ax=-DRAG*sp*v[0],ay=-G-DRAG*sp*v[1],az=-DRAG*sp*v[2];
  let gi=S.hook>=0?S.hook:near;while(gate(S.seed,gi).z>p[2]-2)gi++;
  const lane=gate(S.seed,gi).x;
  ax+=input.steer*34+clamp((lane-p[0])*1.5,-16,16)-v[0]*1.5;
  if(S.hook>=0&&v[2]<0&&gate(S.seed,S.hook).z-p[2]>-6){ax+=v[0]/sp*PUMP;ay+=v[1]/sp*PUMP;az+=v[2]/sp*PUMP}   // pumping the swing, from the bottom of the arc upwards
  if(v[2]>-12)az-=26;
  v[0]+=ax*DT;v[1]+=ay*DT;v[2]+=az*DT;
  for(let k=0;k<3;k++)p[k]+=v[k]*DT;

  // Rope: cannot stretch, may go slack. Reeling in shortens it, which is where swings gain energy.
  if(S.hook>=0){
    const g=gate(S.seed,S.hook),want=g.y-16,reel=S.L>want?REEL:0;S.L=Math.max(10,S.L-reel*DT);
    const d=[p[0]-g.x,p[1]-g.y,p[2]-g.z],l=Math.hypot(...d);
    if(l>S.L){const n=d.map(c=>c/l),out=v[0]*n[0]+v[1]*n[1]+v[2]*n[2];
      for(let k=0;k<3;k++){p[k]=[g.x,g.y,g.z][k]+n[k]*S.L;if(out>-reel)v[k]-=(out+reel)*n[k]}}
  }
  // Towers: sphere against box, with bounce and scrape
  for(let i=Math.max(0,near-1);i<near+3;i++)for(const t of gate(S.seed,i).towers){
    const qx=clamp(p[0],t.x-t.w,t.x+t.w),qy=Math.min(p[1],t.top),qz=clamp(p[2],t.z-t.d,t.z+t.d);
    let nx=p[0]-qx,ny=p[1]-qy,nz=p[2]-qz,d=Math.hypot(nx,ny,nz);if(d>=1.2)continue;
    if(d<1e-6){nx=t.x>gate(S.seed,i).cx?-1:1;ny=nz=0;d=1;p[0]=t.x+nx*(t.w+1.2)}else{const m=(1.2-d)/d;p[0]+=nx*m;p[1]+=ny*m;p[2]+=nz*m}
    nx/=d;ny/=d;nz/=d;const vn=v[0]*nx+v[1]*ny+v[2]*nz;
    if(vn<0){v[0]-=1.45*vn*nx;v[1]-=1.45*vn*ny;v[2]-=1.45*vn*nz;
      if(nz>.5)v[0]+=(gate(S.seed,i).cx>p[0]?1:-1)*14;          // glance off towards the path
      if(vn<-5&&!S.bump){S.bump=.6;S.light-=.06;S.combo=0;ev.push({k:'wall',p:[...p]})}}
  }
  // The cloud sea throws you back up, for a price in daylight
  if(p[1]<3){p[1]=3;v[1]=33;v[2]=Math.min(v[2],-30);S.hook=-1;S.light-=.13;S.combo=0;ev.push({k:'cloud',p:[...p]});input.hold=false}
  if(p[1]>85&&v[1]>0)v[1]*=.99;

  for(let i=Math.max(0,near-1);i<=near+1;i++){
    motes(S.seed,i).forEach((m,j)=>{const id=i+'.'+j;if(!S.got[id]&&Math.hypot(m.x-p[0],m.y-p[1],m.z-p[2])<5){S.got[id]=1;S.motes++;S.light=Math.min(1,S.light+.009);ev.push({k:'mote',p:[m.x,m.y,m.z]})}});
    const c=crystal(S.seed,i);
    if(c&&!S.broke[i]&&Math.hypot(c.x-p[0],c.y-p[1],c.z-p[2])<c.r+1){S.broke[i]=1;S.light-=.09;S.combo=0;for(let k=0;k<3;k++)v[k]*=.72;ev.push({k:'crystal',p:[c.x,c.y,c.z],v:[...v]})}
  }
  const dist=Math.max(0,-p[2]);S.dist=Math.max(S.dist,dist);
  // Night gains on you: faster as the run goes on, slower while you are fast
  S.light-=DT*Math.min(.13,.028+S.t*.0003)*clamp(1.75-sp/40,.55,1.6);
  if(S.light<=0){S.light=0;S.over=true;ev.push({k:'over'})}
}
return{create,step,gate,motes,crystal,target,nearGate,DT,hash};
})();
if(typeof module!=='undefined')module.exports=Sim;
