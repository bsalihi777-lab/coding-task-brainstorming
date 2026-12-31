// Input, menus, scoring and the main loop.
{
const $=i=>document.getElementById(i),store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const today=()=>{const d=new Date;return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()};
const INTRO='Hold to throw your rope to the next lantern. Let go on the way up to fly. Steer with the mouse, arrow keys or by dragging. Keep the sun from setting.';
const TIPS={cloud:'The clouds throw you back, but cost a lot of daylight.',late:'Let go while you are still rising, at about 45 degrees, for a clean arc.',mote:'Follow the golden motes. Each one lifts the sun a little.'};
let S,mode='menu',kind='free',acc=0,last=0,V,input={hold:false,steer:0},keys={},ptr=null,mouseX=0,demo=true,callT=0,hintT=0,shown=-1;
const bestKey=()=>kind==='daily'?'otn-daily-'+today():'otn-best',best=()=>+store.get(bestKey())||0;
let muted=store.get('otn-mute')==='1';

function say(s){const c=$('call');c.textContent=s;c.classList.add('on');callT=.9}
function hud(){$('pause').style.visibility=mode==='play'?'visible':'hidden';$('mute').textContent=muted?'Sound off':'Sound on';$('mute').setAttribute('aria-pressed',muted);$('hud').firstElementChild.style.visibility=mode==='play'?'visible':'hidden'}
function show(t,m,b){$('panel').hidden=false;$('title').textContent=t;$('msg').textContent=m;$('play').textContent=b;$('daily').hidden=mode==='pause';hud()}
function begin(k){kind=k;S=Sim.create(k==='daily'?today():Math.random()*1e9|0);V.reset();demo=false;resume()}
function resume(){mode='play';acc=0;input.hold=false;ptr=null;keys={};$('panel').hidden=true;hud();Sound.init()}
function pause(){if(mode!=='play')return;mode='pause';input.hold=false;show('Paused','The sun is holding still for you.','Resume')}
function over(){
  mode='over';overAt=performance.now();const d=Math.floor(S.dist),rec=d>best();if(rec)store.set(bestKey(),d);
  const tip=S.arcs<S.dist/250?TIPS.late:S.motes<S.dist/60?TIPS.mote:TIPS.cloud;
  show(rec?'New best: '+d.toLocaleString()+' m':'Night caught you at '+d.toLocaleString()+' m',`${S.arcs} clean arc${S.arcs===1?'':'s'}, ${S.motes} motes${rec?'':', best '+best().toLocaleString()+' m'}${kind==='daily'?' today':''}. ${tip}`,'Play again');
}
let overAt=0;
// The menu plays itself with the same physics
function autopilot(){
  if(S.hook>=0){const g=Sim.gate(S.seed,S.hook);input.hold=Math.atan2(g.z-S.p[2],g.y-S.p[1])*57.3<36}else input.hold=S.v[1]<3&&Sim.target(S)>=0;
  S.light=.8+.2*Math.sin(S.t*.05);S.t=Math.min(S.t,400);
}
function loop(now){
  requestAnimationFrame(loop);const ms=now-last;last=now;if(document.hidden)return;
  const dt=Math.min(.05,Math.max(0,ms/1000)),live=mode==='play';
  if(live){let s=(keys.ArrowRight||keys.KeyD?1:0)-(keys.ArrowLeft||keys.KeyA?1:0);if(!s)s=ptr?.touch?Math.max(-1,Math.min(1,(ptr.x-ptr.x0)/70)):mouseX;input.steer=s;input.hold=!!(ptr||keys.Space||keys.ArrowUp||keys.KeyW)&&!input.block}
  if(live||demo&&mode==='menu'){
    acc+=dt;const ev=[];while(acc>=Sim.DT){acc-=Sim.DT;if(demo){input.steer=0;autopilot()}Sim.step(S,input,ev);if(ev.some(e=>e.k==='cloud'))input.block=live}
    for(const e of ev){V.event(e,S);if(!live)continue;Sound.event(e);
      if(e.k==='arc')say(e.n>1?'Clean arc ×'+e.n:'Clean arc');if(e.k==='over')over()}
  }
  V.frame(S,mode==='pause'?0:dt,input,mode!=='over');if(ms<200)V.adapt(ms);
  Sound.tick(Math.hypot(...S.v),S.light,mode==='play');
  if(callT>0&&(callT-=dt)<=0)$('call').classList.remove('on');
  const d=Math.floor(S.dist);if(d!==shown){shown=d;$('dist').textContent=d.toLocaleString()+' m'}
  $('bar').firstElementChild.style.transform=`scaleX(${S.light})`;
}
const act=()=>{if(mode==='pause')resume();else if(mode==='menu')begin('free');else if(mode==='over'&&performance.now()-overAt>500)begin(kind)};
addEventListener('pointerdown',e=>{if(e.target.closest('button')||!e.isPrimary||e.button)return;e.preventDefault();if(mode!=='play')return;input.block=false;ptr={id:e.pointerId,touch:e.pointerType!=='mouse',x0:e.clientX,x:e.clientX}});
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){const m=(e.clientX/innerWidth*2-1)*1.5;mouseX=Math.abs(m)<.12?0:Math.max(-1,Math.min(1,m))}if(ptr&&ptr.id===e.pointerId)ptr.x=e.clientX});
for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{if(ptr&&ptr.id===e.pointerId)ptr=null});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{
  if(e.repeat)return;const onBtn=e.target.closest?.('button');
  if(e.code==='Escape'||e.code==='KeyP'){mode==='pause'?resume():pause();return}
  if(e.code==='KeyM'){$('mute').click();return}
  if(['Space','ArrowUp','ArrowLeft','ArrowRight'].includes(e.code)&&!(onBtn&&e.code==='Space'))e.preventDefault();
  if(mode!=='play'){if(!onBtn&&(e.code==='Space'||e.code==='Enter'))act();return}
  input.block=false;keys[e.code]=true;
});
addEventListener('keyup',e=>{keys[e.code]=false});
addEventListener('blur',()=>{keys={};ptr=null;pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
$('play').onclick=e=>{e.currentTarget.blur();act()};$('daily').onclick=e=>{e.currentTarget.blur();begin('daily')};
$('pause').onclick=e=>{e.currentTarget.blur();pause()};$('mute').onclick=e=>{e.currentTarget.blur();muted=!muted;store.set('otn-mute',muted?'1':'0');Sound.mute(muted);hud()};
function start(d){
  try{V=Render($('c'))}catch(err){console.error(err);$('msg').textContent='This game needs WebGL 2, which this browser has turned off or does not support.';return}
  addEventListener('resize',V.size);Sound.mute(muted);
  if(d?.S?.p){S=d.S;kind=d.kind;demo=false;if(S.over){mode='over';show('Night caught you at '+Math.floor(S.dist).toLocaleString()+' m','Ready for another run?','Play again')}else{mode='pause';show('Paused','The sun is holding still for you.','Resume')}}
  else{S=Sim.create(20);show('Outrun the Night',INTRO,'Play')}
  $('play').disabled=$('daily').disabled=false;requestAnimationFrame(t=>{last=t;loop(t)});
}
const hot=window.claude?.hot;hot?.snapshot?.(()=>demo?{}:{S,kind});
hot?.ready?hot.ready(start):start(hot?.data??{});
}
