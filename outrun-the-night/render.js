// Draws a Sim state with three.js. All stone, sky and cloud detail is computed in shaders, so it stays sharp at any resolution.
const Render=canvas=>{
const T3=THREE,V=(x=0,y=0,z=0)=>new T3.Vector3(x,y,z),lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const R=new T3.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
R.shadowMap.enabled=true;R.shadowMap.type=T3.PCFSoftShadowMap;R.toneMapping=T3.NoToneMapping;R.info.autoReset=false;
const scene=new T3.Scene(),cam=new T3.PerspectiveCamera(62,1,.3,1500);
const U={uL:{value:1},uT:{value:0},uSun:{value:V(0,.3,-1)},uP:{value:V()}};

const NOISE=`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
const SKY=`
uniform float uL,uT;uniform vec3 uSun,uP;
vec3 three(vec3 n,vec3 d,vec3 g){return uL>.5?mix(d,g,uL*2.-1.):mix(n,d,uL*2.);}
vec3 skyCol(vec3 d){
  float h=max(d.y,0.),s=max(dot(d,normalize(uSun)),0.),w=.35+.65*pow(s*.5+.5,2.);
  vec3 zen=three(vec3(.006,.011,.035),vec3(.07,.045,.17),vec3(.10,.20,.42));
  vec3 mid=three(vec3(.012,.025,.07),vec3(.38,.10,.20),vec3(.62,.38,.36));
  vec3 hor=three(vec3(.03,.045,.10),vec3(1.05,.27,.10),vec3(1.25,.68,.30));
  vec3 c=mix(hor*w+mid*(1.-w)*.6,mid,smoothstep(0.,.22,h));c=mix(c,zen,smoothstep(.12,.75,h));
  return c+three(vec3(.02,.02,.05),vec3(1.1,.3,.08),vec3(1.1,.62,.22))*(pow(s,8.)*.24+pow(s,60.)*.5);
}`;
const FOGV='varying vec3 vW;',FOG=`{vec3 vd=vW-cameraPosition;float fd=length(vd);vec3 dd=vd/fd;dd.y=abs(dd.y)*.35;
  float f=1.-exp(-pow(fd*.0031,1.6));vec3 mist=three(vec3(.02,.028,.065),vec3(.50,.19,.19),vec3(.60,.43,.42));gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,smoothstep(20.+7.*fbm(vW.xz*.09+vW.y*.05+uT*.05),-3.,vW.y));gl_FragColor.rgb=mix(gl_FragColor.rgb,skyCol(normalize(dd))*.92,clamp(f,0.,1.));}`;
const shader=(vs,fs,o={})=>new T3.ShaderMaterial({uniforms:{...U,...o.u},vertexShader:vs,fragmentShader:fs,...o.p});

// Sky dome: gradient, sun disc, streaked high cloud, stars
const sky=new T3.Mesh(new T3.SphereGeometry(1200,48,32),shader('varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
`varying vec3 vD;${NOISE}${SKY}void main(){vec3 d=normalize(vD),c=skyCol(d);float s=dot(d,normalize(uSun));
  float cl=d.y>0.?fbm(d.xz/(d.y+.12)*vec2(.9,2.6)+uT*.006):0.;cl=smoothstep(.5,.85,cl)*smoothstep(.02,.2,d.y);
  c=mix(c,skyCol(normalize(vec3(d.x,.03,d.z)))*1.15,cl*.6);
  vec2 g=vec2(atan(d.x,-d.z)*90.,d.y*110.);vec2 id=floor(g);float r=h21(id);vec2 o=vec2(h21(id+7.),h21(id+13.))*.6+.2;
  float st=step(.93,r)*smoothstep(.13,.0,length(fract(g)-o))*(.6+.4*sin(uT*3.+r*90.));c+=st*(1.-smoothstep(.1,.6,uL))*smoothstep(.02,.2,d.y)*(1.-cl)*vec3(1.2,1.3,1.6);
  float disc=smoothstep(.99905,.99935,s);vec3 sc=three(vec3(2.4,.45,.15),vec3(7.,2.2,.6),vec3(9.,6.,3.));c=mix(c,sc,disc*(1.-cl*.5));
  gl_FragColor=vec4(c,1.);}`,{p:{side:T3.BackSide,depthWrite:false}}));sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky);

// Cloud sea: displaced surface, lit per pixel by the low sun
const seaH='float sea(vec2 p){float a=fbm(p*.021+uT*.012);return (a-.5)*17.+(fbm(p*.075-uT*.03)-.5)*5.;}';
const seaG=new T3.PlaneGeometry(1500,1100,210,170);seaG.rotateX(-Math.PI/2);
const sea=new T3.Mesh(seaG,shader(`${FOGV}${NOISE}uniform float uT;${seaH}void main(){vec4 w=modelMatrix*vec4(position,1.);w.y+=sea(w.xz);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
`${FOGV}${NOISE}${SKY}${seaH}void main(){float e=1.2,h=sea(vW.xz);vec3 n=normalize(vec3(h-sea(vW.xz+vec2(e,0.)),e*.7,h-sea(vW.xz+vec2(0.,e))));
  vec3 L=normalize(uSun),v=normalize(vW-cameraPosition);float d=max(dot(n,L)*.6+.4,0.),rim=pow(max(dot(v,L),0.),5.);float k=smoothstep(-7.,7.,h);
  vec3 lit=three(vec3(.05,.07,.15),vec3(1.05,.36,.22),vec3(1.2,.82,.55)),sh=three(vec3(.008,.012,.035),vec3(.13,.055,.16),vec3(.30,.22,.34));
  vec3 c=mix(sh,lit,d*(.25+.75*k))+lit*rim*k*.5;gl_FragColor=vec4(c,1.);
  float f=1.-exp(-pow(length(vW-cameraPosition)*.0024,2.));vec3 dd=normalize(vec3(v.x,.015,v.z));gl_FragColor.rgb=mix(gl_FragColor.rgb,skyCol(dd)*.92,f);}`));
