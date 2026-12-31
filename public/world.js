/* Hollow Yard: 3D models, map themes and drawing. */
{
const {N,I,MAPS,layout,rng}=HYSim,OFF=3,R=Math.random,PI=Math.PI,clamp=HYSim.clamp,pick=a=>a[R()*a.length|0];
/* ================= THREE SETUP ================= */
const C=h=>new THREE.Color(h).convertSRGBToLinear();
const cv=document.getElementById('c');let rn;
try{rn=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'})}
catch(e){rn={shadowMap:{},render(){},setPixelRatio(){},setSize(){}};document.getElementById('no3d').hidden=false} // menus still work without 3D
rn.shadowMap.enabled=true;rn.outputEncoding=THREE.sRGBEncoding;rn.toneMapping=THREE.ACESFilmicToneMapping;rn.toneMappingExposure=1.2;
const scene=new THREE.Scene(),FOG=C(0x3d5c5c);scene.fog=new THREE.Fog(FOG,8,48);const sky=new THREE.Mesh(new THREE.SphereGeometry(90,24,16),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false,depthWrite:false}));sky.renderOrder=-9;scene.add(sky);sky.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(sky.geometry.attributes.position.count*3),3));
const cam=new THREE.PerspectiveCamera(65,1,.1,120);
const hemi=new THREE.HemisphereLight(0xa9d0ce,0x6a6048,1.5);scene.add(hemi,cam);
const moon=new THREE.DirectionalLight(0xe2f2ea,2.1);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);
Object.assign(moon.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:1,far:70});moon.shadow.bias=-.0012;scene.add(moon,moon.target);
const stain=new THREE.SpotLight(0xff1a08,2,11,.55,.6,1.2);scene.add(stain,stain.target);
const lamp=new THREE.PointLight(0xffe2b0,.5,9,1.5);scene.add(lamp);
/* picture sharpness follows the phone's speed: it drops when frames get slow and climbs back when there is room */
let Q=1,qMode='auto',ema=1/60,qT=0;const pr=()=>Math.min(devicePixelRatio||1,qMode==='high'?2:1.75)*Q;
function size(){rn.setPixelRatio(pr());rn.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
function quality(m){qMode=m;Q=m==='low'?.62:1;moon.castShadow=m!=='low';size()}
function pace(dt){if(qMode!=='auto'||dt>=.05)return;ema+=(dt-ema)*.04;if((qT+=dt)<1.2)return;qT=0;const o=Q;if(ema>1/42)Q=Math.max(.55,Q*.86);else if(ema<1/56&&Q<1)Q=Math.min(1,Q*1.06);if(o!==Q)size();else if(Q<=.56&&ema>1/28&&moon.castShadow)moon.castShadow=false}
addEventListener('resize',size);size();

function tex(w,h,f,rx=1,ry=1){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.encoding=THREE.sRGBEncoding;t.anisotropy=4;return t}
const speck=(g,w,h,n,cs,s)=>{for(let i=0;i<n;i++){g.fillStyle=pick(cs);g.globalAlpha=.15+R()*.4;const q=1+R()*s;g.fillRect(R()*w,R()*h,q,q)}g.globalAlpha=1};
const T={
 puff:tex(128,64,(g,w,h)=>{for(let i=0;i<9;i++){const x=24+R()*80,y=26+R()*12,r=14+R()*12,q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'#ffffff44');q.addColorStop(1,'#ffffff00');g.fillStyle=q;g.fillRect(0,0,w,h)}}),
 dot:tex(64,64,g=>{const q=g.createRadialGradient(32,32,20,32,32,32);q.addColorStop(0,'#fff');q.addColorStop(.35,'#ffffff55');q.addColorStop(1,'#fff0');g.fillStyle=q;g.fillRect(0,0,64,64)}),
 cloth:tex(64,64,(g,w,h)=>{g.fillStyle='#e6e6e6';g.fillRect(0,0,w,h);speck(g,w,h,900,['#fff','#b4b4b4','#cfcfcf'],2)},3,3),
 wood:tex(128,128,(g,w,h)=>{for(let i=0;i<4;i++){g.fillStyle=pick(['#b98d56','#a87c48','#c39a63']);g.fillRect(0,i*32,w,30);g.fillStyle='#3a2a18';g.fillRect(0,i*32+30,w,2)}speck(g,w,h,500,['#7a5830','#d8b680'],4)}),
 glow:tex(64,64,g=>{const q=g.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,'#fff');q.addColorStop(.3,'#fff8');q.addColorStop(1,'#fff0');g.fillStyle=q;g.fillRect(0,0,64,64)}),
 scratch:tex(64,64,g=>{g.strokeStyle='#fff';g.lineWidth=4;g.lineCap='round';for(let i=0;i<4;i++){g.beginPath();g.moveTo(10+i*13,8+R()*12);g.lineTo(14+i*12,58-R()*12);g.stroke()}})};
/* surface painters, used by the map themes below */
const grime=(g,w,h,c='#20281ccc')=>{const q=g.createLinearGradient(0,h*.65,0,h);q.addColorStop(0,'#0000');q.addColorStop(1,c);g.fillStyle=q;g.fillRect(0,0,w,h)};
const PAINT={
 brick:cs=>(g,w,h)=>{g.fillStyle='#4a3b35';g.fillRect(0,0,w,h);for(let y=0;y<24;y++)for(let x=-1;x<3;x++){g.fillStyle=pick(cs);g.fillRect(x*64+(y%2?32:0)+2,y*16+2,60,12)}speck(g,w,h,900,['#2b2220','#b48a76','#3c4a3a'],4);grime(g,w,h)},
 cont:()=>(g,w,h)=>{for(let x=0;x<w;x+=32){const q=g.createLinearGradient(x,0,x+32,0);q.addColorStop(0,'#fff');q.addColorStop(.35,'#ddd');q.addColorStop(.5,'#888');q.addColorStop(.85,'#aaa');q.addColorStop(1,'#fff');g.fillStyle=q;g.fillRect(x,0,32,h)}speck(g,w,h,70,['#6b3a22','#8a4c2a'],7);for(let i=0;i<5;i++){const x=R()*w,q=g.createLinearGradient(0,20,0,140);q.addColorStop(0,'#6b3a22aa');q.addColorStop(1,'#6b3a2200');g.fillStyle=q;g.fillRect(x,20,2+R()*5,60+R()*90)};g.fillStyle='#777';g.fillRect(0,0,w,14);g.fillRect(0,h-16,w,16)},
 logs:cs=>(g,w,h)=>{for(let y=0;y<h;y+=48){const c=pick(cs),q=g.createLinearGradient(0,y,0,y+48);q.addColorStop(0,'#1d130c');q.addColorStop(.2,c);q.addColorStop(.6,c);q.addColorStop(1,'#1d130c');g.fillStyle=q;g.fillRect(0,y,w,48);g.globalAlpha=.25;for(let i=0;i<14;i++){g.fillStyle=pick(['#2b1a10','#d8b080']);g.fillRect(R()*w,y+6+R()*34,20+R()*50,1.5)}g.globalAlpha=1}grime(g,w,h)},
 planks:cs=>(g,w,h)=>{for(let x=0;x<w;x+=32){g.fillStyle=pick(cs);g.fillRect(x,0,30,h);g.fillStyle='#1c1410';g.fillRect(x+30,0,2,h);g.globalAlpha=.2;for(let i=0;i<20;i++){g.fillStyle=pick(['#000','#fff']);g.fillRect(x+R()*28,R()*h,1.5,20+R()*70)}g.globalAlpha=1}speck(g,w,h,300,['#1c1410','#e8d8c0'],5);grime(g,w,h)},
 tile:()=>(g,w,h)=>{g.fillStyle='#cfd2bd';g.fillRect(0,0,w,h);speck(g,w,h,700,['#a8a88c','#e8e8d8','#8f8a6c'],7);for(let i=0;i<5;i++){g.fillStyle='#8a7a5a55';g.fillRect(R()*w,R()*h*.4,3+R()*8,60+R()*120)}for(let y=h*.55;y<h;y+=32)for(let x=0;x<w;x+=32){g.fillStyle=pick(['#5f8f7c','#578573','#689a86','#4f7a69']);g.fillRect(x+1,y+1,30,30)}g.fillStyle='#38483f';g.fillRect(0,h*.54,w,5);grime(g,w,h,'#1a1f16aa')},
 concrete:()=>(g,w,h)=>{g.fillStyle='#8f9088';g.fillRect(0,0,w,h);speck(g,w,h,2200,['#6c6e68','#aaaba2','#5a5c55'],6);g.fillStyle='#5d5f5877';for(let y=0;y<h;y+=128)g.fillRect(0,y,w,3);g.strokeStyle='#33352f';for(let i=0;i<3;i++){g.beginPath();let x=R()*w,y=R()*h;g.moveTo(x,y);for(let k=0;k<7;k++)g.lineTo(x+=R()*24-12,y+=R()*24);g.stroke()}grime(g,w,h)},
 rock:()=>(g,w,h)=>{g.fillStyle='#69727a';g.fillRect(0,0,w,h);for(let i=0;i<70;i++){g.fillStyle=pick(['#7c868d','#58616a','#8d979d','#4c545c']);g.globalAlpha=.6;const x=R()*w,y=R()*h,r=14+R()*38;g.beginPath();for(let k=0;k<6;k++)g.lineTo(x+Math.cos(k*1.05+R()*.5)*r,y+Math.sin(k*1.05+R()*.5)*r*.7);g.fill()}g.globalAlpha=1;speck(g,w,h,600,['#dfe9ee','#39414a'],4);const q=g.createLinearGradient(0,0,0,h*.2);q.addColorStop(0,'#f4fafd');q.addColorStop(1,'#f4fafd00');g.fillStyle=q;g.fillRect(0,0,w,h)},
 dirt:(b,p,k)=>(g,w,h)=>{g.fillStyle=b;g.fillRect(0,0,w,h);for(let i=0;i<60;i++){const x=R()*w,y=R()*h,r=20+R()*60,q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,pick(p)+'aa');q.addColorStop(1,'#0000');g.fillStyle=q;g.fillRect(0,0,w,h)}speck(g,w,h,6000,k,3)},
 floor:()=>(g,w,h)=>{for(let y=0;y<8;y++)for(let x=0;x<8;x++){g.fillStyle=(x+y)%2?pick(['#b9bca8','#adb09c','#c3c6b2']):pick(['#5d7268','#546a60','#667b70']);g.fillRect(x*64,y*64,63,63)}speck(g,w,h,5000,['#4a4a3a','#d8dac8','#7a7258'],4);for(let i=0;i<14;i++){const x=R()*w,y=R()*h,r=20+R()*50,q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'#3a3626aa');q.addColorStop(1,'#0000');g.fillStyle=q;g.fillRect(0,0,w,h)}}};