sea.position.y=-5;sea.frustumCulled=false;scene.add(sea);

// Lights
const sun=new T3.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:1,far:420});sun.shadow.bias=-.0006;sun.shadow.normalBias=.25;
const hemi=new T3.HemisphereLight(0xffffff,0xffffff,1);scene.add(sun,sun.target,hemi);

// Physically based materials, with procedural masonry, lit windows and sky-matched haze patched in
function stone(color,mode){
  const m=new T3.MeshStandardMaterial({color,roughness:.88,metalness:mode===2?.55:0});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;varying vec3 vN;varying vec3 vI;')
      .replace('#include <project_vertex>',`#include <project_vertex>
      vec4 wp=vec4(transformed,1.);vec3 wn=objectNormal;vI=vec3(0.);
      #ifdef USE_INSTANCING
      wp=instanceMatrix*wp;wn=mat3(instanceMatrix)*wn;vI=instanceMatrix[3].xyz;
      #endif
      vW=(modelMatrix*wp).xyz;vN=normalize(mat3(modelMatrix)*wn);`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vW;varying vec3 vN;varying vec3 vI;${NOISE}${SKY}
      vec2 wallUV(){vec3 a=abs(vN);return a.y>.7?vW.xz:(a.x>a.z?vW.zy:vW.xy);}
      float seam(vec2 p,out vec2 id){p/=vec2(1.7,.8);p.x+=.5*mod(floor(p.y),2.);id=floor(p);vec2 f=fract(p),w=fwidth(p)*1.2+.035;vec2 e=smoothstep(vec2(0.),w,f)*smoothstep(vec2(0.),w,1.-f);return mix(1.,e.x*e.y,clamp(1.-max(fwidth(p.x),fwidth(p.y))*1.6,0.,1.));}`)
    .replace('#include <color_fragment>',`#include <color_fragment>
      vec2 q=wallUV(),bid;float se=seam(q,bid);float grime=fbm(q*.16+vI.xz*.1),fine=fbm(q*1.9);float glow=0.;
      ${mode===1?`diffuseColor.rgb*=(.72+.38*se)*(.82+.28*h21(bid))*(.62+.55*grime)*(.86+.28*fine);
      if(abs(vN.y)<.5){vec2 c=vec2(4.2,6.4),g=q/c,i=floor(g),f=(fract(g)-.5)*c;float r=h21(i+floor(vI.xz));
        float aw=.012*length(vW-cameraPosition)/10.+.03,arch=max(abs(f.x)-.62,f.y>.55?length(vec2(f.x,f.y-.55))-.62:-f.y-1.25);
        if(r>.45){float fr=1.-smoothstep(.0,aw,abs(arch-.16)-.13);diffuseColor.rgb*=1.+fr*.35;float w=1.-smoothstep(-aw,aw,arch);
          float bar=smoothstep(.03,.07,abs(f.x))*smoothstep(.03,.07,abs(f.y+.25));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.018,.03),w);
          glow=w*bar*step(.62,r)*smoothstep(.95,.35,uL+r*.35-.2);}}`:`diffuseColor.rgb*=.8+.35*fine;`}`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor-.25*(1.-se)+.15*fine,.2,1.);')
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(2.6,1.15,.35)*glow;')
    .replace('#include <dithering_fragment>',`${FOG}\n#include <dithering_fragment>`);
  };return m;
}
const inst=(geo,mat,n,cast=true)=>{const m=new T3.InstancedMesh(geo,mat,n);m.frustumCulled=false;m.castShadow=cast;m.receiveShadow=cast;m.count=0;scene.add(m);return m};
const dum=new T3.Object3D,put=(m,x,y,z,sx,sy,sz,ry=0)=>{dum.position.set(x,y,z);dum.rotation.set(0,ry,0);dum.scale.set(sx,sy,sz);dum.updateMatrix();m.setMatrixAt(m.count++,dum.matrix)};
const Y=V(0,1,0),stick=(m,a,b,r)=>{const d=b.clone().sub(a),l=d.length();dum.position.copy(a).addScaledVector(d,.5);dum.quaternion.setFromUnitVectors(Y,d.divideScalar(l||1));dum.scale.set(r,l,r);dum.updateMatrix();m.setMatrixAt(m.count++,dum.matrix);dum.rotation.set(0,0,0)};
const sand=stone(0xc98f68,1),pale=stone(0xe2b58c,0),roof=stone(0x9c4a3c,0),brass=stone(0xb98a45,2);
const cyl=new T3.CylinderGeometry(1,1,1,8),dome=new T3.SphereGeometry(1,28,14,0,Math.PI*2,0,Math.PI/2);
const box=inst(new T3.BoxGeometry(1,1,1),sand,420),trim=inst(new T3.BoxGeometry(1,1,1),pale,900),cone=inst(new T3.ConeGeometry(1,1,4,1).rotateY(Math.PI/4),roof,160),domes=inst(dome,brass,160),poles=inst(cyl,brass,400);