const THEME={
 yard:{fog:0x2f4a4c,top:0x0b1720,disc:0xe8f4ee,stars:1,rim:0x9fd6d2,far:46,hemi:[0x9cc8cc,0x5a523e,.95],moon:[0xdff2f0,2.1],ground:[PAINT.dirt('#5a5b45',['#6e6549','#46523a','#4b4a3a'],['#8b8464','#33382a','#6f7a50','#2a2a22']),9],a:PAINT.brick(['#8d5845','#7d4a3a','#99654f','#744536','#86604e']),b:PAINT.cont(),tint:[0xb5563a,0x4f8a86,0xc79a3e,0x7c8f5a,0x9a6a58],cap:0x5b524a,sill:0x86604e,frame:0xd9d0b8,trunk:0x54473a,leaf:[0x4d6048],grass:[3000,0x7f8c58]},
 camp:{fog:0x5a4258,top:0x1c1630,disc:0xffd9b0,stars:1,rim:0xffb890,far:44,hemi:[0xc8a6c4,0x5c4430,.95],moon:[0xffc48e,2.3],ground:[PAINT.dirt('#5c4a34',['#7a5a34','#4a3d2c','#8a5a2c'],['#b5762f','#3a2c1e','#8f4f24','#6d5a3a']),9],a:PAINT.logs(['#7d5434','#6f4a2e','#8b603c']),b:PAINT.planks(['#4f7470','#476a67','#587d78']),tint:[0xffffff,0xe8d8c8,0xd8e4e0],cap:0x4d3524,sill:0x6b4a30,frame:0xe0cfae,trunk:0x4a362a,leaf:[0xc8702a,0xb5532a,0xd29a3a],grass:[2200,0x9a7c46],fall:0xd8803a},
 farm:{fog:0xa07c52,top:0x3f4658,disc:0xffe2a8,rim:0xffd08a,far:50,hemi:[0xe8cfae,0x7a5a38,.85],moon:[0xffc67a,2.5],ground:[PAINT.dirt('#8a7348',['#a68a54','#75603a','#96783e'],['#c2a566','#5e4c2c','#a8924e','#6f5a34']),9],a:PAINT.planks(['#9a3b2e','#8c3428','#a64535']),b:PAINT.concrete(),tint:[0xf0e2cc,0xe0d0b8],cap:0xe9e0cc,sill:0x8c3428,frame:0xf4ecd8,trunk:0x5a4632,leaf:[0x7d8038,0x94893a],grass:[2600,0xc0a558],fall:0xffe2a0},
 asylum:{fog:0x42564a,top:0x121c18,disc:0xe4f4dc,rim:0xb8e0bc,far:38,hemi:[0xb4d2b6,0x545c4c,.9],moon:[0xdcf6d8,1.5],ground:[PAINT.floor(),9],a:PAINT.tile(),b:PAINT.concrete(),tint:[0xffffff,0xdde4d8],cap:0x4a524a,sill:0xa8ab98,frame:0xeeeedd,trunk:0x39362e,leaf:[0x3f4f38],grass:[260,0x6f7f52],bare:1},
 frost:{fog:0x7f9bac,top:0x2c4258,disc:0xffffff,rim:0xd4ecff,far:46,hemi:[0xc4dcf0,0x71828f,.85],moon:[0xffeed6,1.5],ground:[PAINT.dirt('#cfdce3',['#e6f0f5','#b3c4cf','#dce8ee'],['#ffffff','#a9bcc8','#c4d2da','#8fa4b0']),9],a:PAINT.rock(),b:PAINT.logs(['#6d5545','#5f4a3c','#7a6150']),tint:[0xffffff,0xe6eef2],cap:0xf2f8fb,sill:0x6d5545,frame:0xd4b890,trunk:0x4c4038,leaf:[0x5f7f78,0xe4eef2],grass:[500,0xb9b08a],fall:0xffffff,snow:1,cone:1}};
/* characters get a cloth texture and a thin lit edge, so they stand out from the dark */
const RIM={value:new THREE.Color()};let CH=false;const rimmed=s=>{s.uniforms.rim=RIM;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 rim;').replace('gl_FragColor = vec4( outgoingLight','outgoingLight += rim * pow( 1.0 - abs( dot( normalize( vViewPosition ), normal ) ), 3.0 ) * 0.55;\n gl_FragColor = vec4( outgoingLight')};
const cmat=(c,o={})=>{const m=new THREE.MeshPhongMaterial({shininess:7,map:T.cloth,...o,color:C(c),emissive:C(o.emissive??0)});m.onBeforeCompile=rimmed;return m};
const mats={};const M=(c,o)=>CH?(o?cmat(c,o):mats['c'+c]??(mats['c'+c]=cmat(c))):o?new THREE.MeshPhongMaterial({shininess:12,...o,color:C(c),emissive:C(o.emissive??0)}):mats[c]??(mats[c]=new THREE.MeshPhongMaterial({color:C(c),shininess:12}),mats[c]);
const box=(p,m,w,h,d,x=0,y=0,z=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),typeof m==='number'?M(m):m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const cyl=(p,m,a,b,h,x=0,y=0,z=0,s=10)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(a,b,h,s),typeof m==='number'?M(m):m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o};
const sph=(p,m,r,x=0,y=0,z=0)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(r,14,10),typeof m==='number'?M(m):m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o};
const glow=(p,c,s,x,y,z,o=.9)=>{const q=new THREE.Sprite(new THREE.SpriteMaterial({map:T.glow,color:C(c),blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:o}));q.scale.set(s,s,1);q.position.set(x,y,z);p.add(q);return q};

/* ================= CHARACTERS ================= */
function body(o){ // articulated figure facing +z
 const g=new THREE.Group(),hip=new THREE.Group();g.add(hip);hip.position.y=.92;
 const tor=new THREE.Group();hip.add(tor);const w=o.w||1;
 const ch=cyl(tor,o.top,.21*w,.17*w,.56,0,.32,0);ch.scale.z=.68;sph(tor,o.top,.2*w,0,.56,0).scale.set(1.08,.5,.72);cyl(tor,o.pants,.175*w,.18*w,.18,0,.02,0).scale.z=.75;
 cyl(tor,o.skin,.06,.07,.14,0,.67,0);
 if(!o.bare){const D=o.trim??0x2a211a;cyl(tor,D,.184*w,.186*w,.055,0,.085,0,12).scale.z=.74;box(tor,0xb9a26a,.05,.045,.02,0,.085,.137*w);cyl(tor,o.top,.088*w,.13*w,.085,0,.625,0,12).scale.z=.85;box(tor,D,.012,.4,.012,0,.36,.139*w);for(const x of[-1,1])box(tor,D,.075*w,.012,.012,x*.09*w,.24,.13*w)}
 const head=new THREE.Group();head.position.y=.84;tor.add(head);const hd=sph(head,o.skin,.135,0,0,0);hd.scale.set(.92,1.15,1);
 const limb=(par,x,y,m1,m2,l1,l2,r,end)=>{const a=new THREE.Group();a.position.set(x,y,0);par.add(a);sph(a,m1,r*1.01);cyl(a,m1,r,r*.85,l1,0,-l1/2,0,8);const b=new THREE.Group();b.position.y=-l1;a.add(b);sph(b,m1,r*.86);cyl(b,m2,r*.82,r*.62,l2,0,-l2/2,0,8);end(b,-l2);return{a,b}};
 const al=o.arm||1,hand=(b,y)=>sph(b,o.skin,.055*w,0,y-.02,0),foot=(b,y)=>box(b,o.shoe||0x2a2622,.11*w,.09,.25,0,y,.05);
 const lA=limb(tor,.25*w,.55,o.top,o.sleeve??o.top,.29*al,.27*al,.062*w,hand),rA=limb(tor,-.25*w,.55,o.top,o.sleeve??o.top,.29*al,.27*al,.062*w,hand);
 const lL=limb(hip,.1*w,0,o.pants,o.pants,.44,.42,.085*w,foot),rL=limb(hip,-.1*w,0,o.pants,o.pants,.44,.42,.085*w,foot);
 return{g,hip,tor,head,lA,rA,lL,rL,ph:R()*6,s:o.s||1}}
const ball=(p,m,r,x,y,z,sx,sy,sz)=>{const o=sph(p,m,r,x,y,z);o.scale.set(sx,sy,sz);o.castShadow=false;return o};
function face(h,skin,brow){for(const x of[-1,1]){ball(h,0xf1ede2,.021,x*.047,.01,.114,1.1,.8,.6);ball(h,0x1b1410,.0105,x*.045,.01,.1255,1,1,.5);const b=box(h,brow,.05,.011,.014,x*.048,.043,.121);b.rotation.z=-x*.12;b.castShadow=false;ball(h,skin,.03,x*.122,-.005,-.005,.5,1,.8)}
 ball(h,skin,.021,0,-.022,.129,.85,1.25,1);const m=box(h,0x7a4238,.046,.009,.01,0,-.068,.114);m.castShadow=false;ball(h,skin,.075,0,-.092,.032,1,.7,1)}
const LOOKS=[{n:'Rook',skin:0xd9a47c,top:0xd8a62c,sleeve:0xd8a62c,pants:0x3f5568,hair:0x2d1d14},{n:'Mara',skin:0x8c5a3c,top:0x5a9a86,sleeve:0x8c5a3c,pants:0x4a4038,hair:0x17110e},{n:'Otis',skin:0xe3b592,top:0x9c4a3c,pants:0x5c5a48,hair:0x8a5a2a},{n:'Wren',skin:0xc98d66,top:0x7d86a8,pants:0x2f3238,hair:0xb7b2a5}];
function survModel(i){CH=true;const l=LOOKS[i],m=body(l),h=sph(m.head,l.hair,.15,0,.045,-.025);h.scale.set(.98,1,.98);
 face(m.head,l.skin,l.hair);
 if(i===0){box(m.tor,0x59402c,.3,.38,.15,0,.36,-.2);box(m.tor,0x7a5a3e,.22,.14,.06,0,.27,-.29)}
 if(i===1){sph(m.head,l.hair,.085,0,.1,-.15);for(const x of[-1,1])ball(m.head,l.hair,.06,x*.11,.03,.03,.6,1.3,.9)}
 if(i===2){cyl(m.head,0x34473f,.145,.15,.1,0,.1,0);box(m.head,0x34473f,.2,.02,.14,0,.07,.16)}
 if(i===3){cyl(m.tor,0xb5452f,.1,.12,.09,0,.68,0);box(m.tor,0xb5452f,.09,.3,.03,.07,.47,.15);ball(m.head,l.hair,.13,0,-.02,-.06,1.05,1.25,.8)}
 CH=false;return m}
function killModel(k){CH=true;let m;
 if(k==='foreman'){m=body({skin:0x8f7a68,top:0xc8641e,sleeve:0x8f7a68,pants:0x3a3a34,w:1.45,s:1.22});
  for(const y of[.2,.42])cyl(m.tor,M(0xd9dcb0,{emissive:0x55583a}),.312,.3,.05,0,y,0).scale.z=.7;
  cyl(m.head,0xe0b322,.17,.18,.09,0,.12,0);sph(m.head,0xe0b322,.165,0,.14,0).scale.y=.7;box(m.head,0x26282a,.25,.27,.05,0,-.03,.14);box(m.head,M(0xff5a2a,{emissive:0xff3a10}),.17,.045,.02,0,.01,.17);glow(m.head,0xff4a20,.42,0,.01,.2,.5);
  const h=new THREE.Group();h.position.y=-.3;m.rA.b.add(h);const s=cyl(h,0x6b4a2c,.03,.03,1.1,0,0,.35);s.rotation.x=PI/2;box(h,0x585c5e,.16,.36,.18,0,0,.9)}
 if(k==='angler'){m=body({skin:0x7d9088,top:0x57602c,sleeve:0x57602c,pants:0x24281e,w:1.15,s:1.24});
  cyl(m.hip,0x57602c,.24,.42,.8,0,-.22,0,12);cyl(m.head,0x4b5326,.36,.38,.03,0,.08,0,16);cyl(m.head,0x4b5326,.15,.2,.17,0,.16,0,12);box(m.head,0x2e3a34,.2,.12,.05,0,-.08,.12);
  for(const x of[-.055,.055]){sph(m.head,M(0xd8ff9a,{emissive:0xb8ff50}),.024,x,.015,.125);glow(m.head,0xc0ff60,.17,x,.015,.15,.6)}
  const h=new THREE.Group();h.position.y=-.3;m.rA.b.add(h);cyl(h,0x5d452c,.025,.025,.7,0,0,.25).rotation.x=PI/2;const t=new THREE.Mesh(new THREE.TorusGeometry(.13,.022,8,14,PI*1.3),M(0xc4ccd0,{shininess:90}));t.position.set(0,-.1,.62);t.rotation.y=PI/2;h.add(t);
  const ln=new THREE.Group();ln.position.set(.3,-.1,.1);m.hip.add(ln);cyl(ln,M(0xffd27a,{emissive:0xffa030}),.05,.05,.13);glow(ln,0xffa040,.7,0,0,0,.6)}
 if(k==='hush'){const c=M(0xc9d3cc,{transparent:true});m=body({skin:M(0xe4e6dc,{transparent:true}),top:c,sleeve:M(0x9ca89f,{transparent:true}),pants:c,shoe:0x9ca89f,bare:1,w:.92,s:1.32,arm:1.35});
  cyl(m.hip,c,.17,.36,1,0,-.35,0,9);sph(m.head,M(0x1a1c1b,{transparent:true}),.165,0,.05,-.045).scale.set(1,1.15,1);cyl(m.head,M(0x1a1c1b,{transparent:true}),.15,.1,.6,0,-.25,-.09);
  for(const x of[-.05,.05])sph(m.head,0x0a0808,.032,x,.02,.112).scale.y=1.7;sph(m.head,0x0a0808,.03,0,-.08,.115).scale.y=1.8;
  for(const A of[m.lA,m.rA])for(let i=-1;i<2;i++)cyl(A.b,0x2b2422,.012,.003,.3,i*.03,-.5,.02,5)}
 CH=false;m.kind=k;return m}
function pose(m,p,sp,dt,ex=0){ // p: stance name
 const ps=Math.sin(m.ph);m.ph+=dt*(p==='crouch'?sp*3.2:sp*2.35);m.st=sp>.5&&!'vault down hook carried'.includes(p)&&ps*Math.sin(m.ph)<0;const s=Math.sin(m.ph),c=Math.cos(m.ph),a=clamp(sp/4,0,1.25);
 let hy=.92,hx=0,tx=.05,ll=0,rl=0,lk=.05,rk=.05,la=0,ra=0,le=-.15,re=-.15,lz=.1,rz=-.1,hrx=0;
 if(p==='run'){ll=-s*.95*a;rl=s*.95*a;lk=.15+Math.max(0,c)*1.25*a;rk=.15+Math.max(0,-c)*1.25*a;la=s*.9*a;ra=-s*.9*a;le=re=-.2-1.1*a;tx=.05+.16*a;hy=.92-.03*a+Math.abs(c)*.05*a;if(m.hurt){la=-.55;le=-1.75;lz=-.32;tx+=.2;hy-=.07+.04*Math.max(0,s);rl*=.55;hrx=-.12}if(sp<.1){const b=Math.sin(performance.now()/(m.hurt?380:700));tx=(m.hurt?.3:.04)+b*(m.hurt?.035:.015);if(!m.hurt)la=ra=.05}}
 if(p==='crouch'){hy=.56;tx=.62;ll=-1.25-s*.4*a;rl=-1.25+s*.4*a;lk=rk=1.7;la=ra=-.5;le=re=-1;hrx=-.4}
 if(p==='work'){hy=.55;tx=.4;ll=-1.35;lk=1.75;rl=-.35;rk=1.7;const q=performance.now()/110;la=-1.2+Math.sin(q)*.15;ra=-1.2+Math.cos(q)*.15;le=re=-.5}
 if(p==='down'){hy=.2;hx=1.45;tx=.05;hrx=-.8;la=-2.6+s*.5;ra=-2.6-s*.5;lk=.3;rk=.3;ll=s*.2;rl=-s*.2}
 if(p==='hook'){hy=1.15;tx=.15;hrx=.5;const q=performance.now()/500;ll=Math.sin(q)*.12;rl=-ll;la=ra=.1;lz=.15;rz=-.15}
 /* folded over the shoulder: legs in front, chest and arms hanging down the back */
 if(p==='carried'){const q=Math.sin(performance.now()/170)*.12;hx=1.05;tx=1.2;la=-2.1+q;ra=-2.25-q;le=re=-.25;ll=-.4+q;rl=-.4-q;lk=rk=.12;hrx=.25;hy=1;lz=.12;rz=-.12}
 if(p==='lift'){const u=clamp(ex*1.25,0,1),v=Math.sin(u*PI)*.35+(1-u);tx=.12+v*.75;hy=.92-v*.26;ll=-v*.95;rl=-v*.35;lk=v*1.1;rk=v*.9;la=-.6-u*.55;le=-.4-u*.95;ra=-.5*v-.15;re=-.35;lz=.12}
 if(p==='vault'){hy=1.25;tx=.7;ll=-1.6;rl=-.8;lk=1.6;rk=1.2;la=-1.3;ra=-1.3}
 if(p==='swing'){la=-.7;le=-.8;ra=ex<.35?-2.7:-2.7+(ex-.35)*4.4;re=-.35;tx=ex<.35?-.15:.45;ll=-.5;rl=.5;rk=.4;lk=.3}
 if(p==='smash'){const q=Math.abs(Math.sin(ex*9));ra=la=-2.6+q*2;tx=.1+q*.4}
 if(p==='stun'){tx=-.35;la=ra=-2.2;le=re=-1.7;hrx=.4;ll=-.2;rl=.25}
 if(p==='charge'){tx=.65;ra=-1.4;la=-1.3;le=re=-.6;ll=-s*1.1;rl=s*1.1;lk=rk=.7}
 if(p==='lug'){ll=-s*.6*a;rl=s*.6*a;lk=.1+Math.max(0,c)*.8;rk=.1+Math.max(0,-c)*.8;la=-1.15;le=-1.35;ra=-.2}
 {const y=m.g.rotation.y,w=dt>0?Math.atan2(Math.sin(y-(m.ly??y)),Math.cos(y-(m.ly??y)))/dt:0;m.ly=y;const L=(p==='run'||p==='charge')&&sp>1.5?clamp(-w*.045,-.22,.22):0;m.hip.rotation.z+=(L+(m.hurt&&p==='run'?s*.05*a:0)-m.hip.rotation.z)*Math.min(1,dt*8)}
 if(m.aim){ra=-1.45;re=-.12;rz=-.05}
 const k=1-Math.exp(-dt*(p==='swing'?30:14)),L=(o,ax,v)=>o.rotation[ax]+=(v-o.rotation[ax])*k;
 m.hip.position.y+=(hy-m.hip.position.y)*k;L(m.hip,'x',hx);L(m.tor,'x',tx);L(m.head,'x',hrx);L(m.lL.a,'x',ll);L(m.rL.a,'x',rl);L(m.lL.b,'x',lk);L(m.rL.b,'x',rk);L(m.lA.a,'x',la);L(m.rA.a,'x',ra);L(m.lA.b,'x',le);L(m.rA.b,'x',re);L(m.lA.a,'z',lz);L(m.rA.a,'z',rz);
}

/* ================= MAP DRESSING ================= */
const shared=new Set();
let wg=null;
function dress(W,map){const TH=THEME[map],free=(x,z)=>x>=0&&z>=0&&x<N&&z<N&&W.g[I(x,z)]===0;
 if(wg){scene.remove(wg);wg.traverse(o=>{if(o.geometry)o.geometry.dispose();for(const m of[].concat(o.material||[]))if(!shared.has(m)){if(m.map&&m.map!==T.glow&&m.map!==T.wood)m.map.dispose();m.dispose()}})}
 const F=C(TH.fog);scene.fog.color.copy(F);scene.fog.far=TH.far;{const P=sky.geometry.attributes.position,q=sky.geometry.attributes.color,U=C(TH.top),c=new THREE.Color();for(let i=0;i<P.count;i++){const t=clamp((P.getY(i)/90-.06)*1.9,0,1);c.copy(F).lerp(U,t*t*(3-2*t));q.setXYZ(i,c.r,c.g,c.b)}q.needsUpdate=true}RIM.value.copy(C(TH.rim));disc.material.color.copy(C(TH.disc));halo.material.color.copy(C(TH.disc));stars.visible=!!TH.stars;for(const m of mist)m.material.color.copy(F).lerp(C(TH.disc),.18);
 hemi.color.copy(C(TH.hemi[0]));hemi.groundColor.copy(C(TH.hemi[1]));hemi.intensity=TH.hemi[2];moon.color.copy(C(TH.moon[0]));moon.intensity=TH.moon[1];
 wg=new THREE.Group();scene.add(wg);const d=new THREE.Object3D(),col=new THREE.Color();
 const gr=new THREE.Mesh(new THREE.PlaneGeometry(N+40,N+40),new THREE.MeshPhongMaterial({map:tex(512,512,TH.ground[0],TH.ground[1],TH.ground[1]),shininess:4}));gr.rotation.x=-PI/2;gr.position.set(N/2,0,N/2);gr.receiveShadow=true;wg.add(gr);
 {/* soft dark edge on the ground beside everything solid, so walls sit in the ground instead of floating */
  const n=N*4;let a=new Float32Array(n*n),b=new Float32Array(n*n);for(let z=0;z<n;z++)for(let x=0;x<n;x++){const c=W.g[I(x>>2,z>>2)];a[z*n+x]=c===0||c===10?0:c===2?.55:c===9?.4:1}
  for(let k=0;k<4;k++){const X=k%2,r=k<2?3:2;for(let z=0;z<n;z++)for(let x=0;x<n;x++){let t=0;for(let q=-r;q<=r;q++)t+=a[X?clamp(z+q,0,n-1)*n+x:z*n+clamp(x+q,0,n-1)];b[z*n+x]=t/(2*r+1)}[a,b]=[b,a]}
  const t=tex(n,n,g=>{const im=g.createImageData(n,n);for(let i=0;i<n*n;i++)im.data[i*4+3]=Math.min(1,a[i]*1.25)*(TH.snow?120:185);g.putImageData(im,0,0)});t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;
  const p=new THREE.Mesh(new THREE.PlaneGeometry(N,N),new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}));p.rotation.x=-PI/2;p.position.set(N/2,.014,N/2);p.renderOrder=-1;wg.add(p)}
 const inst=(geo,mat,list,f,sh=true)=>{const m=new THREE.InstancedMesh(geo,mat,Math.max(1,list.length));m.count=list.length;list.forEach((e,i)=>{d.position.set(0,0,0);d.rotation.set(0,0,0);d.scale.set(1,1,1);const c=f(e,i);d.updateMatrix();m.setMatrixAt(i,d.matrix);if(c!=null)m.setColorAt(i,col.set(c).convertSRGBToLinear())});m.castShadow=sh;m.receiveShadow=true;m.frustumCulled=false;wg.add(m);return m};
 const br=[],co=[];for(let i=0;i<N*N;i++)if(W.g[i]===1){if(W.kind[i]===2)co.push(i);else if(W.kind[i]===1)br.push(i)}
 const wb=new THREE.BoxGeometry(1,3,1),wallM=(f,sh)=>{const t=tex(128,384,f);return new THREE.MeshPhongMaterial({map:t,bumpMap:t,bumpScale:.035,shininess:sh})};
 inst(wb,wallM(TH.a,5),br,i=>{d.position.set(i%N+.5,1.5,(i/N|0)+.5);return pick([0xffffff,0xf0ece6,0xe6e2dc])});
 const cc=TH.tint;
 inst(wb,wallM(TH.b,map==='yard'?30:6),co,i=>{d.position.set(i%N+.5,1.5,(i/N|0)+.5);return cc[W.cid[i]%cc.length]});
 inst(new THREE.BoxGeometry(1.06,TH.snow?.3:.12,1.06),M(TH.cap,{}),TH.snow||map==='asylum'?br.concat(co):br,i=>{d.position.set(i%N+.5,3.04,(i/N|0)+.5)},false);
 // outside dead trees + inside trees
 const tr=W.trees.map(p=>[p[0]+.5,p[1]+.5,1]);for(let i=0;i<(TH.bare?50:110);i++){const a=R()*4|0,u=R()*(N+16)-8,v=-1-R()*9;tr.push(a===0?[u,v,1.4]:a===1?[u,N-v,1.4]:a===2?[v,u,1.4]:[N-v,u,1.4])}
 const bk=M(TH.trunk,{});inst(new THREE.CylinderGeometry(.13,.3,7,7),bk,tr,t=>{d.position.set(t[0],3.4*t[2],t[1]);d.scale.set(t[2],t[2],t[2]);d.rotation.set((R()-.5)*.12,R()*6,(R()-.5)*.12)});
 const bs=[];for(const t of tr)for(let i=0;i<5;i++)bs.push([t[0],t[1],2.6+R()*3.6,R()*6.3,.6+R()*.6,t[2]]);
 inst((()=>{const q=new THREE.CylinderGeometry(.015,.075,2.4,5);q.translate(0,1.2,0);return q})(),bk,bs,b=>{d.position.set(b[0],b[2]*b[5],b[1]);d.rotation.set(0,b[3],b[4],'YXZ')});
 // leaves masses for trees
 if(TH.cone){const cn=[];for(const t of tr)for(let k=0;k<3;k++)cn.push([t[0],t[1],(2.6+k*1.5)*t[2],(1.75-k*.42)*t[2],k]);const cg=new THREE.ConeGeometry(1,1.9,8);inst(cg,M(TH.leaf[0],{flatShading:true}),cn,c=>{d.position.set(c[0],c[2]+.6,c[1]);d.scale.set(c[3],1,c[3]);d.rotation.y=c[4]});inst(new THREE.ConeGeometry(.86,1.5,8),M(TH.leaf[1],{flatShading:true}),cn,c=>{d.position.set(c[0],c[2]+.88,c[1]);d.scale.set(c[3],1,c[3]);d.rotation.y=c[4]})}
 else if(!TH.bare)inst(new THREE.IcosahedronGeometry(1.15,0),M(0xffffff,{flatShading:true}),bs.filter((b,i)=>i%5<2),b=>{const s=b[5];d.position.set(b[0]-Math.cos(b[3])*1.1*s,(b[2]+1.7)*s,b[1]+Math.sin(b[3])*1.1*s);d.scale.set(s,s*.62,s);d.rotation.y=b[3];return pick(TH.leaf)});
 if(W.soft.some(v=>v)){const cs=[];for(let i=0;i<N*N;i++)if(W.soft[i])for(let k=0;k<3;k++)cs.push([i%N+.15+R()*.7,(i/N|0)+.15+R()*.7]);const v=[],q=(x0,y0,x1,y1,x2,y2,a)=>{const c=Math.cos(a),s=Math.sin(a);for(const[x,y]of[[x0,y0],[x1,y1],[x2,y2]])v.push(x*c,y,x*s)};q(-.03,0,.03,0,0,2.3,0);q(-.03,0,.03,0,0,2.3,1.57);for(let k=0;k<8;k++){const y=.35+k*.23,a=k*2.4;q(0,y,0,y+.05,.3,y+.26,a);q(.17,y+.14,.3,y+.26,.4,y+.02,a)}const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(v,3));const nn=new Float32Array(v.length);for(let i=1;i<nn.length;i+=3)nn[i]=1;sg.setAttribute('normal',new THREE.BufferAttribute(nn,3));inst(sg,M(0xb59c48,{side:THREE.DoubleSide}),cs,p=>{d.position.set(p[0],0,p[1]);d.rotation.set((R()-.5)*.15,R()*6.3,(R()-.5)*.15);d.scale.setScalar(.85+R()*.3);return pick([0xffffff,0xe6dca0,0xc8d090])})}
 // grass
 const tuft=new THREE.BufferGeometry(),v=[];for(let i=0;i<7;i++){const a=R()*6.3,r=R()*.2,x=Math.cos(a)*r,z=Math.sin(a)*r,h=.2+R()*.32;v.push(x-.03,0,z,x+.03,0,z,x+Math.cos(a)*.12,h,z+Math.sin(a)*.12)}
 tuft.setAttribute('position',new THREE.Float32BufferAttribute(v,3));const nn=new Float32Array(v.length);for(let i=1;i<nn.length;i+=3)nn[i]=1;tuft.setAttribute('normal',new THREE.BufferAttribute(nn,3));
 const gs=[];while(gs.length<TH.grass[0]){const x=3+R()*64,z=3+R()*64;if(W.g[I(x|0,z|0)]===0)gs.push([x,z])}
 inst(tuft,M(TH.grass[1],{side:THREE.DoubleSide}),gs,p=>{d.position.set(p[0],0,p[1]);d.rotation.y=R()*6;const s=.6+R()*.9;d.scale.set(s,s,s);return pick([0xffffff,0xe8d9a0,0xb8c890])},false);
 // rail tracks through the yard
 const zr=OFF+pick([16,32,48]),sl=[];if(MAPS[map].rails)for(let x=3;x<67;x+=.8)if(W.g[I(x|0,zr)]===0&&W.g[I(x|0,zr-1)]===0)sl.push(x);
 inst(new THREE.BoxGeometry(.24,.07,1.7),M(0x4a3a2c,{}),sl,x=>{d.position.set(x,.03,zr)},false);inst(new THREE.BoxGeometry(.8,.09,.07),M(0x8a7a6c,{shininess:70}),sl.flatMap(x=>[[x,-.5],[x,.5]]),q=>{d.position.set(q[0],.1,zr+q[1])},false);
 const crate=new THREE.MeshPhongMaterial({map:T.wood});for(const[x,z]of W.crates){const c=box(wg,crate,1,1,1,x+.5,.5,z+.5)}
 // windows & pallets
 const wood=new THREE.MeshPhongMaterial({map:T.wood,shininess:8}),frame=M(TH.frame,{emissive:0x1c1a12});
 for(const o of W.obs){const q=new THREE.Group();q.position.set(o.x,0,o.z);if(!o.alongX)q.rotation.y=PI/2;wg.add(q);o.m=q;
  if(o.t==='win'){const bm=M(TH.sill,{});box(q,bm,2,.92,.8,0,.46,0);box(q,bm,2,.6,1,0,2.72,0);box(q,frame,2,.08,1.08,0,.95,0);box(q,frame,.09,1.45,1.06,-.96,1.7,0);box(q,frame,.09,1.45,1.06,.96,1.7,0);o.x3=box(q,M(0xe2482d,{emissive:0x90200c,transparent:true,opacity:.6}),1.8,.06,.06,0,1.7,0);o.x3.visible=false}
  else{const p=new THREE.Group();q.add(p);o.pv=p;for(const y of[.12,.5,.88,1.26,1.64])box(p,wood,.95,.26,.06,0,y+.1,.07);for(const x of[-.4,0,.4])box(p,wood,.1,1.9,.12,x,.95,0);p.position.set(-.86,0,0);p.rotation.set(0,PI/2,0);p.rotation.z=0;o.lean=.0}}
 for(const G of W.gens){const q=new THREE.Group();q.position.set(G.x,0,G.z);wg.add(q);G.m=q;box(q,0x3b4546,1.15,.12,.9,0,.1,0);box(q,0xa3502f,.95,.55,.62,0,.45,0);G.eng=box(q,0x70797a,.5,.32,.5,-.15,.85,0);for(let i=0;i<4;i++)cyl(q,0xb9c0bd,.05,.05,.22,-.33+i*.12,1.08,.1);cyl(q,0x31383a,.17,.17,.12,.5,.55,0).rotation.z=PI/2;cyl(q,0x5d6668,.035,.045,3.5,.45,1.75,-.35);box(q,0x5d6668,.9,.06,.06,.45,3.45,-.35);G.bl=[];for(const x of[.1,.8]){const lm=M(0x5a5a50,{});G.bl.push([box(q,lm,.28,.2,.12,x,3.3,-.3),glow(q,0xffc070,1.9,x,3.3,-.2,0)])}G.sp=glow(q,0xffb040,.9,0,1,.3,0)}
 for(const H of W.hooks){const q=new THREE.Group();q.position.set(H.x,0,H.z);wg.add(q);H.m=q;box(q,0x4c3f33,.22,3,.22,0,1.5,0);box(q,0x4c3f33,.18,.18,1.1,0,2.9,.45);const t=new THREE.Mesh(new THREE.TorusGeometry(.13,.03,8,14,PI*1.4),M(0xa09a92,{shininess:80}));t.position.set(0,2.45,.85);t.rotation.y=PI/2;q.add(t);cyl(q,0x6c6c68,.015,.015,.35,0,2.72,.85);q.rotation.y=H.yaw}
 for(const L of W.lockers){const q=new THREE.Group();q.position.set(L.x,0,L.z);wg.add(q);L.m=q;box(q,0x8d3f30,.98,2.1,.86,0,1.05,0);for(const x of[-.24,.24]){box(q,0xa84d3b,.44,1.95,.05,x,1.06,.45);for(let i=0;i<4;i++)box(q,0x3c1c16,.28,.03,.02,x,1.5+i*.08,.485)}q.rotation.y=L.yaw}
 for(const c of W.chests)chestModel(wg,c);for(const t of W.totems)totemModel(wg,t);for(const c of W.crows)crowModel(wg,c);
 for(const E of W.gates){const q=new THREE.Group();q.position.set(E.x,0,E.s?N-2.5:2.5);if(E.s)q.rotation.y=PI;wg.add(q);E.m=q;const st=M(0x9aa19c,{shininess:40});E.dr=[-1,1].map(k=>{const p=new THREE.Group();p.position.x=k;q.add(p);box(p,st,1.95,.12,.12,0,2.7,0);box(p,st,1.95,.12,.12,0,.25,0);for(let i=0;i<7;i++)box(p,st,.07,2.6,.07,-.9+i*.3,1.45,0);return p});box(q,0x3f4a49,.35,3.7,1,-2.15,1.85,0);box(q,0x3f4a49,.35,3.7,1,2.15,1.85,0);box(q,0x3f4a49,4.6,.4,1,0,3.6,0);E.lt=[-1,0,1].map(k=>{const m=M(0x3a1512,{});return[sph(q,m,.11,k*.7,3.6,.55),glow(q,0xff4020,1.2,k*.7,3.6,.7,0)]});
  const pb=box(wg,0xc79a3e,.5,.7,.25,E.px,1.3,E.pz);E.pb=pb}
}
/* chests, totems, crows and hand-held items */
function chestModel(p,c){const q=new THREE.Group();q.position.set(c.x,0,c.z);q.rotation.y=c.yaw;p.add(q);const w=new THREE.MeshPhongMaterial({map:T.wood,color:C(0xb07a4a),shininess:10}),b=M(0x4a4d4c,{shininess:50});box(q,w,.95,.42,.58,0,.23,0);for(const x of[-.36,.36])box(q,b,.08,.44,.6,x,.23,0);box(q,M(0x120c08,{}),.84,.02,.48,0,.445,0);
 const l=new THREE.Group();l.position.set(0,.45,-.29);q.add(l);const t=cyl(l,w,.29,.29,.95,0,0,.29,14);t.rotation.z=PI/2;t.scale.set(.62,1,1);for(const x of[-.36,.36]){const u=cyl(l,b,.3,.3,.08,x,0,.29,14);u.rotation.z=PI/2;u.scale.set(.64,1,1)}box(l,0xc79a3e,.13,.16,.05,0,-.02,.59);c.m=q;q.traverse(o=>{if(o!==q&&o.geometry&&o.geometry.type!=='BoxGeometry')o.castShadow=false});c.lid=l;c.gl=glow(q,0xffd890,1.1,0,.6,.1,.22);c.a=0}