// Lanterns, motes, crystals, shards
const glowMat=(c,k)=>new T3.MeshBasicMaterial({color:new T3.Color(c).multiplyScalar(k),fog:false});
const lamp=inst(new T3.SphereGeometry(.85,20,14),glowMat(0xffb04a,3.2),16,false),lampUsed=inst(new T3.SphereGeometry(.85,20,14),glowMat(0xff7a3a,.9),16,false);
const moteM=inst(new T3.IcosahedronGeometry(.36,1),glowMat(0xffb638,1.9),80,false);
const cryMat=new T3.MeshPhysicalMaterial({color:0x2b1b52,emissive:0x5a2fd0,emissiveIntensity:.55,roughness:.12,metalness:.1,clearcoat:1,flatShading:true});
const cry=inst(new T3.IcosahedronGeometry(1,0),cryMat,16),shard=inst(new T3.TetrahedronGeometry(1,0),cryMat,90,false);
const ring=new T3.Mesh(new T3.TorusGeometry(2.1,.09,8,48),glowMat(0xfff0c8,2));scene.add(ring);

// Points: sparks and passing air
const PN=500,pp=new Float32Array(PN*3),pa=new Float32Array(PN),spk=Array.from({length:PN},()=>({l:0,p:[0,0,0],v:[0,0,0]}));let si=0;
const pg=new T3.BufferGeometry();pg.setAttribute('position',new T3.BufferAttribute(pp,3));pg.setAttribute('a',new T3.BufferAttribute(pa,1));
const pts=new T3.Points(pg,shader('attribute float a;varying float va;void main(){va=a;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=a*260./max(1.,-m.z)*.55;gl_Position=projectionMatrix*m;}','varying float va;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(2.6,1.5,.6)*va,smoothstep(.5,0.,d));}',{p:{transparent:true,depthWrite:false,blending:T3.AdditiveBlending}}));pts.frustumCulled=false;scene.add(pts);
const spark=(p,n,sp,base=[0,0,0])=>{for(let i=0;i<n;i++){const s=spk[si=(si+1)%PN];s.l=1;s.p=[...p];s.v=base.map(b=>b+(Math.random()-.5)*2*sp)}};
const AIR=70,air=inst(cyl,new T3.MeshBasicMaterial({color:0xfff0d8,transparent:true,opacity:.22,depthWrite:false}),AIR,false),airP=Array.from({length:AIR},()=>[0,0,1e9]);