function totemModel(p,o){const q=new THREE.Group();q.position.set(o.x,0,o.z);q.rotation.y=o.yaw;p.add(q);const bn=M(0xd8ceb0,{shininess:14}),dk=M(0x14100c,{});const k=new THREE.Group();q.add(k);
 for(const[a,b]of[[.5,.2],[-.5,-.2],[.2,-.5],[-.25,.5]]){const c=cyl(k,bn,.028,.036,1.05,a*.24,.48,b*.24,6);c.rotation.set(b*.45,0,-a*.45)}
 const sk=(x,y,z,s,r)=>{const g=new THREE.Group();g.position.set(x,y,z);g.scale.setScalar(s);g.rotation.y=r;k.add(g);sph(g,bn,.15).scale.set(.92,1,1.05);box(g,bn,.15,.09,.12,0,-.12,.06);for(const e of[-.055,.055])sph(g,dk,.037,e,0,.125);box(g,dk,.025,.045,.02,0,-.06,.145);for(let i=-2;i<3;i++)box(g,dk,.006,.04,.01,i*.026,-.145,.122)};sk(0,1.04,0,1,0);sk(.17,.55,.13,.72,.5);sk(-.17,.42,.13,.68,-.5);for(let i=0;i<7;i++){const c=cyl(q,bn,.018,.022,.3,(R()-.5)*.8,.03,(R()-.2)*.7,5);c.rotation.set(PI/2,0,R()*6)}
 const bits=new THREE.Group();q.add(bits);bits.visible=false;for(let i=0;i<9;i++){const c=cyl(bits,bn,.026,.03,.2+R()*.4,(R()-.5)*1,.04,(R()-.4)*.9,5);c.rotation.set(PI/2,0,R()*6)}const h=sph(bits,bn,.13,.3,.1,.3);h.scale.y=.8;
 q.traverse(o=>o.castShadow=false);o.m=q;o.k=k;o.bits=bits;o.fl=[0,1,2,3].map(i=>glow(q,i%2?0xff5a1c:0xffa838,.5,(i-1.5)*.13,1.15,.04,0))}
function crowModel(p,c){const q=new THREE.Group();q.position.set(c.x,0,c.z);q.rotation.y=c.yaw;p.add(q);const b=M(0x15171c,{shininess:40});sph(q,b,.1,0,.17,0).scale.set(.8,.85,1.5);sph(q,b,.062,0,.27,.13);const k=cyl(q,0x3a3a34,.002,.02,.08,0,.265,.21,5);k.rotation.x=PI/2;box(q,b,.08,.02,.16,0,.16,-.2);c.w=[-1,1].map(d=>{const w=new THREE.Group();w.position.set(d*.06,.2,0);q.add(w);box(w,b,.26,.012,.15,d*.13,0,0);return w});for(const x of[-.03,.03])cyl(q,0x3a3a34,.006,.006,.1,x,.05,0,4);q.traverse(o=>o.castShadow=false);c.m=q;c.f=0;c.sd=R()*9}
function heldItem(k){const g=new THREE.Group();if(k==='medkit'){box(g,0xc23a2c,.24,.16,.1);box(g,0xf0ebe0,.1,.03,.105);box(g,0xf0ebe0,.03,.1,.105)}if(k==='toolbox'){box(g,0x3f6f8a,.3,.14,.13);box(g,0xc4ccd0,.14,.03,.03,0,.1,0)}if(k==='light'){cyl(g,0x24282a,.024,.024,.2).rotation.x=PI/2;cyl(g,0x24282a,.042,.026,.07,0,0,.12).rotation.x=PI/2;cyl(g,M(0xfff4d0,{emissive:0xffe8a0}),.037,.037,.01,0,0,.158).rotation.x=PI/2}g.position.set(0,-.34,.05);return g}
/* one beam per survivor: soft outer cone, bright core and a pool of light where it lands */
const beams=[0,1,2,3].map(()=>{const q=new THREE.Group();for(const[r,o]of[[1.9,.13],[.8,.2]]){const g=new THREE.ConeGeometry(r,9,20,1,true);g.translate(0,-4.5,0);g.rotateX(-PI/2);const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xfff2c8,transparent:true,opacity:o,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));m.o=o;q.add(m)}const h=glow(q,0xfff2c8,.55,0,0,.05,.9);h.o=.9;q.visible=false;scene.add(q);return q});
function dropModel(o,k){ // k 0 upright →1 fallen
 const p=o.pv;p.position.set(-.86*(1-k),k*.72,0);p.rotation.set(-PI/2*k,PI/2*(1-k),0);p.scale.x=1+k;p.position.z=k*.85;}