// The traveller, and a cape that is a real cloth simulation
const hero=new T3.Group,skin=new T3.MeshStandardMaterial({color:0x2c2140,roughness:.8}),gold=new T3.MeshStandardMaterial({color:0xe0a94f,roughness:.35,metalness:.6}),red=new T3.MeshStandardMaterial({color:0xd8322a,roughness:.7,side:T3.DoubleSide,emissive:0x5a0c08,emissiveIntensity:.6});
const part=(g,m,x,y,z,to=hero)=>{const o=new T3.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;to.add(o);return o};
part(new T3.CapsuleGeometry(.36,.62,6,14),skin,0,0,0);part(new T3.TorusGeometry(.37,.06,8,20).rotateX(Math.PI/2),gold,0,-.3,0);
part(new T3.SphereGeometry(.34,20,16),red,0,.82,.03);part(new T3.ConeGeometry(.27,.5,16),red,0,1.02,.2).rotation.x=1.1;part(new T3.TorusGeometry(.33,.09,8,20).rotateX(Math.PI/2),red,0,.55,0);
const limb=(x,y,l,m)=>{const g=new T3.Group;g.position.set(x,y,0);part(new T3.CapsuleGeometry(.11,l,4,10),m,0,-l/2,0,g);part(new T3.SphereGeometry(.14,12,10),gold,0,-l-.05,0,g);hero.add(g);return g};
const armL=limb(-.42,.42,.6,skin),armR=limb(.42,.42,.6,skin),legL=limb(-.18,-.5,.72,skin),legR=limb(.18,-.5,.72,skin);
scene.add(hero);
const CW=8,CH=13,SPX=.17,SPY=.25,cl=Array.from({length:CW*CH},(_,i)=>{const x=(i%CW-(CW-1)/2)*SPX,y=-Math.floor(i/CW)*SPY;return{p:V(x,y+.5,.4),o:V(x,y+.5,.4)}});
const cg=new T3.PlaneGeometry(1,1,CW-1,CH-1),cape=new T3.Mesh(cg,red);cape.castShadow=true;cape.frustumCulled=false;scene.add(cape);
const tmp=V(),tq=new T3.Quaternion;
function cloth(dt,vel,t){
  const n=Math.max(1,Math.min(4,Math.ceil(dt/.009))),h=Math.min(dt/n,.012),q=hero.quaternion;
  for(let s=0;s<n;s++){
    for(let i=0;i<cl.length;i++){const c=cl[i],r=i/CW|0;if(!r)continue;const gust=Math.sin(t*13+r*.9+i*.35)*(3+vel.length()*.22);
      tmp.copy(c.p).sub(c.o).multiplyScalar(.965);c.o.copy(c.p);c.p.add(tmp);c.p.x+=(-vel.x+gust)*h*h;c.p.y+=(-vel.y-22+gust*.6)*h*h;c.p.z+=-vel.z*.9*h*h}
    for(let i=0;i<CW;i++){tmp.set((i/(CW-1)-.5)*.85,.5,.3-Math.abs(i/(CW-1)-.5)*.35).applyQuaternion(q);cl[i].p.copy(tmp);cl[i].o.copy(tmp)}
    for(let k=0;k<6;k++)for(let i=0;i<cl.length;i++){const x=i%CW,y=i/CW|0,w=1+y*.05;if(x<CW-1)link(i,i+1,SPX*w);if(y<CH-1)link(i,i+CW,SPY);if(x<CW-1&&y<CH-1)link(i,i+CW+1,Math.hypot(SPX*w,SPY))}
    for(const c of cl){const d=c.p.length();if(d<.45)c.p.multiplyScalar(.45/(d||1))}
  }
  const a=cg.attributes.position;cl.forEach((c,i)=>a.setXYZ(i,c.p.x,c.p.y,c.p.z));a.needsUpdate=true;cg.computeVertexNormals();
}
function link(i,j,L){const a=cl[i].p,b=cl[j].p,dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-6,wa=i<CW?0:1,wb=j<CW?0:1;if(!wa&&!wb)return;const k=(d-L)/d/(wa+wb);a.x+=dx*k*wa;a.y+=dy*k*wa;a.z+=dz*k*wa;b.x-=dx*k*wb;b.y-=dy*k*wb;b.z-=dz*k*wb}
const rope=new T3.Mesh(cyl,glowMat(0xffe2a8,1.5));rope.visible=false;rope.frustumCulled=false;scene.add(rope);