/* ================= VIEW ================= */
const scr=new THREE.InstancedMesh(new THREE.PlaneGeometry(.5,.7),new THREE.MeshBasicMaterial({map:T.scratch,color:0xff5a30,transparent:true,opacity:.75,depthWrite:false}),120);scr.frustumCulled=false;scr.count=0;scene.add(scr);
const harp=new THREE.Group();cyl(harp,0x6b4a2c,.03,.03,.9).rotation.x=PI/2;{const t=new THREE.Mesh(new THREE.TorusGeometry(.16,.03,8,14,PI*1.3),M(0xd4dcdf,{shininess:90,emissive:0x333344}));t.position.z=.5;t.rotation.y=PI/2;harp.add(t)}harp.visible=false;scene.add(harp);
const hatch=new THREE.Group();box(hatch,0x2a2f2e,1.3,.1,1.3,0,.05,0);box(hatch,0x050606,1,.04,1,0,.11,0);box(hatch,0x8a918d,1,.06,1,0,.55,-.55).rotation.x=1.2;glow(hatch,0x9fe0c0,3,0,.5,0,.6);hatch.visible=false;scene.add(hatch);
/* falling snow, leaves and dust around the camera */
const FN=500,fg=new THREE.BufferGeometry(),fp0=new Float32Array(FN*3).map(()=>R()*24);fg.setAttribute('position',new THREE.BufferAttribute(fp0,3));const fall=new THREE.Points(fg,new THREE.PointsMaterial({map:T.glow,size:.12,transparent:true,depthWrite:false}));fall.frustumCulled=false;fall.visible=false;scene.add(fall);
function falling(dt,map){const th=THEME[map];fall.visible=!!th.fall;if(!th.fall)return;fall.material.color.copy(C(th.fall));fall.material.size=th.snow?.1:map==='farm'?.05:.13;fg.setDrawRange(0,th.snow?FN:120);const a=fg.attributes.position.array,t=performance.now()/1000,v=th.snow?1.5:map==='farm'?.12:.7;fall.position.set(Math.floor(cam.position.x/24)*24,0,Math.floor(cam.position.z/24)*24);const bx=cam.position.x-fall.position.x-12,bz=cam.position.z-fall.position.z-12,w=(q,b)=>b+((q-b)%24+24)%24;
 for(let i=0;i<FN*3;i+=3){a[i]=w(a[i]+Math.sin(t+i)*dt*.6+dt*.5,bx);a[i+1]-=v*dt;if(a[i+1]<0)a[i+1]=8+R()*2;if(a[i+1]>10)a[i+1]*=.4;a[i+2]=w(a[i+2]+Math.cos(t*.8+i)*dt*.6,bz)}fg.attributes.position.needsUpdate=true}
/* moon or sun, stars, drifting ground mist */
const disc=new THREE.Sprite(new THREE.SpriteMaterial({map:T.dot,fog:false,depthWrite:false,transparent:true})),halo=new THREE.Sprite(new THREE.SpriteMaterial({map:T.glow,fog:false,depthWrite:false,transparent:true,opacity:.28,blending:THREE.AdditiveBlending}));disc.scale.set(9,9,1);halo.scale.set(52,52,1);disc.renderOrder=halo.renderOrder=-8;for(const o of[disc,halo]){o.position.set(52,40,-48);sky.add(o)}
const stars=(()=>{const g=new THREE.BufferGeometry(),v=[];for(let i=0;i<260;i++){const a=R()*6.28,h=.25+R()*.75,q=Math.sqrt(1-h*h*.9);v.push(Math.cos(a)*q*84,h*80,Math.sin(a)*q*84)}g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));const p=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:1.7,sizeAttenuation:false,fog:false,transparent:true,opacity:.55,depthWrite:false}));p.renderOrder=-8;sky.add(p);return p})();
const mist=[];for(let i=0;i<14;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:T.puff,transparent:true,depthWrite:false,opacity:.5}));m.scale.set(9+R()*6,2.6,1);m.u=[R()*40,R()*40,R()*6];scene.add(m);mist.push(m)}
function misty(){const t=performance.now()/1000,w=(q,b)=>b+((q-b)%40+40)%40;for(const m of mist){const x=w(m.u[0]+t*.35,cam.position.x-20),z=w(m.u[1]+t*.2,cam.position.z-20),d=Math.hypot(x-cam.position.x,z-cam.position.z);m.position.set(x,1+Math.sin(t*.3+m.u[2])*.15,z);m.material.opacity=.55*clamp((d-3)/5,0,1)*clamp((20-d)/5,0,1)}}
/* bursts: dust, sparks, splinters */
const FX=[];for(let i=0;i<70;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthWrite:false}));s.visible=false;s.l=0;scene.add(s);FX.push(s)}let fi=0;
function puff(o){const s=FX[fi=(fi+1)%FX.length],m=s.material;s.visible=true;s.l=s.L=o.l;s.v=o.v;s.gr=o.gr||0;s.s0=o.s;s.s1=o.s1??o.s;s.o=o.o??1;s.position.set(...o.p);m.map=o.add?T.glow:o.chip?T.dot:T.puff;m.blending=o.add?THREE.AdditiveBlending:THREE.NormalBlending;m.color.copy(C(o.c));m.rotation=R()*6;m.opacity=s.o;s.w=o.chip||o.add?1:.6;m.needsUpdate=true}
function puffs(dt){for(const s of FX){if(!s.visible)continue;if((s.l-=dt)<=0){s.visible=false;continue}const k=1-s.l/s.L;s.v[1]-=s.gr*dt;s.position.x+=s.v[0]*dt;s.position.y=Math.max(.05,s.position.y+s.v[1]*dt);s.position.z+=s.v[2]*dt;const q=s.s0+(s.s1-s.s0)*k;s.scale.set(q,q*s.w,1);s.material.opacity=s.o*(1-k)}}
const rv=(a,u=0)=>{const t=R()*6.28,q=a*(.4+R()*.6);return[Math.cos(t)*q,u*(.4+R()*.8),Math.sin(t)*q]},many=(n,f)=>{for(let i=0;i<n;i++)puff(f(i))};
const dustC=()=>THEME[map].snow?0xe8f2f8:map==='asylum'?0xb8bcaa:0x9a8a6c;
function fx(k,x,z){const dust=(n,y,s,v)=>many(n,()=>({p:[x+(R()-.5)*.6,y+R()*.3,z+(R()-.5)*.6],v:rv(v,.7),l:.5+R()*.5,s,s1:s*2.6,o:.6,c:dustC()})),sparks=(n,y,c,v=4)=>many(n,()=>({p:[x,y,z],v:rv(v,4),gr:11,l:.25+R()*.4,s:.13,s1:.03,c,add:1})),chips=(n,y,c)=>many(n,()=>({p:[x+(R()-.5)*1.2,y+R()*.5,z+(R()-.5)*1.2],v:rv(3,3.4),gr:11,l:.5+R()*.4,s:.11,s1:.06,c,chip:1}));
 if(k==='slam'){dust(9,.2,.7,2.6);chips(5,.8,0xb98d56)}if(k==='smash'){dust(8,.4,.7,2);chips(14,.7,0xa87c48)}if(k==='vault')dust(3,.1,.45,1);if(k==='dash')dust(7,.2,.5,2);if(k==='hit'){many(8,()=>({p:[x,1.2,z],v:rv(2.4,2),gr:9,l:.35+R()*.25,s:.1,s1:.05,c:0x7d1a12,chip:1}));puff({p:[x,1.2,z],v:[0,0,0],l:.16,s:.5,s1:1.6,o:.7,c:0xffe0c0,add:1})}
 if(k==='bones'){many(12,()=>({p:[x+(R()-.5)*.4,.6+R()*.6,z+(R()-.5)*.4],v:rv(2.6,3.2),gr:11,l:.6+R()*.4,s:.13,s1:.07,c:0xd8ceb0,chip:1}));dust(6,.4,.6,1.2);puff({p:[x,1.1,z],v:[0,0,0],l:.4,s:.8,s1:3.4,o:.8,c:0xff8a40,add:1})}if(k==='chest')many(9,()=>({p:[x+(R()-.5)*.5,.6,z+(R()-.5)*.3],v:rv(.5,1.4),l:.7+R()*.5,s:.12,s1:.03,c:0xffdf90,add:1}));if(k==='crows')many(4,()=>({p:[x,.4,z],v:rv(1.2,1.5),gr:2,l:.8,s:.08,s1:.05,c:0x15171c,chip:1}));if(k==='light')puff({p:[x,1.3,z],v:[0,0,0],l:.2,s:.5,s1:1.6,o:.9,c:0xfff2c8,add:1});
 if(k==='stun'){sparks(12,2.1,0xffd070);puff({p:[x,2,z],v:[0,0,0],l:.2,s:.6,s1:2.2,o:.8,c:0xffe8b0,add:1})}if(k==='boom'){sparks(18,1,0xffa040,5);dust(7,1,.8,1.6);puff({p:[x,1.1,z],v:[0,0,0],l:.3,s:1,s1:4.5,o:1,c:0xff9a40,add:1})}
 if(k==='gendone'){sparks(16,3.2,0xffe0a0,3);puff({p:[x,3.2,z],v:[0,0,0],l:.6,s:2,s1:8,o:.9,c:0xffe0a0,add:1})}if(k==='warp')many(10,()=>({p:[x+(R()-.5),.4+R()*1.6,z+(R()-.5)],v:rv(1,.5),l:.7+R()*.4,s:.9,s1:2,o:.7,c:0xd8e6e0}));if(k==='clank')sparks(6,1.2,0xffe0b0);if(k==='hook')sparks(5,2.4,0xffd0a0);if(k==='step')puff({p:[x,.1,z],v:rv(.3,.3),l:.45,s:.22,s1:.7,o:.4,c:dustC()})}