// --- Post: bloom, sun shafts, filmic tone curve, vignette ---
const half={type:T3.HalfFloatType,minFilter:T3.LinearFilter,magFilter:T3.LinearFilter,depthBuffer:false};
const main=new T3.WebGLRenderTarget(4,4,{...half,depthBuffer:true,samples:4}),b1=[0,1].map(()=>new T3.WebGLRenderTarget(4,4,half)),b2=[0,1].map(()=>new T3.WebGLRenderTarget(4,4,half)),rays=[0,1].map(()=>new T3.WebGLRenderTarget(4,4,half));
const quad=new T3.Mesh(new T3.PlaneGeometry(2,2)),qs=new T3.Scene,qc=new T3.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;qs.add(quad);
const pass=(fs,u)=>new T3.ShaderMaterial({uniforms:u,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 v;'+fs,depthTest:false,depthWrite:false});
const bright=pass('uniform sampler2D t;void main(){vec3 c=min(texture2D(t,v).rgb,vec3(8.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.95,2.2,l),1.);}',{t:{value:null}});
const blur=pass('uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.231).rgb+texture2D(t,v-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}',{t:{value:null},d:{value:new T3.Vector2}});
const ray=pass('uniform sampler2D t;uniform vec2 s;uniform float ar;float n(vec2 p){return fract(52.98*fract(dot(p,vec2(.0671,.00584))));}void main(){vec2 d=(s-v)/28.*.9,p=v+d*n(gl_FragCoord.xy);vec3 c=vec3(0.);float w=1.;for(int i=0;i<28;i++){vec2 q=(p-s)*vec2(ar,1.);c+=texture2D(t,p).rgb*w*smoothstep(.34,.04,length(q));w*=.955;p+=d;}gl_FragColor=vec4(c/16.,1.);}',{t:{value:null},s:{value:new T3.Vector2},ar:{value:1}});
const comp=pass(`uniform sampler2D t,a,b,r;uniform float k,hurt,uT,uL;uniform vec2 px;
  vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec2 o=(v-.5);float e=dot(o,o);vec2 ca=o*e*.012*k;vec3 c=vec3(texture2D(t,v+ca).r,texture2D(t,v).g,texture2D(t,v-ca).b);
  c+=texture2D(a,v).rgb*.32+texture2D(b,v).rgb*.42+texture2D(r,v).rgb*.55;c*=mix(1.5,.92,smoothstep(.0,.6,uL));c*=1.-e*.75;c=aces(c);c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(.75,.55,.95),hurt*.55);
  c=pow(c,vec3(1./2.2));c+=(fract(sin(dot(v+fract(uT),vec2(12.99,78.23)))*43758.5)-.5)/170.;gl_FragColor=vec4(c,1.);}`,{t:{value:main.texture},a:{value:null},b:{value:null},r:{value:rays[0].texture},k:{value:0},hurt:{value:0},uT:U.uT,uL:U.uL,px:{value:new T3.Vector2}});
const draw=(m,to)=>{quad.material=m;R.setRenderTarget(to);R.render(qs,qc)};
function gauss(p,w,h){for(let i=0;i<2;i++){blur.uniforms.t.value=p[0].texture;blur.uniforms.d.value.set((1+i)/w,0);draw(blur,p[1]);blur.uniforms.t.value=p[1].texture;blur.uniforms.d.value.set(0,(1+i)/h);draw(blur,p[0])}}

// --- Sizing, with resolution that adapts to the device ---
let W=1,H=1,q=1,slow=0,fast=0;const maxQ=()=>Math.min(devicePixelRatio||1,2);
function size(){W=innerWidth;H=innerHeight;cam.aspect=W/H;cam.updateProjectionMatrix();R.setPixelRatio(q);R.setSize(W,H,false);const w=W*q|0,h=H*q|0;main.setSize(w,h);b1.forEach(t=>t.setSize(w>>1,h>>1));b2.forEach(t=>t.setSize(w>>3,h>>3));rays.forEach(t=>t.setSize(w>>2,h>>2))}
q=maxQ();
function adapt(ms){if(ms>24){slow++;fast=0}else if(ms<14){fast++;slow=Math.max(0,slow-1)}
  if(slow>40&&q>.6){q=Math.max(.6,q*.82);slow=fast=0;size()}else if(fast>600&&q<maxQ()){q=Math.min(maxQ(),q*1.12);fast=0;size()}}

// --- World around the player ---
let builtFor='';
function build(S){
  const n=Sim.nearGate(S),key=S.seed+':'+n;if(key===builtFor)return;builtFor=key;
  const A=[box,trim,cone,domes,poles];A.forEach(m=>m.count=0);
  const tower=(x,z,w,d,top,kind,hr)=>{
    const lo=-30;put(box,x,(top+lo)/2,z,w*2,top-lo,d*2);
    for(const f of [.45,.72,1])put(trim,x,lerp(8,top,f),z,w*2+.9,.9,d*2+.9);
    if(hr)for(const s of [-1,1])for(const u of [-1,1])put(trim,x+s*w,(top+lo)/2,z+u*d,.8,top-lo,.8);
    if(kind===0){put(box,x,top+4,z,w*1.4,8,d*1.4);put(trim,x,top+8,z,w*1.6,.7,d*1.6);put(cone,x,top+8.3+w,z,w*1.15,w*2,d*1.15)}
    else if(kind===1){put(poles,x,top+1.6,z,w*.82,3.2,w*.82);put(domes,x,top+3.2,z,w*.95,w*1.05,w*.95);put(poles,x,top+3.2+w*1.3,z,.12,w*.8,.12)}
    else{for(const s of [-1,1])for(const u of [-1,1])put(trim,x+s*w*.7,top+3,z+u*d*.7,1.1,6,1.1);put(trim,x,top+6.3,z,w*1.9,.8,d*1.9);put(cone,x,top+6.7+w*.6,z,w*1.3,w*1.2,d*1.3)}
  };
  for(let i=Math.max(0,n-1);i<n+10;i++){
    const g=Sim.gate(S.seed,i),r=k=>Sim.hash(S.seed,i,k);
    g.towers.forEach(t=>tower(t.x,t.z,t.w,t.d,t.top,t.kind,true));
    const L=V(g.x,g.y,g.z);g.towers.forEach(t=>stick(poles,V(t.x,t.top-2,t.z),V(L.x,L.y+1.3,L.z),.07));
    put(poles,g.x,g.y+1.05,g.z,.55,.35,.55);put(poles,g.x,g.y-.95,g.z,.45,.25,.45);
    for(const s of [-1,1])for(let k=0;k<2;k++){const w=5+r(40+k+s)*7;tower(g.cx+s*(58+k*52+r(44+k+s)*30),g.z+(r(48+k+s)-.5)*30,w,w,18+r(52+k+s)*70*(1-k*.2),Math.floor(r(56+k+s)*3),false)}
  }
  A.forEach(m=>m.instanceMatrix.needsUpdate=true);
}

const calm=matchMedia('(prefers-reduced-motion: reduce)'),col=(m,L)=>{const c=L>.5?m[1].clone().lerp(m[2],L*2-1):m[0].clone().lerp(m[1],L*2);return c};
const C=(...h)=>h.map(x=>new T3.Color(x)),sunC=C(0x3a4a86,0xff6a38,0xffc27a),hs=C(0x18244f,0x7a4a86,0x8fa3c9),hg=C(0x0a0d20,0x8a3a34,0xc08a6a);
let eye=V(0,52,12),look=V(),roll=0,Ls=1,hurt=0,throwT=1,lastHook=-1,first=true,shards=[],side=0;const sunDir=V();
function event(e,S){
  if(e.k==='mote')spark(e.p,9,5,S.v.map(x=>x*.7));
  if(e.k==='arc')spark(S.p,26,8,S.v.map(x=>x*.8));
  if(e.k==='cloud'){hurt=.8;spark(e.p,50,16,[0,14,-20])}
  if(e.k==='wall'){hurt=.8;spark(e.p,24,9)}
  if(e.k==='crystal'){hurt=1;for(let i=0;i<26;i++)shards.push({p:e.p.map(x=>x+(Math.random()-.5)*3),v:e.v.map(x=>x*.7+(Math.random()-.5)*26),r:[Math.random()*6,Math.random()*6],w:(Math.random()-.5)*16,s:.25+Math.random()*.7,l:3})}
}
function reset(){builtFor='';Ls=1;shards=[];hurt=0;eye.set(0,54,13);airP.forEach(a=>a[2]=1e9)}
function frame(S,dt,input,live){
  const p=V(...S.p),v=V(...S.v),sp=v.length(),t=U.uT.value+=dt,n0=first&&(Ls=S.light,first=false),n=Sim.nearGate(S);build(S);
  Ls+=(S.light-Ls)*(1-Math.exp(-dt*3));U.uL.value=Ls;U.uP.value.copy(p);hurt=Math.max(0,hurt-dt*1.8);

  sunDir.set(.06,-.035+.30*Ls,-1).normalize();U.uSun.value.copy(sunDir);
  const night=Ls<.12?1-Ls/.12:0;sun.color.copy(col(sunC,Ls));sun.intensity=lerp(1.1,4.2,Math.min(1,Ls*1.6));hemi.color.copy(col(hs,Ls));hemi.groundColor.copy(col(hg,Ls));hemi.intensity=lerp(1.1,1.7,Ls);
  const sd=night>.5?V(-.4,.6,-.5).normalize():V(sunDir.x-.35,Math.max(.22,sunDir.y),-1).normalize();
  const snap=x=>Math.round(x/2)*2;sun.target.position.set(snap(p.x),snap(p.y-8),snap(p.z-32));sun.position.copy(sun.target.position).addScaledVector(sd,200);

  // Traveller
  const ax=input.steer||0;side+=(ax-side)*(1-Math.exp(-dt*7));hero.position.copy(p);
  let up=V(0,1,0),fwd=V(v.x*.6,v.y*.55,Math.min(v.z,-4)).normalize(),g=S.hook>=0?Sim.gate(S.seed,S.hook):null,anchor=g&&V(g.x,g.y,g.z);
  if(anchor)up=anchor.clone().sub(p).normalize();else up=V(side*.5,1,-.75-Math.min(0,v.y)*.012).normalize();
  const zz=fwd.clone().negate(),xx=V().crossVectors(up,zz).normalize();zz.crossVectors(xx,up);tq.setFromRotationMatrix(new T3.Matrix4().makeBasis(xx,up,zz));hero.quaternion.slerp(tq,1-Math.exp(-dt*11));
  const kick=clamp(v.y/30,-1,1);if(anchor){armR.rotation.set(Math.PI,0,-.12);armL.rotation.set(Math.PI*.93,0,.25);legL.rotation.x=-.5-kick*.7;legR.rotation.x=-.2-kick*.5}
  else{armL.rotation.set(-.5+Math.sin(t*5)*.12,0,-1.35);armR.rotation.set(-.5+Math.cos(t*5)*.12,0,1.35);legL.rotation.x=.35+Math.sin(t*6)*.25;legR.rotation.x=.35-Math.sin(t*6)*.25}
  hero.updateMatrixWorld();if(dt>0)cloth(dt,v,t);cape.position.copy(p);

  // Rope flies out, then holds taut
  if(S.hook!==lastHook){throwT=S.hook>=0?0:1;lastHook=S.hook}throwT=Math.min(1,throwT+dt*11);rope.visible=!!anchor;
  if(anchor){const hand=V(.4,1.1,0).applyQuaternion(hero.quaternion).add(p),end=hand.clone().lerp(anchor,throwT),d=end.clone().sub(hand),l=d.length()||.01;rope.position.copy(hand).addScaledVector(d,.5);rope.quaternion.setFromUnitVectors(Y,d.divideScalar(l));rope.scale.set(.05,l,.05)}
  const ti=S.hook>=0?S.hook:Sim.target(S);ring.visible=ti>=0&&live;if(ring.visible){const k=Sim.gate(S.seed,ti);ring.position.set(k.x,k.y,k.z);ring.quaternion.copy(cam.quaternion);ring.scale.setScalar(S.hook>=0?.75:1.15+Math.sin(t*7)*.15)}

  // Small things
  for(const m of [lamp,lampUsed,moteM,cry,shard,air])m.count=0;
  for(let i=Math.max(0,n-1);i<n+9;i++){const k=Sim.gate(S.seed,i);put(k.z>p.z?lampUsed:lamp,k.x,k.y,k.z,1,1.15,1);
    if(i<n+6)Sim.motes(S.seed,i).forEach((m,j)=>{if(!S.got[i+'.'+j]){const s=1+Math.sin(t*4+j)*.15;put(moteM,m.x,m.y+Math.sin(t*2+j+i)*.3,m.z,s,s,s,t*2)}});
    const c=Sim.crystal(S.seed,i);if(c&&!S.broke[i])put(cry,c.x,c.y+Math.sin(t+i)*.5,c.z,c.r*.8,c.r*1.35,c.r*.8,t*.5+i)}
  shards=shards.filter(s=>(s.l-=dt)>0);for(const s of shards.slice(-90)){s.v[1]-=22*dt;s.p=s.p.map((x,k)=>x+s.v[k]*dt);s.r[0]+=s.w*dt;s.r[1]+=s.w*.7*dt;dum.position.set(...s.p);dum.rotation.set(s.r[0],s.r[1],0);dum.scale.setScalar(s.s*Math.min(1,s.l));dum.updateMatrix();shard.setMatrixAt(shard.count++,dum.matrix)}
  if(sp>32&&live&&!calm.matches){const vd=v.clone().normalize();for(const a of airP){if(a[2]>p.z+14||a[2]<p.z-130){a[0]=p.x+(Math.random()-.5)*60;a[1]=p.y+(Math.random()-.5)*44;a[2]=p.z-30-Math.random()*90;if(Math.hypot(a[0]-p.x,a[1]-p.y)<6)a[1]+=11}const s=V(...a);stick(air,s,s.clone().addScaledVector(vd,(sp-32)*.16+.2),.025)}}
  for(const m of [lamp,lampUsed,moteM,cry,shard,air])m.instanceMatrix.needsUpdate=true;
  spk.forEach((s,i)=>{if(s.l>0){s.l-=dt*1.5;s.v[1]-=9*dt;for(let k=0;k<3;k++)s.p[k]+=s.v[k]*dt}pp.set(s.p,i*3);pa[i]=Math.max(0,s.l)});pg.attributes.position.needsUpdate=pg.attributes.a.needsUpdate=true;

  // Camera: a loose chase that leans into the swing
  const tall=clamp(1.25-W/H*.35,.55,1.0),back=8.6+tall*3.2+sp*.035,k=1-Math.exp(-dt*9);
  const want=V(p.x-v.x*.10,Math.max(9,p.y+3.1-v.y*.05),p.z+back);eye.x+=(want.x-eye.x)*k;eye.y+=(want.y-eye.y)*k;eye.z=want.z;
  look.set(p.x+v.x*.18,p.y+1.2+v.y*.10,p.z-22);cam.position.copy(eye);if(hurt>.3&&!calm.matches){cam.position.x+=Math.sin(t*71)*hurt*.25;cam.position.y+=Math.sin(t*83)*hurt*.25}
  const rl=calm.matches?0:clamp(-v.x*.008,-.2,.2);roll+=(rl-roll)*(1-Math.exp(-dt*4));cam.up.set(Math.sin(-roll),Math.cos(roll),0);cam.lookAt(look);
  const fov=(W<H?74:60)+(calm.matches?0:clamp((sp-28)*.35,0,14));cam.fov+=(fov-cam.fov)*(1-Math.exp(-dt*4));cam.updateProjectionMatrix();cam.updateMatrixWorld();
  sky.position.copy(cam.position);sea.position.x=Math.round(p.x/7.2)*7.2;sea.position.z=Math.round((p.z-430)/6.5)*6.5;

  R.info.reset();R.setRenderTarget(main);R.render(scene,cam);
  bright.uniforms.t.value=main.texture;draw(bright,b1[0]);const w=W*q,h=H*q;
  const s=cam.position.clone().addScaledVector(sunDir,900).project(cam);ray.uniforms.s.value.set(s.x*.5+.5,s.y*.5+.5);ray.uniforms.ar.value=W/H;ray.uniforms.t.value=b1[0].texture;draw(ray,rays[0]);gauss(rays,w/4,h/4);
  gauss(b1,w/2,h/2);blur.uniforms.t.value=b1[0].texture;blur.uniforms.d.value.set(2/w,2/h);draw(blur,b2[0]);gauss(b2,w/8,h/8);
  comp.uniforms.a.value=b1[0].texture;comp.uniforms.b.value=b2[0].texture;comp.uniforms.k.value=calm.matches?0:clamp((sp-30)/30,0,1);comp.uniforms.hurt.value=hurt;draw(comp,null);
}
size();return{frame,event,reset,size,adapt,info:R.info};
};