/* two real lights that move to whichever generators, gates or hatch are closest */
const PL=[0,1].map(()=>{const l=new THREE.PointLight(0xffffff,0,11,1.6);scene.add(l);return l});
function lightsAt(L,v,dt){L=L.map(q=>[Math.hypot(q[1]-v.x,q[3]-v.z),q]).filter(q=>q[0]<26).sort((a,b)=>a[0]-b[0]).slice(0,2).map(q=>q[1]);for(const l of PL)if(l.q){const n=L.find(q=>q[0]===l.q[0]);if(n){l.q=n;l.position.set(n[1],n[2],n[3]);L.splice(L.indexOf(n),1);l.on=1}else l.on=0}
 for(const l of PL){if(!l.on&&l.intensity<.04&&L.length){l.q=L.shift();l.on=1;l.position.set(l.q[1],l.q[2],l.q[3]);l.color.copy(C(l.q[4]))}const w=l.on&&l.q?l.q[5]:0;l.intensity+=(w-l.intensity)*Math.min(1,dt*7);if(l.on&&l.q)l.color.lerp(C(l.q[4]),.1)}}
let MS=[],MK=null,vm=null,W=null,map='yard',mt=0,tw=null,tp=null,tags=[],isFP=false,hid=null;const an=new Map();
const label=n=>{const c=document.createElement('canvas');c.width=256;c.height=48;const g=c.getContext('2d');g.font='700 30px "Barlow Semi Condensed",sans-serif';g.textAlign='center';g.lineWidth=6;g.strokeStyle='#0f1a1b';g.strokeText(n,128,34);g.fillStyle='#ece6d4';g.fillText(n,128,34);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,fog:false,depthWrite:false}));s.scale.set(1.5,.28,1);s.position.y=2.05;return s};
function wipe(){for(const b of beams)b.visible=false;for(const m of MS)scene.remove(m.g);if(MK)scene.remove(MK.g);if(vm)cam.remove(vm);vm=null;MS=[];MK=null;harp.visible=hatch.visible=false;scr.count=0;for(const f of FX)f.visible=false;for(const l of PL){l.intensity=0;l.q=null;l.on=0}an.clear();hid=null}
function setK(k){if(MK)scene.remove(MK.g);MK=killModel(k);MK.g.scale.setScalar(MK.s);MK.vis=1;scene.add(MK.g)}
function load(sim,me){wipe();W=sim.W;map=sim.G.map;tw=null;dress(W,map);for(const s of sim.S){const m=survModel(s.i);scene.add(m.g);MS.push(m);if(!s.bot&&me!==4&&s.i!==me)m.g.add(label(s.name))}setK(sim.G.kk);
 if(me===4){vm=new THREE.Group();const g=MK.rA.a.clone(true);vm.arm=g;const h=new THREE.Group();h.rotation.y=PI;h.add(g);vm.add(h);vm.scale.setScalar(sim.G.kk==='hush'?.8:.72);cam.add(vm)}}
function light(x,z){moon.position.set(x+14,26,z-10);moon.target.position.set(x,0,z);lamp.position.set(x,3.1,z)}
function draw(sim,dt,view,me,watch){const G=sim.G,K=sim.K,t=performance.now()/1000;
 sim.S.forEach((s,i)=>{const m=MS[i],g=m.g;g.visible=s.st!=='locker'&&s.st!=='dead'&&s.st!=='escaped'&&hid!==s;let p='run',y=0;if(s.v)p='vault';else if(s.st==='down')p='down';else if(s.st==='hooked'){p='hook';y=.35}else if(s.st==='carried')p='carried';else if(s.act)p=s.act.t==='unhook'?'run':'work';else if(s.sneak)p='crouch';
  let gx=s.x,gz=s.z,ga=s.yaw;if(s.st==='carried'){const k=MK.s,L=MK.kind==='hush'?.24:.32;gx=K.x+Math.cos(K.yaw)*L*k;gz=K.z-Math.sin(K.yaw)*L*k;y=(MK.hip.position.y+.6)*k-.86;ga=K.yaw+PI}
  /* glide between ground, shoulder and hook instead of jumping */
  if(m.was!==s.st){if(m.was&&(s.st==='carried'||s.st==='hooked'||m.was==='carried')&&m.at&&Math.hypot(m.at[0]-gx,m.at[2]-gz)<4){m.from=m.at;m.bl=0;m.bT=s.st==='carried'?.6:.4}m.was=s.st}
  if(m.from){m.bl+=dt/m.bT;const k=Math.min(1,m.bl),e=k*k*(3-2*k);gx=m.from[0]+(gx-m.from[0])*e;y=m.from[1]+(y-m.from[1])*e+(s.st==='carried'?Math.sin(k*PI)*.15:0);gz=m.from[2]+(gz-m.from[2])*e;ga=m.from[3]+Math.atan2(Math.sin(ga-m.from[3]),Math.cos(ga-m.from[3]))*e;if(k>=1)m.from=null}
  g.position.set(gx,y,gz);g.rotation.y=ga;m.at=[gx,y,gz,ga];m.hurt=s.st==='free'&&s.hp<2;m.aim=!!s.lit;{const k=s.item?s.item.k:'';if(m.ik!==k){m.ik=k;if(m.it)m.it.parent.remove(m.it);m.it=null;if(k){m.it=heldItem(k);m.rA.b.add(m.it)}}}pose(m,p,s.sp,dt);if(m.st&&s.sp>3.5&&g.visible&&Math.hypot(s.x-cam.position.x,s.z-cam.position.z)<16)fx('step',s.x,s.z)});
 const m=MK,b=K.busy&&K.busy.t;m.g.position.set(K.x,K.pose==='vault'?.3:0,K.z);m.g.rotation.y=K.yaw;m.g.visible=!isFP&&hid!==K;if(K.carry)pose(m,K.busy?'lift':'lug',K.sp,dt,K.busy&&K.busy.T?K.busy.e/K.busy.T:1);else pose(m,K.pose||'run',K.sp,dt,K.px||0);
 if(m.kind==='hush'){const want=b==='warp'?0:me===4&&!watch?1:K.st!=='chase'&&!K.carry?.42:1;m.vis+=(want-m.vis)*Math.min(1,dt*(b==='warp'?5:3));m.g.traverse(o=>{if(o.material&&o.material.transparent&&!o.isSprite)o.material.opacity=m.vis})}
 if(vm){vm.visible=isFP;const a=vm.arm,sw=K.pose==='swing',sm=K.pose==='smash',u=K.px||0,k=1-Math.exp(-dt*(sw?26:10));let rx=-1.15,rz=.12,px=-.42,py=-.12;if(sw){rx=u<.33?-2.5:-2.5+(u-.33)*3.6;rz=u<.33?-.1:.5}else if(sm)rx=-1.9+Math.abs(Math.sin(u*9))*1.2;else if(K.pose==='stun')rx=-.3;else if(K.carry)rx=-.7;else if(K.pose==='charge')rx=-1.5;const bob=Math.min(1,K.sp/4);a.rotation.x+=(rx+Math.sin(m.ph)*.05*bob-a.rotation.x)*k;a.rotation.z+=(rz-a.rotation.z)*k;a.position.set(px+Math.cos(m.ph)*.015*bob,py-.12+Math.abs(Math.sin(m.ph))*.02*bob,.35);a.children[2].rotation.x+=(-.35-a.children[2].rotation.x)*k}
 const f=Math.sin(K.yaw),h=Math.cos(K.yaw);stain.position.set(K.x+f*.9,2.2,K.z+h*.9);stain.target.position.set(K.x+f*4,0,K.z+h*4);stain.intensity=isFP?.8:m.kind==='hush'&&K.st!=='chase'?0:2.2;lamp.intensity=isFP?1.1:.5;
 for(const o of W.obs){const v=sim.W.obs[o.n];if(v.down){let a=an.get(o)||0;if(a<1){a=Math.min(1,a+dt*5);an.set(o,a);dropModel(o,a)}}if(v.gone)o.m.visible=false;if(o.x3)o.x3.visible=o.block>G.t}
 W.gens.forEach(g=>{if(g.done){if(!g.lit){g.lit=1;for(const[l,q]of g.bl){l.material.color.set(0xfff0c0);l.material.emissive.set(0xffd880);q.material.opacity=.6}}g.eng.position.y=.85+Math.sin(t*60)*.01;g.sp.material.opacity=0}else if(g.hot>G.t-.35){g.eng.position.y=.85+Math.sin(t*50)*.012;g.sp.material.opacity=R()<.2?.8:.1}else g.sp.material.opacity=0;if(g.boom>0){g.boom-=dt;g.sp.material.opacity=1;g.sp.scale.setScalar(4)}else g.sp.scale.setScalar(.9)});
 for(const e of W.gates){e.lt.forEach(([l,q],i)=>{const on=G.pw&&(e.open||e.p>i/3);l.material.emissive.set(on?0xff4020:0);q.material.opacity=on?.9:0});if(e.open)e.dr.forEach((d,i)=>d.position.x+=((i?2.9:-2.9)-d.position.x)*Math.min(1,dt*2))}
 {const L=[];W.gens.forEach((g,i)=>{if(g.done)L.push(['g'+i,g.x,3,g.z,0xffd08a,1.9]);else if(g.hot>G.t-.35)L.push(['h'+i,g.x,1.5,g.z,0xff9a48,.55+R()*.5])});if(G.pw)W.gates.forEach((e,i)=>L.push(['e'+i,e.x,3.2,e.s?N-4.2:4.2,e.open?0x9cffb8:0xff5a3a,1.5]));sim.S.forEach((q,i)=>{if(q.lit&&q.st==='free')L.push(['f'+i,q.x+Math.sin(q.yaw)*3,1.4,q.z+Math.cos(q.yaw)*3,0xfff0c4,1.7])});W.totems.forEach((q,i)=>{if(q.s&&q.s!=='x')L.push(['t'+i,q.x,1.5,q.z,0xff6a28,1+R()*.35])});if(G.hatch)L.push(['x',G.hatch.x,1,G.hatch.z,0x9fe8c8,1.3]);lightsAt(L,view,dt)}
 for(const L of[W.chests,W.totems,W.gens,W.hooks,W.lockers,W.obs])for(const q of L)if(q.m&&!(L===W.obs&&sim.W.obs[q.n].gone)){const d=Math.hypot(q.x-cam.position.x,q.z-cam.position.z),v=d<(L===W.gens?60:L===W.totems||L===W.chests?30:44);q.m.visible=v}
 for(const c of W.chests){c.a+=((c.open?1:0)-c.a)*Math.min(1,dt*5);c.lid.rotation.x=-c.a*1.9;c.gl.material.opacity=c.open?0:.16+Math.sin(t*2+c.x)*.06}
 for(const q of W.totems){const x=q.s==='x',lit=q.s&&!x;q.k.visible=!x;q.bits.visible=x;q.fl.forEach((f,i)=>{f.visible=lit;if(lit){const u=(t*1.5+i*.27)%1,z=q.s==='toll'?1.5:1;f.position.y=1+u*.75*z;f.material.opacity=(1-u)*.75;f.scale.setScalar((.75-u*.4)*z)}})}
 for(const c of W.crows){if(c.go){c.go=0;c.f=.01}if(c.f>0){c.f+=dt;const u=c.f,a=c.yaw+Math.sin(c.sd)*1.2;c.m.position.set(c.x+Math.sin(a)*u*4.5,u*3.1,c.z+Math.cos(a)*u*4.5);c.m.rotation.y=a;c.w[0].rotation.z=Math.sin(t*28)*.9;c.w[1].rotation.z=-Math.sin(t*28)*.9;c.m.visible=u<5;if(u>30){c.f=0;c.m.visible=true;c.m.position.set(c.x,0,c.z)}}else{c.w[0].rotation.z=1.35;c.w[1].rotation.z=-1.35;c.m.rotation.x=Math.max(0,Math.sin(t*2.2+c.sd)-.6)*1.3}}
 sim.S.forEach((s,i)=>{const q=beams[i],on=s.lit&&s.st==='free'&&MS[i].g.visible;q.visible=!!on;if(!on)return;const low=s.item&&s.item.c<1.8,fl=low&&R()<.25?.25:1;q.position.set(s.x+Math.sin(s.yaw)*.45-Math.cos(s.yaw)*.22,1.2,s.z+Math.cos(s.yaw)*.45+Math.sin(s.yaw)*.22);q.rotation.y=s.yaw;for(const m of q.children)m.material.opacity=m.o*fl});
 const pr=sim.proj;harp.visible=!!pr;if(pr){harp.position.set(pr.x,1.25,pr.z);harp.rotation.y=pr.a}hatch.visible=!!G.hatch;if(G.hatch)hatch.position.set(G.hatch.x,0,G.hatch.z);
 let n=0;for(const q of sim.trails){if(n>=120)break;const s=1-(G.t-q.t)/(sim.trailT||6.5);if(s<=0)continue;if(q.r===undefined)q.r=R()*6;D3.position.set(q.x,.025+n*.0002,q.z);D3.rotation.set(-PI/2,0,q.r);D3.scale.set(s,s,s);D3.updateMatrix();scr.setMatrixAt(n++,D3.matrix)}scr.count=n;scr.instanceMatrix.needsUpdate=true;
 light(view.x,view.z);falling(dt,map);misty();puffs(dt);sky.position.copy(cam.position);hid=null}
const D3=new THREE.Object3D();
function title(m,k){wipe();isFP=false;if(!tw||map!==m){const r=rng(11);let w=null;while(!w)w=layout(m,r);W=tw=w;map=m;dress(w,m);const fr=(x,z)=>w.g[I(x|0,z|0)]===0&&!w.soft[I(x|0,z|0)];tp=null;for(let i=0;i<4000&&!tp;i++){const x=6+R()*58|0,z=6+R()*56|0;let ok=1;for(let a=-2;a<3;a++)for(let b=-1;b<7;b++)if(!fr(x+a,z+b))ok=0;if(ok&&(i>2500||!fr(x,z-3)))tp={x:x+.5,z:z+.5}}tp=tp||{x:35,z:35}}setK(k)}
function titleFrame(dt){if(!MK||!tp)return;mt+=dt;const g=MK.g,p=cam.aspect<1,a=Math.sin(mt*.25)*.35,D=p?3.7:3.4;g.position.set(tp.x,0,tp.z);g.rotation.y=0;pose(MK,'run',0,dt);cam.position.set(tp.x+Math.sin(a)*D,1.15,tp.z+Math.cos(a)*D);cam.lookAt(tp.x+(p?0:.9),p?.75:1.3,tp.z);stain.position.set(tp.x-1.6,2.6,tp.z-2);stain.target.position.set(tp.x,1.2,tp.z);stain.intensity=5;lamp.intensity=.35;light(tp.x,tp.z+1);falling(dt,map);misty();puffs(dt);sky.position.copy(cam.position)}
window.HYW={scene,cam,rn,load,draw,title,titleFrame,fx,crow(i){const c=W&&W.crows[i];if(c)c.go=1},quality,pace,spark(i){const g=W&&W.gens[i];if(g)g.boom=.6},first(f,kick=0,dt=.016){isFP=f;const p=cam.aspect<1,w=(p?(f?80:74):(f?70:62))+kick,d=w-cam.fov;if(Math.abs(d)>.04){cam.fov+=Math.abs(d)>14?d:d*Math.min(1,dt*7);cam.updateProjectionMatrix()}},phase:()=>MK?MK.ph:0,hideBody(e,v){hid=v?e:null},steps(cb){MS.forEach((m,i)=>{if(m.st&&m.g.visible&&steps.S)cb(steps.S[i],false)});if(MK&&MK.st&&steps.K)cb(steps.K,true)}};
const steps={};const d0=HYW.draw;HYW.draw=(s,...a)=>{steps.S=s.S;steps.K=s.K;d0(s,...a)};
for(const k in mats)shared.add(mats[k]);
}
