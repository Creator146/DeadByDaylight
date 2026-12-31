/* Hollow Yard: game rules. Runs in the browser (solo) and in Node (online). No graphics here. */
(function(root){
const PI=Math.PI,clamp=(v,a,b)=>v<a?a:v>b?b:v,hyp=Math.hypot,R=Math.random,pick=(a,r=R)=>a[r()*a.length|0];
const angd=(a,b)=>{let d=(b-a)%(2*PI);if(d>PI)d-=2*PI;if(d<-PI)d+=2*PI;return d};
const dist=(a,b)=>hyp(a.x-b.x,a.z-b.z);
/* p: two powers and an ultimate. The ultimate charges from hits, hooks and time in chase. */
const KILLERS={
 foreman:{name:'The Foreman',he:'him',d:'He charges through pallets and slams the ground. Sidestep his charge into a wall to stun him.',terror:24,speed:1,p:[
  {n:'Charge',i:'p-foreman',cd:10,d:'Rush at double speed. Steer it. Smashes straight through pallets, but walls stun you.'},
  {n:'Slam',i:'slam',cd:16,d:'Hits the ground with your hammer. Everyone within 9 metres is slowed and shown, and nearby pallets break.'},
  {n:'Overtime',i:'rage',d:'10 seconds: faster, instant pallet breaks, and barely any pause after swinging.'}]},
 angler:{name:'The Angler',he:'him',d:'His harpoon reels you in, and he hides snares in the grass. Keep walls between you and watch your feet.',terror:20,speed:.97,p:[
  {n:'Harpoon',i:'p-angler',cd:8,d:'Throw it where you look. If it lands, you reel them in and hit them.'},
  {n:'Snare',i:'snare',cd:5,d:'Hide a trap on the ground, up to 5. Whoever steps in is stuck and shown to you.'},
  {n:'High Tide',i:'wave',d:'12 seconds: water floods the map. Everyone is slower and you see them all.'}]},
 neighbor:{name:'The Neighbor',he:'him',d:'The nicest gardener on the street, with a paper plate smile. If he watches you for too long, one snip of his shears downs you.',terror:20,speed:1,p:[
  {n:'Watch',i:'eye',cd:14,d:'9 seconds with no heartbeat and no red light. Stare at a survivor to expose them: one hit downs them.'},
  {n:'Frenzy',i:'dash',cd:16,d:'Sprint for 5 seconds, leap over pallets and vault fast. Each hit refreshes it, but only wounds.'},
  {n:'Bad Neighbor',i:'mask',d:'14 seconds: every hit downs, longer lunge, and you are faster.'}]},
 jack:{name:'The Timberman',he:'him',d:'A huge woodcutter who throws splitting axes across the map. Keep trees and walls between you.',terror:22,speed:.98,p:[
  {n:'Axe Throw',i:'axe',cd:5,d:'Throw it where you look. Fast, long range, and it hurts on contact.'},
  {n:'Axe Spin',i:'spin',cd:15,d:'Spin while moving and hit everyone close to you, even in a loop.'},
  {n:'Rain of Axes',i:'rage',d:'10 seconds: axes with almost no wait between throws.'}]},
 handy:{name:'The Handyman',he:'him',d:'He charges with a spinning road saw that downs you in one hit. Listen for the engine and get behind something.',terror:24,speed:1,p:[
  {n:'Road Saw',i:'saw',cd:13,d:'Rev up, then sprint. Whoever you hit goes straight down. Hard to steer, and walls stun you.'},
  {n:'Board Up',i:'pallet',cd:18,d:'Nail shut every window within 12 metres for 15 seconds. Only survivors are blocked.'},
  {n:'Overdrive',i:'rage',d:'12 seconds: the saw is ready again almost instantly and steers much better.'}]},
 hush:{name:'The Hush',he:'her',d:'She walks through walls unseen, and her scream gives you away. You barely hear her coming.',terror:9,speed:.98,p:[
  {n:'Phase',i:'p-hush',cd:14,d:'3 seconds: invisible, fast, and through walls. You only see scratch marks. Press again to step out.'},
  {n:'Shriek',i:'noise',cd:20,d:'Everyone within 30 metres stops what they are doing and is shown to you. Generators lose 5%.'},
  {n:'Nightfall',i:'moon',d:'12 seconds: survivors can barely see, hear no heartbeat, and you are faster.'}]}};
const ULT_T={foreman:10,angler:12,hush:12,neighbor:14,jack:10,handy:12};
const DIFF={easy:{name:'Easy',sp:4.25,see:20,memo:.4,turn:1.1,bot:.55},normal:{name:'Normal',sp:4.5,see:26,memo:.8,turn:1.6,bot:.75},hard:{name:'Brutal',sp:4.72,see:32,memo:1.2,turn:2.3,bot:1}};
const RUN=4,SNEAK=1.7,CRAWL=.8,GENS=5,GEN_TIME=33,HEAL_TIME=7,GATE_TIME=7,HOOK_T=50,DASH_CD=15;
/* something happens to everyone every 40 seconds or so */
const EVENTS={drop:{n:'Supply Drop',i:'chest',t:45,d:'A crate is falling. First one there gets what is inside.'},moon:{n:'Blood Moon',i:'moon',t:18,d:'The killer is faster, dashes recharge almost instantly, all points are doubled.'},surge:{n:'Power Surge',i:'gen',t:18,d:'Generators repair more than twice as fast, but the killer sees who is repairing.'},quake:{n:'Earthquake',i:'slam',t:5,d:'Every used pallet is back.'}},EK=Object.keys(EVENTS);
const PERKS={s:{
 nott:{n:'Not Today',d:'ACTIVE. When hurt, press it just before a hit lands: you take no damage and sprint away. Tires you for 30 seconds.',lv:1,i:'fist',ex:1},
 slick:{n:'Slick',d:'After a fast vault, sprint for 3 seconds. Tires you for 30 seconds.',lv:1,i:'vault',ex:1},
 hands:{n:'Quick Hands',d:'Repair generators 10% faster.',lv:1,i:'wrench'},
 routes:{n:'Way Out',d:'See windows and pallets around you through walls.',lv:1,i:'eye'},
 patch:{n:'Patch Up',d:'Heal yourself without a medkit, slowly.',lv:1,i:'heal'},
 wind:{n:'Second Burst',d:'Dash recharges in 10 seconds instead of 15.',lv:1,i:'dash'},
 start:{n:'Head Start',d:'When you start running from a standstill, sprint for 3 seconds. Tires you for 30 seconds.',lv:2,i:'run',ex:1},
 ghost:{n:'Ghost Step',d:'No scratch marks for 5 seconds after a vault or pallet drop.',lv:2,i:'sneak'},
 guard:{n:'Guardian',d:'People you rescue can\'t be hit for 9 seconds instead of 5.',lv:2,i:'hand'},
 stab:{n:'Last Stab',d:'If he picks you up within 40 seconds of leaving a hook, you stun him and get away. Once per hook.',lv:3,i:'claw'},
 lifeline:{n:'Lifeline',d:'When someone is hooked, see your team, and the killer if he stays near the hook.',lv:3,i:'hook'},
 feather:{n:'Light Feet',d:'Vault windows and pallets 25% faster.',lv:3,i:'vault'},
 unbroken:{n:'Unbroken',d:'Once per match, get back up from the ground by yourself.',lv:4,i:'fist'},
 quiet:{n:'Silent Pain',d:'You make no sound when hurt, and he spots you from less far away.',lv:4,i:'noise'},
 nose:{n:'Scavenger',d:'See chests through walls and open them twice as fast.',lv:4,i:'chest'},
 chill:{n:'Cold Blood',d:'This icon lights up when the killer is looking at you within 36 metres.',lv:5,i:'eye'},
 duo:{n:'Side by Side',d:'Repairing together makes you 15% faster instead of slower.',lv:5,i:'gen'},
 bones:{n:'Bone Reader',d:'See nearby totems through walls and break them 50% faster.',lv:5,i:'totem'},
 spirit:{n:'Team Spirit',d:'Heal others twice as fast for 60 seconds after a rescue.',lv:6,i:'heal'},
 tough:{n:'Toughness',d:'While hurt, you repair, heal and vault 10% faster.',lv:6,i:'rage'},
 surge:{n:'Last Surge',d:'When the gates get power, you heal and sprint.',lv:7,i:'gen'},
 stub:{n:'Stubborn',d:'Much better odds of pulling yourself off a hook.',lv:7,i:'hook'}},
k:{
 swing:{n:'Heavy Swing',d:'Recover from attacks 25% faster.',lv:1,i:'claw'},
 wreck:{n:'Wrecker',d:'Break pallets and damage generators 40% faster.',lv:1,i:'pallet'},
 bell:{n:'Dinner Bell',d:'After each hook you see every survivor for 5 seconds.',lv:1,i:'noise'},
 skull:{n:'Thick Skull',d:'Pallet and flare stuns end 45% sooner.',lv:1,i:'mask'},
 blood:{n:'Long Trail',d:'Scratch marks last twice as long.',lv:2,i:'eye'},
 climb:{n:'Quick Climb',d:'Climb through windows 30% faster.',lv:2,i:'vault'},
 sloppy:{n:'Dirty Blade',d:'Survivors take 35% longer to heal.',lv:2,i:'heal'},
 pop:{n:'Demolition',d:'After a hook, your next generator damage takes 30% instead of 12%.',lv:3,i:'gen'},
 ear:{n:'Keen Ear',d:'When a generator reaches 70% you are told where, and lose your heartbeat for 10 seconds.',lv:3,i:'noise'},
 lockup:{n:'Lockdown',d:'The three farthest generators can\'t be repaired for the first 40 seconds.',lv:3,i:'lock'},
 grip:{n:'Iron Grip',d:'Survivors break loose from your shoulder 35% slower.',lv:4,i:'hand'},
 mom:{n:'Momentum',d:'Every hit makes your next swings recover 4% faster, up to 32%.',lv:4,i:'rage'},
 back:{n:'Backlash',d:'Each hook drains 6% from every unfinished generator.',lv:5,i:'gen'},
 scent:{n:'Healer\'s Scent',d:'See survivors who are healing within 28 metres.',lv:5,i:'heal'},
 noway:{n:'No Way Out',d:'Gate switches take almost twice as long.',lv:6,i:'gate'},
 boots:{n:'Quiet Boots',d:'Your heartbeat reaches 30% less far.',lv:6,i:'sneak'},
 reach:{n:'Long Reach',d:'Your attack lunge goes 20% further.',lv:7,i:'dash'}}};
const ITEMS={medkit:{n:'Medkit',c:2},toolbox:{n:'Toolbox',c:2},light:{n:'Flashlight',c:9},smoke:{n:'Smoke Bomb',c:1},flare:{n:'Flare Gun',c:1}},IK=Object.keys(ITEMS);
const CURSE={haste:['Curse of Haste','The killer is faster until its burning totem is broken.'],decay:['Curse of Rust','Generators repair slower until its burning totem is broken.'],toll:['Last Toll','One hit downs you! Break the burning totem.']};
const okPerks=(L,w)=>Array.isArray(L)?[...new Set(L)].filter(k=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(PERKS[w],k)).slice(0,4):[];
const NAMES=['Rook','Mara','Otis','Wren'];

/* ---------- tiles: # wall  C second wall  W window  P pallet  G generator  H hook  L locker  T tree  B crate  c corn ---------- */
const TILES={
main:['','.#####WW#######.','.#......#.....#.','.#......#.....#.','.#......#..G..#.','.#......P.....W.','.#......P.....W.','.###..###.....#.','.#............#.','.#............#.','.#....L.......#.','..............#.','..............#.','.#######PP#####.'],
shack:['','..T..........H','...####WW####','...#........#','...#........#','...#...G....#','...#','...#','...#........#','...#L.......#','...#PP#######','','','..T...........T'],
lt:['','..CCCCWWCCCC','..C','..C','..C','..C....G','..W','..W........CC','..C.........C','............C','............C','.....H......C','.....CCCPPCCC','','T..............T'],
long:['','..T','','...##########','.......P','.......P','...##########','','','....G......T','','...CCCCWWCCCC','','.T...........H'],
junk:['','...CCCCC','............C','............C','...B.....G..C','...B........C','...CCC......P','............P','............C','..CCCCWWC...C','..C.........C','..C','..C..L......T','','......H'],
gym:['','','..########','..#......#','..#......P','..#......P','..W......####','..W.........#','..#....G....#','..#','..#','..#####WW####','','.T..........H'],
trees:['','.T.....T.....T','','....B.....T','....B','..T....CCC','.......C.....T','..T....P','.......P...G','.......C','...T...CCC..T','','..T......T','.....H','.............T'],
rail:['','','..CCCCCC','..CCCCCC..T','','........P#','........P','........#','..W######..G','..W','..#.....T','..#','..####PP###','','.T..........L'],
cabin:['','..T........T','..#####WW###','..#........#','..#..L.....#','..#........W','..P........W','..P....G...#','..#........#','..#........#','..###PP#####','','......H','.T..........T'],
corn:['','..ccccc..ccccc','..ccccc..ccccc','..cccc....cccc','..cc...CC..ccc','..cc...CP..ccc','........P','.....G..C','..cc....C..ccc','..cc.......ccc','..cccc....cccc','..ccccc..ccccc','..cccccH.ccccc'],
cornb:['','..cccccccccccc','..cccccccccccc','..ccT......ccc','..cc..CWWC..cc','..cc..C.....cc','......C..G','......C','..cc..CPPC..cc','..cc........cc','..ccc..H...ccc','..cccccccccccc','..cccccccccccc'],
ward:['','.######..######','.#....#..#....#','.#....#..#.L..#','.W....P..W....#','.W....P..W....#','.#....#..#....#','.###PP#..#PP###','','','.######WW######','','....G......H'],
wardb:['','..####PP####','..#........#','..#..G.....W','..#........W','..####..####','','','..####..####','..W........#','..W....L...#','..#........#','..####PP####','','.....H'],
hall:['','.##..##..##..##','.##..##..##..##','','','.##PP##..##WW##','.#...........##','','','.##......G...##','.##WW##..##PP##','','','.##..##..##..##','.##..##..##..##'],
rocks:['','...##......T','..####...##','..####..####','...##...PP##','....G...####','.........##','..T','.....##','....####WW###','...#####WW###','....###','.H.......T...L'],
ridge:['','..T......###','.........####','..####PP#####','..###','..##.....G','..WW..T','..WW......##','..##.....###','..####PP####','...##','','.T......H...T'],
maze:['','..####.CCCCCC','..#.........C','..#..CCPP...C','.....C......C','..#..C..G','..#..C......C','..#..CCCWW..C','..#.........C','..####PP##..C','','.H.........T'],
};
const MAPS={
 yard:{name:'Rail Yard',lay:['main','shack','lt','lt','lt','long','long','junk','junk','gym','gym','trees','trees','trees','rail','rail'],rails:true},
 camp:{name:'Pine Camp',lay:['main','cabin','cabin','cabin','cabin','trees','trees','trees','trees','trees','rocks','rocks','long','shack','maze','rail']},
 farm:{name:'Harrow Farm',lay:['main','shack','corn','corn','corn','cornb','cornb','cornb','corn','lt','lt','gym','trees','junk','long','cabin']},
 asylum:{name:'Old Asylum',lay:['main','ward','ward','ward','ward','wardb','wardb','wardb','hall','hall','hall','maze','maze','shack','gym','long']},
 frost:{name:'Frost Quarry',lay:['main','rocks','rocks','rocks','rocks','ridge','ridge','ridge','ridge','trees','trees','cabin','lt','long','gym','shack']}};
const N=70,OFF=3,I=(x,z)=>z*N+x,DIR=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuffle=(a,r)=>{for(let i=a.length;i-->1;){const j=r()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};

/* ---------- layout: same seed gives the same map on every device ---------- */
function layout(map,r){
 // cells: 0 free 1 wall 2 post/tree 3 window 4 dropped pallet 5 generator 6 locker 8 crate 9 gate 10 exit lane
 const w={g:new Uint8Array(N*N),kind:new Uint8Array(N*N),soft:new Uint8Array(N*N),obs:[],ob:{},gens:[],hooks:[],lockers:[],trees:[],crates:[],gates:[],cid:new Uint8Array(N*N)},g=w.g;
 for(let z=0;z<N;z++)for(let x=0;x<N;x++)if(x<OFF||z<OFF||x>=N-OFF||z>=N-OFF){g[I(x,z)]=1;w.kind[I(x,z)]=x===2||z===2||x===N-3||z===N-3?1:3}
 const L=shuffle(MAPS[map].lay.slice(),r),mi=L.indexOf('main'),c=pick([5,6,9,10],r);[L[mi],L[c]]=[L[c],L[mi]];
 const cg=[],ch={};
 L.forEach((n,t)=>{const rot=r()*4|0,fl=r()<.5;for(let v=0;v<16;v++)for(let q=0;q<16;q++){
   const k=(TILES[n][v]||'')[q]||'.';if(k==='.'||k===' ')continue;let a=fl?15-q:q,b=v;for(let i=0;i<rot;i++)[a,b]=[15-b,a];
   const x=OFF+(t%4)*16+a,z=OFF+(t>>2)*16+b,i=I(x,z);
   if(k==='#'||k==='C'){g[i]=1;w.kind[i]=k==='C'?2:1;w.cid[i]=t}
   if(k==='W'||k==='P')ch[i]=k;if(k==='W')g[i]=3;if(k==='c')w.soft[i]=1;
   if(k==='T'){g[i]=2;w.trees.push([x,z])}if(k==='B'){g[i]=8;w.crates.push([x,z])}
   if(k==='H'){g[i]=2;w.hooks.push({x:x+.5,z:z+.5,s:null})}if(k==='L'){g[i]=6;w.lockers.push({x:x+.5,z:z+.5,s:null})}if(k==='G')cg.push([x,z])}});
 for(const i0 of Object.keys(ch).map(Number).sort((a,b)=>a-b)){const k=ch[i0];if(!k)continue;let cs=null;
  for(const d of[1,N])if(ch[i0+d]===k){const A=g[i0-d]===1||g[i0+2*d]===1;if(A||!cs)cs=[i0,i0+d];if(A)break}
  if(!cs)return null;for(const q of cs)delete ch[q];const alongX=cs[1]-cs[0]===1,x=(cs[0]%N+cs[1]%N)/2+.5,z=((cs[0]/N|0)+(cs[1]/N|0))/2+.5;
  const o={t:k==='W'?'win':'pal',cs,x,z,alongX,down:false,gone:false,uses:0,block:0,n:w.obs.length};w.obs.push(o);for(const q of cs)w.ob[q]=o}
 shuffle(cg,r);const chosen=[];for(let md=17;chosen.length<7&&md>3;md-=2)for(const p of cg)if(chosen.length<7&&!chosen.includes(p)&&chosen.every(q=>hyp(p[0]-q[0],p[1]-q[1])>md))chosen.push(p);
 for(const[x,z]of chosen){g[I(x,z)]=5;w.gens.push({x:x+.5,z:z+.5,p:0,done:false,hot:-9})}
 for(const s of[0,1]){const x=12+(r()*42|0),z0=s?N-3:0;for(let z=0;z<3;z++)for(let q=0;q<4;q++){g[I(x+q,z0+z)]=(s?z===0:z===2)?9:10;w.kind[I(x+q,z0+z)]=0}
  w.gates.push({s,x:x+2,z:s?N-3:3,px:x-.7,pz:s?N-3.2:3.2,p:0,open:false,cells:[0,1,2,3].map(q=>I(x+q,s?N-3:2))});for(let q=-2;q<5;q++)if(g[I(x+q,s?N-4:3)])return null}
 const seen=new Uint8Array(N*N),st=[I(35,3)];if(g[st[0]])st[0]=I(OFF,OFF);if(g[st[0]])return null;seen[st[0]]=1;while(st.length){const i=st.pop();for(const d of[1,-1,N,-N])if(!seen[i+d]&&g[i+d]===0){seen[i+d]=1;st.push(i+d)}}
 w.seen=seen;const adj=p=>[[0,1,0],[1,0,PI/2],[0,-1,PI],[-1,0,-PI/2]].find(d=>seen[I((p.x|0)+d[0],(p.z|0)+d[1])]);
 if(w.gens.length<7||![...w.gens,...w.hooks,...w.lockers].every(adj)||w.hooks.length<5)return null;
 for(const h of w.hooks){const[a,b,y]=adj(h);h.yaw=y;h.hx=h.x+a*.85;h.hz=h.z+b*.85;h.fx=h.x+a;h.fz=h.z+b}
 for(const l of w.lockers){const[a,b,y]=adj(l);l.yaw=y;l.fx=l.x+a;l.fz=l.z+b}
 // chests, totems and crows. Props only go against a flat wall with open ground in front, so they never block a path.
 const spots=[];for(let z=5;z<N-5;z++)for(let x=5;x<N-5;x++){if(g[I(x,z)]||!seen[I(x,z)]||w.soft[I(x,z)])continue;let near=0;for(let a=-2;a<3&&!near;a++)for(let b=-2;b<3;b++){const c=g[I(x+a,z+b)];if(c>2)near=1}if(near)continue;
  for(const[a,b,y]of[[0,1,0],[1,0,PI/2],[0,-1,PI],[-1,0,-PI/2]]){if(g[I(x-a,z-b)]!==1)continue;let ok=1;for(let k=-1;k<2;k++)for(let q=0;q<3;q++)if(g[I(x+b*k+a*q,z+a*k+b*q)])ok=0;if(ok){spots.push([x,z,y]);break}}}
 shuffle(spots,r);const used=[],take=(n,md)=>{const o=[];for(;o.length<n&&md>2;md-=2)for(const p of spots)if(o.length<n&&o.every(q=>hyp(p[0]-q[0],p[1]-q[1])>md)&&used.every(q=>hyp(p[0]-q[0],p[1]-q[1])>3)){o.push(p);used.push(p)}return o};
 w.chests=take(4,22).map(([x,z,y])=>{g[I(x,z)]=5;return{x:x+.5,z:z+.5,yaw:y,open:false}});w.totems=take(5,20).map(([x,z,y])=>{g[I(x,z)]=5;return{x:x+.5,z:z+.5,yaw:y,s:''}});if(w.chests.length<4||w.totems.length<5)return null;
 w.crows=[];for(let i=0;i<900&&w.crows.length<9;i++){const x=6+(r()*58|0),z=6+(r()*58|0);if(!g[I(x,z)]&&seen[I(x,z)]&&!w.soft[I(x,z)]&&w.crows.every(q=>hyp(q.x-x,q.z-z)>11))w.crows.push({x:x+.5,z:z+.5,yaw:r()*6.28,up:-99})}
 return w}

function makeSim(o){ // o:{map,kk,dif,seed,surv:[{name,human}],khuman,kname}
 const rs=rng(o.seed);let W=null;for(let i=0;i<400&&!W;i++)W=layout(o.map,rs);if(!W)throw Error('no layout for '+o.map);
 const D=DIFF[o.dif],kd=KILLERS[o.kk];
 const hexOn=t=>W.totems.some(q=>q.s===t),pk=(e,id)=>e.perks.includes(id),rndP=w=>shuffle(Object.keys(PERKS[w]),rs).slice(0,2);W.totems[0].s='haste';W.totems[1].s='decay';
 const G={evt:null,evT:0,evN:32,t:0,kk:o.kk,map:o.map,dif:o.dif,left:GENS,pw:false,end:0,over:false,hatch:null,seed:o.seed};
 let ev=[],trails=[],proj=null;
 const tell=(s,...a)=>{if(!s.bot)ev.push([s.i,...a])},all=(...a)=>ev.push([-1,...a]),kt=(...a)=>{if(!K.bot)ev.push([4,...a])},sv=(...a)=>{for(const s of S)tell(s,...a)};
 const snd=(n,p,who)=>all('snd',n,+p.x.toFixed(1),+p.z.toFixed(1),who??0);
 /* big plays in quick succession multiply each other, up to x5 */
 const mult=(e,n)=>{if(n>=100){e.cb=G.t<(e.cbT||0)?Math.min(5,(e.cb||1)+1):1;e.cbT=G.t+13}return Math.round(n*(n>=100?e.cb:1)*(G.evt==='moon'?2:1))};
 const pts=(s,n,why)=>{const v=mult(s,n);s.score+=v;if(why)tell(s,'toast',why+(s.cb>1&&n>=100?'  x'+s.cb:''))},kp=n=>K.score+=mult(K,n);
 const free=(x,z)=>x>=0&&z>=0&&x<N&&z<N&&W.g[I(x,z)]===0;
 /* nav */
 function los(a,b){for(const q of W.smokes){const vx=b.x-a.x,vz=b.z-a.z,l2=vx*vx+vz*vz||1,u=clamp(((q.x-a.x)*vx+(q.z-a.z)*vz)/l2,0,1);if(hyp(a.x+vx*u-q.x,a.z+vz*u-q.z)<2.3&&l2>2.2)return false}const dx=b.x-a.x,dz=b.z-a.z,L=hyp(dx,dz),n=Math.ceil(L/.25);let corn=0;for(let i=1;i<n;i++){const j=I((a.x+dx*i/n)|0,(a.z+dz*i/n)|0),c=W.g[j];if(c===1||c===6||c===9)return false;if(W.soft[j]&&++corn>7)return false}return true}
 const solidFor=(c,k)=>c!==0&&!(c===10&&!k);
 function clear(x,z,k,r=.37){for(const a of[-r,r])for(const b of[-r,r]){const X=(x+a)|0,Z=(z+b)|0;if(X<0||Z<0||X>=N||Z>=N||solidFor(W.g[I(X,Z)],k))return false}return true}
 function walkClear(a,x,z,k){const dx=x-a.x,dz=z-a.z,n=Math.ceil(hyp(dx,dz)/.3);for(let i=1;i<=n;i++)if(!clear(a.x+dx*i/n,a.z+dz*i/n,k))return false;return true}
 function collide(e,k){for(let pass=0;pass<2;pass++){const X=e.x|0,Z=e.z|0;for(let z=Z-1;z<=Z+1;z++)for(let x=X-1;x<=X+1;x++){const c=x<0||z<0||x>=N||z>=N?0:W.g[I(x,z)];if(!solidFor(c,k))continue;
   let nx,nz,r=.38;if(c===2){nx=x+.5;nz=z+.5;r=.62}else{nx=clamp(e.x,x,x+1);nz=clamp(e.z,z,z+1)}
   let dx=e.x-nx,dz=e.z-nz,d=hyp(dx,dz);if(d<r){if(d<1e-4){dx=e.x-(x+.5);dz=e.z-(z+.5);if(Math.abs(dx)>Math.abs(dz)){e.x=dx>0?x+1+r:x-r}else e.z=dz>0?z+1+r:z-r;continue}e.x=nx+dx/d*r;e.z=nz+dz/d*r}}}
  e.x=clamp(e.x,.4,N-.4);e.z=clamp(e.z,.4,N-.4)}
 const gc=new Float32Array(N*N),from=new Int32Array(N*N);let hk=[],hv=[];
 const hpush=(v,k)=>{let i=hk.length;hk.push(k);hv.push(v);while(i){const p=i-1>>1;if(hk[p]<=k)break;hk[i]=hk[p];hv[i]=hv[p];i=p}hk[i]=k;hv[i]=v};
 const hpop=()=>{const r=hv[0],k=hk.pop(),v=hv.pop(),n=hk.length;if(n){let i=0;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&hk[c+1]<hk[c])c++;if(hk[c]>=k)break;hk[i]=hk[c];hv[i]=hv[c];i=c}hk[i]=k;hv[i]=v}return r};
 function route(a,tx,tz,k){const s=I(a.x|0,a.z|0),t=I(tx|0,tz|0);if(s===t)return[];gc.fill(1e9);hk=[];hv=[];gc[s]=0;from[s]=-1;hpush(s,0);const TX=tx|0,TZ=tz|0;let n=0;
  while(hk.length&&n++<5200){const i=hpop();if(i===t)break;const x=i%N,z=i/N|0,oi=W.g[i]===3||W.g[i]===4?W.ob[i]:null;
   for(let q=0;q<8;q++){const dx=DIR[q][0],dz=DIR[q][1],X=x+dx,Z=z+dz;if(X<0||Z<0||X>=N||Z>=N)continue;const j=I(X,Z),c=W.g[j];let w=q<4?1:1.414;const oj=c===3||c===4?W.ob[j]:null;
    if(oj){if(oj.t==='win'&&!k&&oj.block>G.t)continue;w+=k?(c===3?7:10):(c===3?2:3)}else if(solidFor(c,k))continue;
    if(oi||oj){const o=oj||oi;if(q>3||(o.alongX?dx:dz))continue}else if(q>3&&(solidFor(W.g[I(X,z)],k)||solidFor(W.g[I(x,Z)],k)))continue;
    const g=gc[i]+w;if(g<gc[j]){gc[j]=g;from[j]=i;hpush(j,g+Math.max(Math.abs(X-TX),Math.abs(Z-TZ)))}}}
  if(gc[t]>1e8)return null;const p=[];for(let i=t;i!==s;i=from[i])p.push(i);return p.reverse()}
 function nearFree(o,e){const X=o.x|0,Z=o.z|0;let b=null,bd=1e9;for(const[a,c]of DIR){if(free(X+a,Z+c)&&W.seen[I(X+a,Z+c)]){const p={x:X+a+.5,z:Z+c+.5},d=(e?dist(p,e):0)+(a&&c?.6:0);if(d<bd){bd=d;b=p}}}return b||{x:o.x,z:o.z}}
 function rndFree(f){for(let i=0;i<400;i++){const x=4+(R()*62|0),z=4+(R()*62|0);if(free(x,z)&&W.seen[I(x,z)]&&(!f||f({x:x+.5,z:z+.5})))return{x:x+.5,z:z+.5}}for(;;){const x=4+(R()*62|0),z=4+(R()*62|0);if(free(x,z)&&W.seen[I(x,z)])return{x:x+.5,z:z+.5}}}
 function goTo(e,tx,tz,sp,dt,k){
  if(hyp(tx-e.x,tz-e.z)<.22)return'there';let wx=tx,wz=tz;
  if(!walkClear(e,tx,tz,k)){e.rp=(e.rp||0)-dt;if(!e.path||e.rp<=0||hyp(e.gx-tx,e.gz-tz)>1.2){e.path=route(e,tx,tz,k);e.gx=tx;e.gz=tz;e.rp=.35+R()*.2;if(!e.path){e.path=[];return'stuck'}}
   const P=e.path;while(P.length&&hyp((P[0]%N)+.5-e.x,(P[0]/N|0)+.5-e.z)<.3)P.shift();if(!P.length){e.rp=0;return null}
   const isO=i=>W.g[i]===3||W.g[i]===4;if(isO(P[0])){const o=W.ob[P[0]];e.path=null;return o}
   let b=0;for(let i=1;i<Math.min(P.length,9);i++){if(isO(P[i])||!walkClear(e,(P[i]%N)+.5,(P[i]/N|0)+.5,k))break;b=i}if(b)P.splice(0,b);wx=(P[0]%N)+.5;wz=(P[0]/N|0)+.5}else e.path=null;
  stepTo(e,Math.atan2(wx-e.x,wz-e.z),Math.min(sp,hyp(wx-e.x,wz-e.z)/dt),dt,k);return null}
 function stepTo(e,a,sp,dt,k,turn=12){e.yaw+=angd(e.yaw,a)*Math.min(1,dt*turn);const ox=e.x,oz=e.z;e.x+=Math.sin(a)*sp*dt;e.z+=Math.cos(a)*sp*dt;collide(e,k);e.vx=(e.x-ox)/dt;e.vz=(e.z-oz)/dt;e.sp=hyp(e.vx,e.vz)}
 const side=(e,o)=>(o.alongX?e.z-o.z:e.x-o.x)>=0?1:-1;
 function startVault(e,o,T){const s=side(e,o),al=o.alongX?clamp(e.x,o.x-.55,o.x+.55):clamp(e.z,o.z-.55,o.z+.55);e.v={o,t:0,T,x0:e.x,z0:e.z,x1:o.alongX?al:o.x-s*1.05,z1:o.alongX?o.z-s*1.05:al};e.path=null;e.yaw=Math.atan2(e.v.x1-e.x,e.v.z1-e.z);snd('vault',e)}
 function stepVault(e,dt){const v=e.v;v.t+=dt;const k=Math.min(1,v.t/v.T);e.x=v.x0+(v.x1-v.x0)*k;e.z=v.z0+(v.z1-v.z0)*k;e.sp=3;e.vx=(v.x1-v.x0)/v.T;e.vz=(v.z1-v.z0)/v.T;if(k===1)e.v=null}

 W.smokes=[];W.crate=null;
 /* entities */
 const ent=()=>({x:0,z:0,yaw:0,sp:0,vx:0,vz:0,in:{a:0,m:0,sn:0,cy:0},score:0});
 const S=o.surv.map((q,i)=>({...ent(),i,name:q.name,hp:2,st:'free',hooks:0,ht:0,boost:0,inv:0,heal:0,act:null,tr:0,sneak:false,think:0,bot:!q.human,perks:q.human?okPerks(q.perks,'s'):rndP('s'),item:null,skill:D.bot*(.85+R()*.25),wt:0,dash:0,cd:0,slow:0,rev:0,exh:0,end:0,exp:0,mark:0,ds:0,wm:0,ubU:false,still:0,trap:null,tp:0,drag:false,stat:{dodges:0,jukes:0,stuns:0,gens:0,saves:0,chase:0,totems:0,chests:0}}));
 const K={...ent(),i:4,name:o.kname||kd.name,bot:!o.khuman,perks:o.khuman?okPerks(o.kperks,'k'):rndP('k').slice(0,1),st:'patrol',busy:null,tgt:null,seenT:-99,ls:null,pow:o.khuman?4:10,pow2:o.khuman?6:14,ult:0,ultT:0,quick:0,stalk:0,frz:0,mom:0,popT:0,hushT:0,warp:14,carry:null,chT:0,goal:null,ign:{},wig:0,pose:'run',px:0,stat:{hits:0,downs:0,hooks:0,kills:0,breaks:0}};
 {const c=rndFree(p=>p.x>10&&p.x<60&&p.z>10&&p.z<60);S.forEach((s,i)=>{const p=i===0?c:rndFree(q=>dist(q,c)>8&&dist(q,c)<30);s.x=p.x;s.z=p.z});const p=rndFree(q=>S.every(s=>dist(q,s)>15)&&dist(q,S[0])<32);K.x=p.x;K.z=p.z;K.goal0={x:S[0].x,z:S[0].z}}
 const trailT=pk(K,'blood')?13:6.5,rk=pk(K,'swing')?.75:1,lT=pk(K,'reach')?.66:.55,wk=pk(K,'wreck')?.6:1,ck=pk(K,'climb')?.7:1;
 W.traps=[];let trapId=0;const ulting=k=>o.kk===k&&K.ultT>G.t,om=()=>ulting('foreman')?.35:1,charge=v=>{if(K.ultT>G.t||K.ult>=1)return;K.ult=Math.min(1,K.ult+v);if(K.ult>=1)kt('toast',KILLERS[o.kk].p[2].n+' ready')};
 const mo=()=>pk(K,'mom')?1-Math.min(8,K.mom)*.04:1,tired=s=>G.t<s.exh,burst=(s,id,t)=>{if(tired(s))return;s.exh=G.t+30;s.boost=Math.max(s.boost,G.t+t);tell(s,'perk',id)};
 if(pk(K,'lockup'))for(const g of W.gens.slice().sort((a,b)=>dist(b,K)-dist(a,K)).slice(0,3))g.lock=40;
 const near=(e,d)=>dist(e,K)<d,alive=s=>s.st!=='dead'&&s.st!=='escaped';

 const f1=v=>Math.round(v*100)/100;
 /* survivor actions */
 const quietStep=s=>{if(pk(s,'ghost')){s.quiet=G.t+5;tell(s,'perk','ghost')}};
 function dropPallet(s,o){if(o.down||o.gone)return;quietStep(s);o.down=true;for(const c of o.cs)W.g[c]=4;snd('slam',o);
  const n=o.alongX?Math.abs(K.z-o.z):Math.abs(K.x-o.x),a=o.alongX?Math.abs(K.x-o.x):Math.abs(K.z-o.z),hit=n<1.45&&a<1.6&&K.busy?.t!=='stun'&&!K.v,sg=side(s,o);
  if(o.alongX&&Math.abs(s.z-o.z)<.9)s.z=o.z+sg*.95;if(!o.alongX&&Math.abs(s.x-o.x)<.9)s.x=o.x+sg*.95;
  if(n<.95&&a<1.4){const ks=hit?-sg:side(K,o);if(o.alongX)K.z=o.z+ks;else K.x=o.x+ks}
  for(const q of S)if(q!==s&&alive(q)&&!q.v)collide(q);
  if(hit){if(K.carry){const c=K.carry;release(c);tell(c,'toast','Saved by '+s.name)}stun(2.4);pts(s,200,'Pallet stun!');s.stat.stuns++}}
 function release(c){c.st='free';c.hp=1;c.x=K.x;c.z=K.z;c.inv=G.t+2.5;c.boost=G.t+3;K.carry=null;collide(c)}
 function stun(T){if(pk(K,'skull')&&T>1.5)T*=.55;K.stalk=K.frz=0;K.busy={t:'stun',T,e:0};K.v=null;snd('stun',K);kt('toast','Stunned');kt('shake',.4)}
 function hurt(s){if(s.inv>G.t||s.st!=='free')return false;if(s.end>G.t){s.end=0;s.act=null;s.inv=G.t+1.6;s.boost=G.t+2.6;snd('nott',s);tell(s,'perfect');pts(s,250,'NOT TODAY!');kt('toast','Not today');return true}
  s.act=null;freeTrap(s);s.drag=false;charge(.3);s.v=null;K.mom++;if(hexOn('toll')||s.exp>G.t||ulting('neighbor')||K.busy&&K.busy.saw)s.hp=1;if(K.frz>G.t){K.frz=G.t+4;if(s.hp<2&&s.exp<=G.t){s.inv=G.t+1.2;s.boost=G.t+1.5;snd('hit',s);snd('cry',s,s.i);kp(50);return true}}s.exp=0;s.mark=0;s.hp--;s.heal=0;s.inv=G.t+1.2;tell(s,'shake',.5);snd('hit',s);if(!pk(s,'quiet')||s.hp<1)snd(s.hp>0?'cry':'yell',s,s.i);kp(150);K.stat.hits++;
  if(s.hp>0){s.boost=G.t+2;tell(s,'toast','Injured','Speed burst! Break line of sight.');kt('toast','Hit')}
  else{s.st='down';K.stat.downs++;tell(s,'toast','Down','A teammate can pick you up.');for(const q of S)if(q!==s)tell(q,'say',s.name+' is down');kt('toast',s.name+' is down','Get close and pick them up.')}return true}
 function freeTrap(s){if(s.trap){W.traps=W.traps.filter(t=>t!==s.trap);s.trap=null;s.tp=0}}
 function hookIt(s,h){charge(.2);s.st='hooked';s.hook=h;h.s=s;s.hooks++;s.x=h.hx;s.z=h.hz;s.yaw=h.yaw;s.ht=s.hooks===1?HOOK_T:HOOK_T*.6;s.tries=3;snd('hook',h);snd('hookyell',s,s.i);kp(300);K.stat.hooks++;kt('toast','Hooked');K.leave={x:h.x,z:h.z,t:G.t+22};if(pk(K,'pop'))K.popT=G.t+45;if(pk(K,'back')){for(const g of W.gens)if(!g.done&&g.p>0)g.p=Math.max(0,g.p-.06);kt('perk','back')}if(pk(K,'bell')){kt('reveal',5);kt('perk','bell')}if(s.hooks>=3){die(s);return}tell(s,'toast','Hooked','Your team can save you. Or try to break free.');for(const q of S)if(q!==s)tell(q,'toast',s.name+' hooked','Follow the red marker to save them.')}
 function die(s){freeTrap(s);s.drag=false;if(s.hook){s.hook.s=null;s.hook=null}if(s.lk){s.lk.s=null;s.lk=null}if(K.carry===s)K.carry=null;s.st='dead';s.act=null;s.v=null;K.stat.kills++;K.score+=500;all('toast',s.name+' is gone');done(s)}
 function esc(s){if(!alive(s))return;s.st='escaped';s.act=null;pts(s,1000);all('say',s.name+' escaped');done(s)}
 function done(s){const a=S.filter(alive);tell(s,'done');if(!a.length){G.over=true;all('over');return}
  if(a.length===1&&!G.hatch&&!G.cook){const p=rndFree(q=>dist(q,a[0])>18&&dist(q,K)>12);G.hatch=p;tell(a[0],'toast','The hatch is open',"You're the last one. Find it.");kt('say','One left. The hatch has opened somewhere.')}}
 function freed(s,by){if(s.hook){const h=s.hook;h.s=null;const f=nearFree(h,by||s);s.x=f.x;s.z=f.z;s.hook=null}s.st='free';s.hp=1;s.heal=0;{const gd=by!==s&&pk(by,'guard');s.inv=G.t+(gd?9:5);if(gd)tell(by,'perk','guard')}s.boost=G.t+3;s.ds=G.t+40;snd('vault',s);if(by!==s){by.wm=G.t+60;pts(by,250,'Saved '+s.name);by.stat.saves++}tell(s,'toast','Free',"Run! You can't be hit for 5 seconds.");kt('say',s.name+' got off the hook.')}
 function workGen(s,g,dt){if(g.done||G.pw)return false;if(g.lock>G.t){tell(s,'say','The killer locked this one for now.');return false}const was=g.p;const c=S.filter(q=>q.act?.t==='gen'&&q.act.o===g).length;{let v=s.bot?1.16*s.skill:1;if(pk(s,'hands'))v*=1.1;if(hexOn('decay'))v*=.93;if(G.evt==='surge'){v*=2.3;if(!(s.rev>G.t+.5))s.rev=G.t+1.2}if(s.item&&s.item.k==='toolbox'){v*=1.6;spend(s,dt/11)}if(pk(s,'tough')&&s.hp<2)v*=1.1;g.p+=dt/GEN_TIME*v*(c>1?(pk(s,'duo')?1.15:.85):1);if(was<.7&&g.p>=.7&&pk(K,'ear')){K.hushT=G.t+10;kt('perk','ear');kt('ping',g.x,g.z);if(K.bot)K.noise={x:g.x,z:g.z,t:G.t}}}g.hot=G.t;
  if(g.p>=1){g.done=true;g.p=1;snd('gendone',g);G.left--;for(const q of S)if(q.act?.o===g){q.stat.gens++;pts(q,300)}if(G.left<=0&&!G.pw)power();else{sv('toast','Generator done',G.left+' more to go');kt('toast','They fixed one',G.left+' more and the gates get power.')}K.noise={x:g.x,z:g.z,t:G.t};kt('ping',g.x,g.z);return false}return true}
 function spend(s,c){s.item.c-=c;if(s.item.c<=.001){tell(s,'say',ITEMS[s.item.k].n+' used up.');s.item=null}}
 function power(){G.pw=true;G.left=0;snd('horn',K);{const d=W.totems.filter(q=>q.s==='');if(d.length){pick(d).s='toll';snd('curse',K);G.tollT=G.t+3}}for(const s of S)if(pk(s,'surge')&&s.st==='free'){s.hp=2;s.boost=G.t+4;tell(s,'perk','surge')}sv('toast','Gates have power','Get to a gate and open the switch.');kt('toast','Gates have power','Guard the gates.')}
 function workGate(s,e,dt){if(e.open||!G.pw)return false;e.p+=dt/GATE_TIME*(s.bot?.8:1)*(pk(K,'noway')?.55:1);if(e.p>=1){e.p=1;e.open=true;for(const c of e.cells)W.g[c]=10;snd('gate',e);all('toast','Gate open','The place collapses in 90 seconds.');if(!G.end)G.end=G.t+90;return false}return true}
 function workHeal(s,o,dt){if(o.st==='down'?o.hp>0:o.st!=='free'||o.hp>1)return false;if(dist(s,o)>2)return false;{const m=s.item&&s.item.k==='medkit';o.heal+=dt/HEAL_TIME*(s.bot?.8:1)*(m?1.6:1)*(pk(K,'sloppy')?.74:1)*(s.wm>G.t&&pk(s,'spirit')?2:1)*(pk(s,'tough')&&s.hp<2?1.1:1);if(m)spend(s,dt/HEAL_TIME*1.6)}if(o.heal>=1){o.heal=0;if(o.st==='down'){o.st='free';o.hp=1;o.inv=G.t+1}else o.hp=2;pts(s,100,'Healed '+o.name);tell(o,'toast','Patched up');return false}return true}
 function vaultObs(s,o){if(o.t==='win'){if(o.block>G.t)return;if(o.lastBy===s&&G.t-o.lastT<18)o.uses++;else o.uses=1;o.lastBy=s;o.lastT=G.t;if(o.uses>=3&&K.tgt===s){o.block=G.t+16;o.uses=0;tell(s,'say','That window is blocked for a bit. Move on.')}}{const fast=s.sp>2.5;startVault(s,o,(fast?.5:.85)*(pk(s,'feather')?.75:1)*(pk(s,'tough')&&s.hp<2?.9:1));if(fast&&pk(s,'slick'))burst(s,'slick',3.5)}quietStep(s);if(near(s,6))pts(s,25)}
 const obsAt=(s,o,r=1.35)=>{const n=o.alongX?Math.abs(s.z-o.z):Math.abs(s.x-o.x),a=o.alongX?Math.abs(s.x-o.x):Math.abs(s.z-o.z);return n<r&&a<1.15};
 function ctx(s){if(s.st==='down'&&pk(s,'unbroken')&&!s.ubU)return{t:'up',o:s,l:'Get up'};if(s.st==='free'&&s.trap)return{t:'snare',l:'Mash!'};if(s.drag)return null;if(s.st==='locker')return{t:'out',l:'Get out'};if(s.st==='carried')return{t:'wig',l:'Mash!'};if(s.st==='hooked')return s.tries>0?{t:'self',l:'Break free ('+s.tries+')'}:null;if(s.st!=='free'||s.v)return null;
  for(const o of W.obs)if(o.t==='pal'&&!o.gone&&!o.down&&obsAt(s,o,1.5)&&near(s,9))return{t:'drop',o,l:'Drop pallet'};
  for(const q of S)if(q!==s&&q.st==='hooked'&&dist(s,q)<1.9)return{t:'unhook',o:q,l:'Rescue'};
  for(const o of W.obs)if((o.t==='win'||o.down&&!o.gone)&&obsAt(s,o)&&o.block<=G.t)return{t:'vault',o,l:'Vault'};
  if(G.hatch&&dist(s,G.hatch)<1.5)return{t:'hatch',l:'Jump in'};
  for(const q of S)if(q!==s&&(q.st==='down'||q.st==='free'&&q.hp<2)&&dist(s,q)<1.7)return{t:'heal',o:q,l:'Heal'};
  for(const g of W.gens)if(!g.done&&!G.pw&&!(g.lock>G.t)&&dist(s,g)<1.75)return{t:'gen',o:g,l:'Repair'};
  if(G.pw)for(const e of W.gates)if(!e.open&&hyp(s.x-e.px,s.z-e.pz)<1.9)return{t:'gate',o:e,l:'Open gate'};
  if(W.crate&&W.crate.s===1&&dist(s,W.crate)<1.9)return{t:'crate',o:W.crate,l:'Grab it!'};
  for(const c of W.chests)if(!c.open&&dist(s,c)<1.75)return{t:'chest',o:c,l:'Open chest'};for(const q of W.totems)if(q.s!=='x'&&dist(s,q)<1.75)return{t:'totem',o:q,l:'Break totem'};
  for(const t of W.traps)if(!t.s&&dist(s,t)<1.9)return{t:'disarm',o:t,l:'Disarm'};
  for(const l of W.lockers)if(!l.s&&dist(s,l)<1.5)return{t:'hide',o:l,l:'Hide'};
  for(const o of W.obs)if(o.t==='pal'&&!o.gone&&!o.down&&obsAt(s,o,1.5))return{t:'drop',o,l:'Drop pallet'};
  if(s.hp<2&&canPatch(s))return{t:'patch',o:s,l:'Heal self'};
  return null}
 const canPatch=s=>pk(s,'patch')||s.item&&s.item.k==='medkit';
 function leaveLocker(s){s.st='free';s.x=s.lk.fx;s.z=s.lk.fz;s.lk.s=null;s.lk=null;snd('locker',s)}
 function use(i){if(G.over)return;if(i===4)return useK();const s=S[i],c=ctx(s);if(!c)return;
  if(c.t==='drop')dropPallet(s,c.o);if(c.t==='vault'){s.act=null;vaultObs(s,c.o)}if(c.t==='hatch')esc(s);
  if(c.t==='unhook')s.act={t:'unhook',o:c.o,p:0};
  if((c.t==='heal'||c.t==='gen'||c.t==='gate')&&!s.act)s.act={t:c.t,o:c.o};if((c.t==='chest'||c.t==='totem'||c.t==='patch'||c.t==='disarm'||c.t==='crate'||c.t==='up')&&!s.act)s.act={t:c.t,o:c.o,p:0};
  if(c.t==='hide'){s.act=null;s.st='locker';s.lk=c.o;c.o.s=s;s.x=c.o.x;s.z=c.o.z;s.sp=0;snd('locker',s);tell(s,'say','Hidden, unless the killer saw you get in.')}
  if(c.t==='out')leaveLocker(s);
  if(c.t==='snare'&&G.t-s.wt>.07){s.wt=G.t;s.tp+=.07}if(c.t==='wig'&&G.t-s.wt>.07){s.wt=G.t;K.wig+=pk(K,'grip')?.009:.014}
  if(c.t==='self'){s.tries--;const help=S.some(q=>q!==s&&q.st==='free');if(R()<(help?.12:.3)+(pk(s,'stub')?.22:0))freed(s,s);else{s.ht-=6;tell(s,'toast','Failed',s.tries+' tries left')}}}
 function dash(i){const s=S[i];if(!s||s.trap||s.drag||s.st!=='free'||s.v||G.t<s.cd)return;s.cd=G.t+(G.evt==='moon'?4:pk(s,'wind')?10:DASH_CD);s.act=null;s.dash=G.t+.34;s.inv=Math.max(s.inv,G.t+.42);snd('dash',s)}
 /* held item: medkit heals you, flashlight blinds a killer who is looking at you */
 /* the active perk: brace for a hit */
 function ability(i){const s=S[i];if(!s||!pk(s,'nott')||s.st!=='free'||s.hp>1||s.v||s.trap||s.drag||tired(s)||G.over)return;s.exh=G.t+30;s.end=G.t+.65;s.act=null;snd('brace',s);tell(s,'perk','nott')}
 function useItem(i){const s=S[i];if(!s||s.trap||s.drag||!s.item||s.st!=='free'||s.v||G.over)return;const k=s.item.k;
  if(k==='medkit'){if(s.hp<2&&!s.act)s.act={t:'patch',o:s,p:0};else if(s.hp>1)tell(s,'say','You are healthy. Save it, or heal a teammate faster with it.');return}
  if(k==='smoke'){W.smokes.push({x:f1(s.x),z:f1(s.z),t:G.t+6.5});snd('smoke',s);s.item=null;s.quiet=G.t+6.5;if(K.bot&&K.tgt===s&&dist(s,K)>1.6){K.st='patrol';K.tgt=null;K.goal=null;K.ign[s.i]=G.t+4;pts(s,150,'Lost '+kd.he);s.stat.jukes++}return}
  if(k==='flare'){const a=s.bot?Math.atan2(K.x-s.x,K.z-s.z):s.in.cy,d=dist(s,K);s.yaw=a;s.item=null;s.act=null;const hit=d<22&&Math.abs(angd(a,Math.atan2(K.x-s.x,K.z-s.z)))<.1+.8/Math.max(1,d)&&los(s,K)&&K.busy?.t!=='phase',e=hit?K:{x:s.x+Math.sin(a)*16,z:s.z+Math.cos(a)*16};snd('flare',s);all('tracer',f1(s.x),f1(s.z),f1(e.x),f1(e.z));if(hit){const c=K.carry;if(c)release(c);stun(3.6);pts(s,300,c?'Flare save!':'Direct hit!');s.stat.stuns++}return}
  if(k==='toolbox'){tell(s,'say','The toolbox works by itself while you repair.');return}
  if(s.act&&!s.lit)s.act=null;s.lit=!s.lit;snd('light',s)}
 /* flashlight: the battery drains while it is on, and the beam has to stay on the killer's face for a moment */
 const BLIND=.85;function shine(s,dt){if(!s.lit)return;if(!s.item||s.item.k!=='light'||s.st!=='free'||s.v||s.act||s.dash>G.t){s.lit=false;s.bp=0;return}
  const a=s.in.cy,d=dist(s,K);s.yaw=a;spend(s,dt);if(!s.item){s.lit=false;s.bp=0;snd('light',s);return}
  const on=d<11&&G.t>(K.noBl||0)&&Math.abs(angd(a,Math.atan2(K.x-s.x,K.z-s.z)))<.3&&Math.abs(angd(K.yaw,Math.atan2(s.x-K.x,s.z-K.z)))<1.15&&los(s,K)&&K.busy?.t!=='stun'&&K.busy?.t!=='blind'&&!K.v;
  s.bp=clamp((s.bp||0)+(on?dt:-dt*1.5),0,BLIND);if(s.bp<BLIND)return;s.bp=0;K.noBl=G.t+4;const c=K.carry;if(c){release(c);tell(c,'toast','Saved by '+s.name)}K.busy={t:'blind',T:c?2.4:1.9,e:0};kt('blind',c?2.4:1.9);if(K.bot){K.st='patrol';K.tgt=null;K.goal=null}pts(s,c?300:150,c?'Flashlight save!':'Blinded!');s.stat.stuns++}
 function curseGone(q,s){const k=q.s;q.s='x';snd('bones',q);if(s){s.stat.totems++;pts(s,k?250:150,k?CURSE[k][0]+' broken':'Totem broken')}if(k){for(const p of S)if(p!==s)tell(p,'say',CURSE[k][0]+' was broken.');kt('toast','Curse broken',CURSE[k][0]+' is gone.')}}
 function check(i,r){const s=S[i];if(!s||s.act?.t!=='gen'&&s.act?.t!=='heal'&&r)return;if(G.t-(s.ckT||-9)<.6)return;s.ckT=G.t;const A=s.act||s.lastAct;if(!A)return;
  if(r){pts(s,r>1?50:20);if(r>1){if(A.t==='gen')A.o.p=Math.min(.995,A.o.p+.07);else A.o.heal+=.12}}
  else{snd('boom',s);if(A.t==='gen'){A.o.p=Math.max(0,A.o.p-.08);all('spark',W.gens.indexOf(A.o))}K.noise={x:s.x,z:s.z,t:G.t};kt('ping',s.x,s.z);tell(s,'toast','Blown!','The killer heard that.')}}
 const speedOf=s=>s.st==='down'?CRAWL:(s.sneak?SNEAK:s.lit?2.6:RUN)*(s.boost>G.t?1.5:1)*(s.slow>G.t?.6:1)*(ulting('angler')?.86:1);
 const ultV=()=>(K.ultT>G.t?(o.kk==='foreman'?1.16:o.kk==='hush'?1.12:1):1)*(ulting('neighbor')?1.08:ulting('jack')||ulting('handy')?1.05:1)*(K.frz>G.t?1.3:1)*(K.stalk>G.t?.93:1)*(K.quick>G.t?1.14:1)*(G.evt==='moon'?1.08:1);
 // plain walking for a human; the client also calls this to predict its own movement
 function walk(e,dt){const q=e.in;if(e.i===4){const v=(e.carry?3.9:4.6*kd.speed)*(hexOn('haste')?1.02:1)*ultV();if(q.m)stepTo(e,q.a,v,dt,true);else e.sp=e.vx=e.vz=0;e.yaw=q.cy}
  else{e.sneak=!!q.sn;if(q.m)stepTo(e,q.a,speedOf(e),dt,false,14);else e.sp=e.vx=e.vz=0;if(e.lit)e.yaw=q.cy}}
 /* caught by a harpoon or a snare: true while the survivor can't act */
 function held(s,dt){if(s.drag){if(K.busy?.t!=='reel'){s.drag=false;collide(s);if(!clear(s.x,s.z,false,.2)){const f=nearFree(s);s.x=f.x;s.z=f.z}return false}s.act=s.v=null;s.sp=0;const d=dist(s,K),a=Math.atan2(K.x-s.x,K.z-s.z);s.yaw=a;const m=Math.min(10*dt,Math.max(0,d-1.1));s.x+=Math.sin(a)*m;s.z+=Math.cos(a)*m;if(d<1.35){s.drag=false;K.busy={t:'rest',T:1.7*rk*mo(),e:0};collide(s);hurt(s)}return true}
  if(s.trap){s.act=s.v=null;s.sp=s.vx=s.vz=0;s.tp+=dt*(s.bot?.24:.1);if(s.tp>=1){freeTrap(s);s.inv=Math.max(s.inv,G.t+.6);snd('snap',s)}return true}
  if(s.st==='free'&&!s.v&&s.dash<G.t)for(const t of W.traps)if(!t.s&&hyp(t.x-s.x,t.z-s.z)<.6){t.s=1;s.trap=t;s.tp=0;s.act=null;s.x=t.x;s.z=t.z;s.rev=G.t+4;snd('snap',s);snd('cry',s,s.i);tell(s,'toast','Snared!','Mash the button to get out.');kt('toast','Snare caught '+s.name);kt('ping',t.x,t.z);K.noise={x:t.x,z:t.z,t:G.t};kp(100);charge(.1);return true}
  return false}
 function playerStep(s,dt){if(held(s,dt))return;if(s.v)return stepVault(s,dt);if(s.dash>G.t)return stepTo(s,s.in.m?s.in.a:s.yaw,9.5,dt,false,30);if(s.in.m&&s.act){s.lastAct=s.act;s.act=null}if(s.act){s.lastAct=s.act;return doAct(s,dt)}{const go=s.in.m&&!s.in.sn&&s.st==='free';if(go&&s.still>.8&&pk(s,'start'))burst(s,'start',3);s.still=go?0:s.still+dt}walk(s,dt)}
 function doAct(s,dt){const A=s.act,o=A.o;let ok=true;s.sp=s.vx=s.vz=0;const tx=A.t==='gate'?o.px:o.x,tz=A.t==='gate'?o.pz:o.z;s.yaw+=angd(s.yaw,Math.atan2(tx-s.x,tz-s.z))*Math.min(1,dt*10);
  if(A.t==='gen')ok=workGen(s,o,dt);if(A.t==='heal')ok=workHeal(s,o,dt);if(A.t==='gate')ok=workGate(s,o,dt);
  if(A.t==='crate'){A.p+=dt/1.6;if(W.crate!==o||o.s!==1)ok=false;else if(A.p>=1){s.item={k:'flare',c:1};W.crate=null;if(G.evt==='drop')G.evt=null;snd('chest',o);pts(s,200,'Flare Gun!');tell(s,'say','One shot. Aim at the killer and fire to stun for almost 4 seconds.');for(const q of S)if(q!==s)tell(q,'say',s.name+' got the drop.');kt('toast','They got the flare gun','Watch out for '+s.name+'.');ok=false}}
  if(A.t==='up'){A.p+=dt/6;if(s.st!=='down')ok=false;else if(A.p>=1){s.ubU=true;s.st='free';s.hp=1;s.heal=0;s.inv=G.t+1.5;s.boost=G.t+2;tell(s,'perk','unbroken');pts(s,150,'Unbroken');ok=false}}
  if(A.t==='chest'){A.p+=dt/(pk(s,'nose')?3:6);if(o.open)ok=false;else if(A.p>=1){o.open=true;ok=false;snd('chest',o);const k=pick(IK.slice(0,4));s.item={k,c:ITEMS[k].c};s.stat.chests++;pts(s,100,ITEMS[k].n);tell(s,'say',{medkit:'Heals you, or teammates faster. Press the item button when hurt.',toolbox:'Repairs much faster while it lasts.',smoke:'Drop it in a chase. The killer can\'t see through the cloud.',light:'Tap to switch it on, then keep it on the killer\'s face. The battery drains while it is on.'}[k])}}
  if(A.t==='disarm'){A.p+=dt/1.6;if(!W.traps.includes(o)||o.s)ok=false;else if(A.p>=1){W.traps=W.traps.filter(t=>t!==o);snd('snap',o);pts(s,100,'Snare disarmed');ok=false}}
  if(A.t==='totem'){A.p+=dt/(pk(s,'bones')?6:9);if(o.s==='x')ok=false;else if(A.p>=1){curseGone(o,s);ok=false}}
  if(A.t==='patch'){const m=s.item&&s.item.k==='medkit';if(s.hp>1||!canPatch(s))ok=false;else{const v=dt/HEAL_TIME*(m?1.25:.5)*(pk(K,'sloppy')?.74:1);s.heal+=v;if(m)spend(s,v);if(s.heal>=1){s.heal=0;s.hp=2;ok=false;tell(s,'toast','Patched up')}}}
  if(A.t==='unhook'){A.p+=dt/1.1;if(o.st!=='hooked')ok=false;else if(A.p>=1){freed(o,s);ok=false}}if(!ok)s.act=null}

 /* bots */
 const dk0=s=>dist(s,K);
 function botStep(s,dt){
  if(held(s,dt))return;if(s.v){stepVault(s,dt);return}if(s.st==='down'){s.sp=0;if(pk(s,'unbroken')&&!s.ubU&&dk0(s)>8){s.upT=(s.upT||0)+dt/8;if(s.upT>=1){s.ubU=true;s.upT=0;s.st='free';s.hp=1;s.inv=G.t+1}}return}
  s.think-=dt;const dk=dist(s,K),chased=K.tgt===s&&K.st==='chase',danger=!K.carry&&K.busy?.t!=='stun'&&(chased&&dk<18||dk<9&&los(s,K));
  if(danger&&s.item&&s.item.k==='flare'&&dk<8&&los(s,K)&&K.busy?.t!=='stun'&&R()<dt*3)useItem(s.i);
  if(chased&&pk(s,'nott')&&s.hp<2&&!tired(s)&&K.busy?.t==='lunge'&&dk<2.3&&R()<dt*5*s.skill)ability(s.i);
  if(danger){s.act=null;s.sneak=false;if(pk(s,'start'))burst(s,'start',3);if(!s.flee||s.think<=0||dist(s,s.flee)<1){s.think=1.6;let b=null,bs=-1e9;for(let i=0;i<14;i++){const a=R()*6.3,r=7+R()*13,x=s.x+Math.sin(a)*r,z=s.z+Math.cos(a)*r;if(x<4||z<4||x>66||z>66||!free(x|0,z|0)||!W.seen[I(x|0,z|0)])continue;const q={x,z},an=Math.abs(angd(Math.atan2(K.x-s.x,K.z-s.z),a)),sc=dist(q,K)-dist(q,s)*.4+an*4+(los(q,K)?0:5)+R()*3;if(sc>bs){bs=sc;b={x:(x|0)+.5,z:(z|0)+.5}}}s.flee=b||rndFree();s.path=null}
   for(const o of W.obs)if(o.t==='pal'&&!o.down&&!o.gone&&dk<3.6&&dk>1&&obsAt(s,o,1.3)&&side(s,o)!==side(K,o)&&R()<dt*9*s.skill){dropPallet(s,o);return}
   mv(s,s.flee,dt);return}
  s.flee=null;if(s.act){doAct(s,dt);if(s.act&&(s.act.t!=='gen'||s.think>0))return}
  if(s.think<=0||!s.job){s.think=2.5+R()*2;s.job=chooseJob(s);if(s.act&&s.act.o!==s.job?.o)s.act=null;if(s.act)return}
  const j=s.job;if(!j){s.sp=0;return}s.sneak=dk<12&&!chased&&!G.pw;
  const o=j.o;if(j.t==='gen'&&(o.done||G.pw)||j.t==='unhook'&&o.st!=='hooked'||j.t==='heal'&&!(o.st==='down'||o.st==='free'&&o.hp<2)||j.t==='gate'&&o.open||j.t==='totem'&&o.s==='x'||j.t==='crate'&&W.crate!==o){s.job=null;s.sp=0;return}
  if(j.t==='exit'){if(mv(s,{x:o.x+(s.i-1.5)*.4,z:o.s?N-.6:.6},dt)==='there'||(o.s?s.z>N-1.6:s.z<1.6))esc(s);return}
  if(j.t==='hatch'){if(dist(s,G.hatch)<1.2)esc(s);else mv(s,G.hatch,dt);return}
  if(j.t==='crate'&&o.s===0){if(dist(s,o)<3){s.sp=0;return}mv(s,o,dt);return}const q=j.t==='gate'?{x:o.px,z:o.pz}:o,rg=j.t==='gate'?1.5:1.6;if(dist(s,q)<rg){s.act={t:j.t,o,p:0};return}
  mv(s,j.t==='gate'?{x:(o.px|0)+.5,z:o.s?N-3.5:3.5}:o.st==='free'||o.st==='down'?o:nearFree(o,s),dt)}
 function mv(s,t,dt){const r=goTo(s,t.x,t.z,speedOf(s),dt,false);if(r&&r.cs){vaultObs(s,r);if(!s.v)s.job=s.flee=null}if(r==='stuck'){s.job=s.flee=null;s.sp=0}return r}
 function chooseJob(s){const fr=q=>S.some(p=>p!==s&&p.bot&&p.job?.o===q);
  if(W.crate&&dist(s,W.crate)<26&&dist(K,W.crate)>9&&!fr(W.crate)&&!s.item&&(K.bot===false||!S.some(q=>!q.bot&&alive(q)&&dist(q,W.crate)<40)))return{t:'crate',o:W.crate};
  if(G.hatch&&S.filter(alive).length===1)return{t:'hatch'};
  for(const q of S)if(q.st==='hooked'&&(!fr(q)||q.ht<20)&&(dist(K,q)>8||K.tgt&&K.tgt!==q||q.ht<25))return{t:'unhook',o:q};
  for(const q of S)if(q!==s&&q.st==='down'&&!fr(q)&&dist(K,q)>10&&dist(s,q)<34)return{t:'heal',o:q};
  if(G.pw){const tq=W.totems.find(q=>q.s==='toll'&&dist(s,q)<22&&dist(K,q)>15&&!S.some(p=>p!==s&&p.job?.o===q));if(tq&&!G.end)return{t:'totem',o:tq};const o=W.gates.filter(e=>e.open).sort((a,b)=>dist(s,a)-dist(s,b))[0];if(o)return{t:'exit',o};const a=W.gates.slice().sort((a,b)=>dist(s,a)-dist(K,a)*.7-dist(s,b)+dist(K,b)*.7)[0];return{t:'gate',o:a}}
  for(const q of S)if(q!==s&&q.st==='free'&&q.hp<2&&!fr(q)&&K.tgt!==q&&dist(s,q)<15&&dist(K,q)>13)return{t:'heal',o:q};
  {const q=W.totems.find(q=>q.s&&q.s!=='x'&&dist(s,q)<(q.s==='toll'?40:15)&&dist(K,q)>13&&!S.some(p=>p!==s&&p.job?.o===q));if(q)return{t:'totem',o:q}}
  let b=null,bs=1e9;for(const g of W.gens)if(!g.done&&!(g.lock>G.t)){const c=S.filter(p=>p!==s&&(p.act?.o===g||p.job?.o===g)).length,v=dist(s,g)+c*16-g.p*22+(dist(K,g)<14?26:0);if(v<bs){bs=v;b=g}}return b&&{t:'gen',o:b}}

 /* killer, shared */
 const kSpeed=()=>{let v=D.sp*kd.speed*(hexOn('haste')?1.02:1);if(K.st==='chase'&&K.chT>14)v*=1+Math.min(.09,(K.chT-14)*.004);if(K.st==='patrol')v*=.88;return v*ultV()};
 function pickUp(d){if(pk(d,'stab')&&d.ds>G.t){d.ds=0;K.carry=d;release(d);stun(3);tell(d,'perk','stab');pts(d,250,'LAST STAB!');kt('say','Last Stab: they fought back.');return}d.act=null;d.st='carried';K.carry=d;K.wig=0;K.busy={t:'rest',T:.9,e:0};K.tgt=null;K.st='patrol';snd('vault',d);tell(d,'toast','Wiggle!','Mash the button to break loose.');kt('say','Take them to a hook, fast.')}
 function wiggle(dt){const s=K.carry;K.wig+=dt*(s.bot?.035:.045)*(pk(K,'grip')?.65:1);if(K.wig<1)return false;release(s);stun(2.6);pts(s,200,'Broke loose!');kt('toast','They broke loose');return true}
 function miss(s){if(s){pts(s,150,'Juked!');s.stat.jukes++}}
 function grab(s){leaveLocker(s);s.hp=0;s.st='down';snd('smash',s);snd('hit',s);snd('yell',s,s.i);K.stat.downs++;tell(s,'toast','Dragged out','The killer found you.')}
 function breakPal(q){q.gone=true;for(const c of q.cs)W.g[c]=0;K.stat.breaks++;K.score+=50;snd('smash',q)}
 const show=(s,t)=>{s.rev=Math.max(s.rev,G.t+t)};
 function settle(k){if(clear(k.x,k.z,true)&&W.seen[I(k.x|0,k.z|0)])return;let b=null,bd=1e9;for(let z=4;z<66;z++)for(let x=4;x<66;x++)if(!W.g[I(x,z)]&&W.seen[I(x,z)]){const d=hyp(x+.5-k.x,z+.5-k.z);if(d<bd){bd=d;b=[x+.5,z+.5]}}k.x=b[0];k.z=b[1]}
 function phaseOut(k){settle(k);k.path=null;k.quick=G.t+1.6;snd('phaseout',k);k.busy={t:'rest',T:k.bot?.55:.25,e:0}}
/* dash through a swing or a charge at the last moment */
 function dodged(k,b,rad){for(const q of S)if(q.st==='free'&&q.dash>G.t&&dist(q,k)<rad&&!q.bot){q.cd=Math.min(q.cd,G.t+2);q.inv=Math.max(q.inv,G.t+1);q.boost=G.t+1.6;q.stat.dodges++;stun(1.6);tell(q,'perfect');pts(q,300,'PERFECT DODGE');kt('toast','They dodged it');return true}return false}
 function busyStep(dt){const k=K,b=k.busy,hu=!k.bot,q0=k.in;b.e+=dt;k.sp=0;k.vx=k.vz=0;const u=b.e/b.T,end=b.e>=b.T;
  if(b.t==='lunge'){k.pose='swing';k.px=u;const s=b.s,tr=hu?3:D.turn,ta=hu?q0.cy:Math.atan2(s.x-k.x,s.z-k.z);b.a+=clamp(angd(b.a,ta),-tr*dt,tr*dt);stepTo(k,b.a,hu&&!q0.m&&u<.9?3:u<.25?3.6:6.3,dt,true,25);
   if(u>.12&&dodged(k,b,2.3))return;if(u>.3)for(const q of S)if(q.st==='free'&&dist(q,k)<(hu?1.5:1.3)&&Math.abs(angd(k.yaw,Math.atan2(q.x-k.x,q.z-k.z)))<(hu?.85:.75)&&los(k,q)&&hurt(q)){k.busy={t:'rest',T:(q.hp>0?2.5:1.2)*rk*mo()*(om()<1?.55:1),e:0,w:1};k.chT=0;return}
   if(end){k.busy={t:'rest',T:1.35*rk*mo()*(om()<1?.5:1),e:0,w:1};if(!s||s.st==='free'&&dist(s,k)<5)miss(s)}return}
  if(b.t==='rest'){k.pose='run';if(hu){if(q0.m)stepTo(k,q0.a,1.8,dt,true);k.yaw=q0.cy}else if(b.w&&k.tgt)stepTo(k,Math.atan2(k.tgt.x-k.x,k.tgt.z-k.z),1.2,dt,true,4)}
  if(b.t==='stun')k.pose='stun';if(b.t==='blind'){k.pose='stun';if(hu){if(q0.m)stepTo(k,q0.a,2,dt,true);k.yaw=q0.cy}}
  if(b.t==='kick'){k.pose='smash';k.px=b.e;if(end){b.o.p=Math.max(0,b.o.p-(K.popT>G.t?.3:.12));if(K.popT>G.t){K.popT=0;kt('perk','pop')}snd('boom',b.o);all('spark',W.gens.indexOf(b.o));k.score+=50;k.stat.breaks++}}
  if(b.t==='crush'){k.pose='smash';k.px=b.e;if(end&&W.crate===b.o){W.crate=null;if(G.evt==='drop')G.evt=null;k.ult=1;kp(200);snd('smash',k);kt('toast','Ultimate charged!');sv('say','The killer smashed the supply drop.')}}
  if(b.t==='spin'){k.pose='swing';k.px=.5;const a=hu?(q0.m?q0.a:null):k.tgt?Math.atan2(k.tgt.x-k.x,k.tgt.z-k.z):null;if(a!==null)stepTo(k,a,5,dt,true);if(hu)k.yaw=q0.cy;if(dodged(k,b,2.2))return;if(u>.18)for(const q of S)if(q.st==='free'&&!b.h.includes(q.i)&&dist(q,k)<2.2&&los(k,q)&&hurt(q))b.h.push(q.i);if(end){k.busy={t:'rest',T:b.h.length?1.6:.9,e:0};return}}
  if(b.t==='board'){k.pose='smash';k.px=b.e;if(hu)k.yaw=q0.cy;if(end){let n=0;for(const q of W.obs)if(q.t==='win'&&dist(q,k)<12){q.block=G.t+15;n++}snd('smash',k);kt('say',n?n+' windows nailed shut.':'No windows close enough.');for(const s of S)if(dist(s,k)<20)tell(s,'say','He nailed the windows shut!')}}
  if(b.t==='search'){k.pose='smash';k.px=b.e;if(end){const s=b.o.s;snd('locker',b.o);if(s)grab(s);else kt('say','Empty.')}}
  if(b.t==='smash'){k.pose='smash';k.px=b.e;if(end){b.o.gone=true;for(const c of b.o.cs)W.g[c]=0;k.stat.breaks++;k.score+=50;snd('smash',k)}}
  if(b.t==='wind'){k.pose='charge';k.yaw=hu?q0.cy:k.yaw+angd(k.yaw,Math.atan2(b.s.x-k.x,b.s.z-k.z))*Math.min(1,dt*7);if(end){k.busy={t:'rush',T:b.saw?(hu?3.2:2.4):hu?2.6:1.9,e:0,s:b.s,a:k.yaw,saw:b.saw};return}}
  if(b.t==='rush'){k.pose='charge';const tr=b.saw?(hu?(ulting('handy')?1.8:1):.6):hu?1.7:.75;b.a+=clamp(angd(b.a,hu?q0.cy:Math.atan2(b.s.x-k.x,b.s.z-k.z)),-tr*dt,tr*dt);for(const q of W.obs)if(q.t==='pal'&&!q.gone&&obsAt(k,q,q.down?1.35:.9))breakPal(q);stepTo(k,b.a,b.saw?10.4:hu?9.6:9,dt,true,30);
   for(const q of S)if(q.st==='free'&&dist(q,k)<1.2&&hurt(q)){k.busy={t:'rest',T:2.6,e:0,w:1};return}
   if(dodged(k,b,2.1))return;if(k.sp<4.5&&b.e>.08){const w=b.s;stun(hu?1.3:2.2);if(w){pts(w,200,'Into the wall!');w.stat.jukes++}return}if(end){k.busy={t:'rest',T:1.6,e:0};if(!hu)miss(b.s);return}}
  if(b.t==='aim'){k.pose='swing';k.px=u*.33;if(hu)b.a=k.yaw=q0.cy;else{const d=dist(k,b.s);b.a=Math.atan2(b.s.x+b.s.vx*d/22-k.x,b.s.z+b.s.vz*d/22-k.z);k.yaw+=angd(k.yaw,b.a)*Math.min(1,dt*9)}if(end){proj={x:k.x+Math.sin(b.a)*.6,z:k.z+Math.cos(b.a)*.6,a:b.a,t:0,s:b.s,h:o.kk==='jack'?1:0};snd('throw',k);k.busy={t:'rest',T:o.kk==='jack'?.45:.9,e:0};return}}
  if(b.t==='reel'){k.pose='swing';k.px=.2;const s=b.s;if(s)k.yaw+=angd(k.yaw,Math.atan2(s.x-k.x,s.z-k.z))*Math.min(1,dt*10)}
  if(b.t==='slam'){k.pose='slam';k.px=u;if(hu)k.yaw=q0.cy;if(u>.62&&!b.hit){b.hit=1;snd('slam2',k);all('ring',+k.x.toFixed(1),+k.z.toFixed(1),9);for(const s of S){const d=dist(s,k);if(d<18)tell(s,'shake',d<9?.6:.25);if(d<9&&alive(s)&&s.st!=='hooked'){show(s,4);if(s.st==='free'&&s.inv<=G.t){s.slow=G.t+2.6;s.act=null;tell(s,'say','Slowed by the slam!');k.score+=50}}}for(const q of W.obs)if(q.t==='pal'&&q.down&&!q.gone&&dist(q,k)<6)breakPal(q);for(const g of W.gens)if(!g.done&&g.p>0&&dist(g,k)<9){g.p=Math.max(0,g.p-.08);all('spark',W.gens.indexOf(g))}}}
  if(b.t==='place'){k.pose='slam';k.px=.62+u*.3;if(hu)k.yaw=q0.cy;if(end){const x=k.x+Math.sin(k.yaw)*.9,z=k.z+Math.cos(k.yaw)*.9,q=free(x|0,z|0)?{x,z}:{x:k.x,z:k.z};if(W.traps.filter(t=>!t.s).length>4)W.traps.splice(W.traps.findIndex(t=>!t.s),1);W.traps.push({x:f1(q.x),z:f1(q.z),s:0,id:++trapId});snd('place',k)}}
  if(b.t==='shriek'){k.pose='stun';if(hu)k.yaw=q0.cy;if(u>.5&&!b.hit){b.hit=1;snd('shriek',k);all('ring',+k.x.toFixed(1),+k.z.toFixed(1),30);let n=0;for(const s of S)if(alive(s)&&s.st!=='hooked'&&dist(s,k)<30){n++;show(s,4);tell(s,'shake',.4);if(s.st==='free'){if(s.act){s.act=null;tell(s,'say','Her scream broke your focus!')}snd('cry',s,s.i)}if(k.bot&&s.st==='free'&&(!k.noise||dist(s,k)<dist(k.noise,k)))k.noise={x:s.x,z:s.z,t:G.t+.8}}for(const g of W.gens)if(!g.done&&dist(g,k)<30)g.p=Math.max(0,g.p-.05);kt('say',n?n+' found.':'Nobody close enough.')}}
  if(b.t==='phase'){k.pose='run';let a=null,v=8.4;if(hu){if(q0.m)a=q0.a;k.yaw=q0.cy}else{const s=b.s;if(s.st!=='free'||dist(s,k)<2.4){phaseOut(k);return}a=Math.atan2(s.x+s.vx*.5-k.x,s.z+s.vz*.5-k.z);k.yaw=a;v=7}
   if(a!==null){k.x=clamp(k.x+Math.sin(a)*v*dt,3.6,N-3.6);k.z=clamp(k.z+Math.cos(a)*v*dt,3.6,N-3.6);k.sp=v}if((b.w=(b.w||0)-dt)<0){b.w=.3;all('wisp',+k.x.toFixed(1),+k.z.toFixed(1))}if(end){phaseOut(k);return}}
  if(b.t==='roar'){k.pose='stun';if(end){k.ult=0;k.ultT=G.t+ULT_T[o.kk]}}
  if(b.t==='warp'&&end){snd('warp',k);k.x=b.to.x;k.z=b.to.z;k.path=null;k.goal=null;snd('warp',k)}
  if(end)k.busy=null}
 function projStep(dt){if(!proj)return;const p=proj;p.t+=dt;{const v=p.h?27:22;p.x+=Math.sin(p.a)*v*dt;p.z+=Math.cos(p.a)*v*dt}const c=W.g[I(clamp(p.x|0,0,N-1),clamp(p.z|0,0,N-1))];
  for(const s of S)if(s.st==='free'&&hyp(s.x-p.x,s.z-p.z)<.7&&s.inv<=G.t){proj=null;if(p.h){if(hurt(s))K.pow=Math.min(K.pow,2);return}s.drag=true;s.act=s.v=null;freeTrap(s);K.busy={t:'reel',T:2.4,e:0,s};snd('reel',s);tell(s,'toast','Hooked by the harpoon!');kt('toast','Got one');return}
  if(c===1||c===2||c===5||c===6||c===9||p.t>1){if(p.s)miss(p.s);snd('clank',p);proj=null}}

 /* killer, human */
 function ctxK(){const k=K;if(k.v||k.busy)return null;if(k.carry){for(const h of W.hooks)if(!h.s&&dist(k,h)<2.1)return{t:'hook',o:h,l:'Hook'};return null}
  for(const s of S)if(s.st==='down'&&dist(s,k)<1.8)return{t:'pick',o:s,l:'Pick up'};
  if(W.crate&&W.crate.s===1&&dist(k,W.crate)<2)return{t:'crush',o:W.crate,l:'Smash it!'};
  for(const o of W.obs)if(obsAt(k,o)){if(o.t==='win')return{t:'vault',o,l:'Climb'};if(o.down&&!o.gone)return k.frz>G.t?{t:'vault',o,l:'Leap'}:{t:'smash',o,l:'Break'}}
  for(const g of W.gens)if(!g.done&&!G.pw&&g.p>.02&&dist(k,g)<1.8)return{t:'kick',o:g,l:'Damage'};
  for(const l of W.lockers)if(dist(k,l)<1.6)return{t:'search',o:l,l:'Search'};return null}
 function useK(){const c=ctxK(),k=K;if(!c)return;k.yaw=c.t==='vault'?k.yaw:Math.atan2(c.o.x-k.x,c.o.z-k.z);
  if(c.t==='hook'){const s=k.carry;k.carry=null;hookIt(s,c.o);k.busy={t:'rest',T:1.2,e:0}}if(c.t==='pick')pickUp(c.o);if(c.t==='vault')startVault(k,c.o,(k.frz>G.t?.55:1.35)*ck);
  if(c.t==='crush')k.busy={t:'crush',T:.9,e:0,o:c.o};if(c.t==='smash')k.busy={t:'smash',T:2*wk*om(),e:0,o:c.o};if(c.t==='kick')k.busy={t:'kick',T:1.4*wk,e:0,o:c.o};if(c.t==='search')k.busy={t:'search',T:.9,e:0,o:c.o}}
 function attack(){const k=K;if(G.over||k.busy||k.v||k.carry||G.t<2)return;k.stalk=0;let b=null;for(const s of S)if(s.st==='free'&&dist(s,k)<4&&(!b||dist(s,k)<dist(b,k)))b=s;k.busy={t:'lunge',T:lT*(ulting('neighbor')?1.25:1),e:0,a:k.in.cy,s:b};snd('swing',k)}
 function kpower(n){const k=K,P=KILLERS[o.kk].p;if(G.over||k.v||G.t<2)return;if(k.busy&&k.busy.t==='phase'){if(k.busy.e>.4)phaseOut(k);return}if(k.busy||k.carry)return;
  if(n===3){if(k.ult<1||k.ultT>G.t)return;ultimate();return}
  if(n===2){if(k.pow2>0)return;k.pow2=P[1].cd;if(o.kk==='foreman')k.busy={t:'slam',T:.95,e:0};if(o.kk==='angler'){k.busy={t:'place',T:.7,e:0}}if(o.kk==='neighbor'){k.frz=G.t+5;k.stalk=0;snd('dash',k);sv('say','He is in a frenzy!')}if(o.kk==='jack'){k.busy={t:'spin',T:1.7,e:0,h:[]};snd('swing',k)}if(o.kk==='handy')k.busy={t:'board',T:.9,e:0};if(o.kk==='hush')k.busy={t:'shriek',T:1.1,e:0};return}
  if(k.pow>0)return;k.pow=P[0].cd;
  if(o.kk==='foreman'){k.busy={t:'wind',T:.45,e:0,s:null};snd('charge',k)}if(o.kk==='angler')k.busy={t:'aim',T:.35,e:0,s:null};if(o.kk==='hush'){k.busy={t:'phase',T:3.2,e:0};snd('warp',k)}
  if(o.kk==='neighbor'){k.stalk=G.t+9;kt('say','Stare at survivors to expose them. Attacking ends it.')}if(o.kk==='jack'){k.busy={t:'aim',T:.3,e:0,s:null};if(ulting('jack'))k.pow=.7}if(o.kk==='handy'){k.busy={t:'wind',T:.85,e:0,s:null,saw:1};snd('rev',k);if(ulting('handy'))k.pow=2}}
 function ultimate(){const k=K,P=KILLERS[o.kk].p[2];k.busy={t:'roar',T:.9,e:0};snd('ult',k);for(const s of S)tell(s,'toast',P.n,{foreman:'He is faster and pallets barely slow him. Break line of sight!',angler:'The map floods. You are slower and he sees you!',hush:'Darkness. You will not hear her coming.',neighbor:'Every hit downs you. RUN.',jack:'He throws without stopping. Get behind a wall!',handy:'His road saw never stops. Stay close to corners!'}[o.kk]);kt('toast',P.n+'!')}
 const tick=(k,dt)=>{if(k.stalk>G.t)for(const s of S)if(s.st==='free'&&s.exp<=G.t&&dist(s,k)<30&&Math.abs(angd(k.yaw,Math.atan2(s.x-k.x,s.z-k.z)))<(k.bot?.7:.3)&&los(k,s)){s.mark+=dt/(k.bot?4:2.2);if(s.mark>=1){s.mark=0;s.exp=G.t+22;snd('curse',s);tell(s,'toast','EXPOSED','One hit will down you for 22 seconds.');kt('toast',s.name+' is exposed','One hit downs them.');charge(.1)}}
  k.pow-=dt;k.pow2-=dt;if(k.st==='chase')charge(dt/70)};
 function humanK(dt){const k=K;tick(k,dt);let b=null;for(const s of S)if(s.st==='free'&&dist(s,k)<15&&los(k,s)&&(!b||dist(s,k)<dist(b,k)))b=s;if(b&&!k.carry){if(k.tgt!==b)k.chT=0;k.tgt=b;k.st='chase';k.seenT=G.t}else if(k.st==='chase'&&(k.carry||G.t-k.seenT>3)){k.st='patrol';if(k.tgt&&k.tgt.st==='free')pts(k.tgt,150,'Lost '+kd.he);k.tgt=null}
  if(k.st==='chase'&&k.tgt){k.tgt.stat.chase+=dt;k.chT+=dt}
  if(k.v){k.pose='vault';return stepVault(k,dt)}if(k.carry&&wiggle(dt))return;if(k.busy)return busyStep(dt);k.pose=k.carry?'lug':'run';walk(k,dt)}

 /* killer, AI */
 function sees(s){if(s.st!=='free'||s.inv-G.t>2)return false;const d=dist(s,K),ch=K.tgt===s&&K.st==='chase';let r=D.see;if(s.sneak)r*=ch?.7:.38;if(s.act)r*=.75;if(pk(s,'quiet')&&s.hp<2)r*=.7;if(d>r)return false;if(d>3.2&&Math.cos(angd(K.yaw,Math.atan2(s.x-K.x,s.z-K.z)))<(ch?-.2:.25))return false;return los(K,s)}
 function goKill(t,v,dt){const k=K,r=goTo(k,t.x,t.z,v,dt,true);if(r==='stuck'){k.goal=null;k.sp=0;if(k.st==='chase'&&G.t-k.seenT>.5)k.seenT-=1}
  if(r&&r.cs){if(r.t==='win'||k.frz>G.t)startVault(k,r,(k.frz>G.t?.55:1.35)*ck);else{k.busy={t:'smash',T:2.1*wk*om(),e:0,o:r};k.yaw=Math.atan2(r.x-k.x,r.z-k.z)}}return r}
 function killerStep(dt){const k=K;
  if(k.v){k.pose='vault';stepVault(k,dt);return}
  if(k.busy){busyStep(dt);return}
  k.pose=k.carry?'lug':'run';tick(k,dt);k.warp-=dt;
  if(k.carry){const s=k.carry;if(wiggle(dt))return;const h=k.hk&&!k.hk.s?k.hk:k.hk=W.hooks.filter(h=>!h.s).sort((a,b)=>dist(a,k)-dist(b,k))[0],f={x:h.fx,z:h.fz};
   if(goKill(f,3.9,dt)==='there'||dist(k,h)<1.5){k.carry=null;hookIt(s,h);k.busy={t:'rest',T:1.6,e:0};k.st='patrol';k.tgt=null;k.goal=null;k.hk=null}return}
  const dn=S.filter(s=>s.st==='down'&&dist(s,k)<(k.st==='chase'?7:30)).sort((a,b)=>dist(a,k)-dist(b,k))[0];
  if(dn&&!(k.st==='chase'&&k.tgt&&dist(k.tgt,k)<4)){if(dist(dn,k)<1.3){k.hk=null;pickUp(dn)}else goKill(dn,kSpeed(),dt);return}
  let b=null,bs=1e9;for(const s of S)if(sees(s)){const v=dist(s,k)-(s===k.tgt?5:0)-(s.hp<2?2:0)+((k.ign[s.i]||0)>G.t?40:0);if(v<bs){bs=v;b=s}}
  if(b){if(k.st!=='chase'||k.tgt!==b){if(k.tgt!==b)k.chT=0;k.tgt=b;k.st='chase'}k.seenT=G.t;k.ls={x:b.x,z:b.z};k.tt=G.t}
  if(k.st==='chase'){const s=k.tgt;k.chT+=dt;s.stat.chase+=dt;const lost=G.t-k.seenT;
   if(s.st==='locker'&&lost<8&&k.sawIn!==false){if(lost<1.6||k.sawIn){k.sawIn=true;if(dist(k,s.lk)<1.6){grab(s);k.sawIn=undefined;return}goKill({x:s.lk.fx,z:s.lk.fz},kSpeed(),dt);return}}k.sawIn=undefined;
   if(s.st!=='free'&&s.st!=='locker'){k.st='patrol';k.tgt=null;k.goal=null;return}
   const d=dist(k,s);
   if(lost<.15){
    if(d<2.15&&walkClear(k,k.x+(s.x-k.x)*.5,k.z+(s.z-k.z)*.5,true)){k.busy={t:'lunge',T:lT*(ulting('neighbor')?1.25:1),e:0,a:Math.atan2(s.x+s.vx*.16-k.x,s.z+s.vz*.16-k.z),s};snd('swing',k);return}
    if(k.ult>=1&&k.ultT<G.t&&d<14&&d>3.5){ultimate();return}
    if(o.kk==='foreman'){if(k.pow<0&&d>5&&d<15&&walkClear(k,s.x,s.z,true)){k.busy={t:'wind',T:.75,e:0,s};snd('charge',k);k.pow=13;return}
     if(k.pow2<0&&d>2.6&&d<7.5&&(k.chT>7||W.obs.some(q=>q.t==='pal'&&q.down&&!q.gone&&dist(q,k)<2.6))){k.busy={t:'slam',T:1.15,e:0};k.pow2=24;return}}
    if(o.kk==='neighbor'){if(k.pow<0&&d>8){k.stalk=G.t+7;k.pow=22;return}if(k.pow2<0&&d>3.5&&d<13&&(k.stalk<G.t)){k.frz=G.t+5;k.pow2=24;snd('dash',k)}}
    if(o.kk==='jack'){if(k.pow<0&&d>4.5&&d<17){k.busy={t:'aim',T:ulting('jack')?.4:.6,e:0,s};k.pow=ulting('jack')?1.4:8;return}if(k.pow2<0&&d<2.9&&k.chT>6){k.busy={t:'spin',T:1.7,e:0,h:[]};k.pow2=22;snd('swing',k);return}}
    if(o.kk==='handy'){if(k.pow<0&&d>5&&d<16&&walkClear(k,s.x,s.z,true)){k.busy={t:'wind',T:1.05,e:0,s,saw:1};snd('rev',k);k.pow=ulting('handy')?4:17;return}if(k.pow2<0&&k.chT>5&&W.obs.some(q=>q.t==='win'&&dist(q,s)<6)){k.busy={t:'board',T:1.1,e:0};k.pow2=28;return}}
    if(o.kk==='angler'){if(k.pow<0&&d>4.5&&d<15){k.busy={t:'aim',T:.65,e:0,s};k.pow=10;return}}
    if(o.kk==='hush'&&k.pow<0&&d>5&&d<18&&(k.chT>5||!walkClear(k,s.x,s.z,true))){k.busy={t:'phase',T:2.6,e:0,s};k.pow=23;snd('warp',k);return}
    goKill({x:s.x+s.vx*.18,z:s.z+s.vz*.18},kSpeed(),dt);return}
   if(lost<D.memo&&s.st==='free'){k.ls={x:s.x,z:s.z};goKill(s,kSpeed(),dt);return}
   let tp=null,tn=k.tt;for(const t of trails)if(t.t>tn&&hyp(t.x-k.x,t.z-k.z)<7){tn=t.t;tp=t}
   if(tp){k.tt=tn-.01;k.ls={x:tp.x,z:tp.z};k.lx=G.t}
   if(lost>7||!tp&&lost>2&&dist(k,k.ls)<.8&&G.t-(k.lx||0)>1.4){k.st='patrol';k.goal=rndFree(q=>dist(q,k)<13&&dist(q,k)>5);k.gT=G.t+7;pts(s,150,'Lost '+kd.he);s.stat.jukes++;k.ign[s.i]=G.t+2;k.tgt=null;return}
   if(dist(k,k.ls)>.5)goKill(k.ls,kSpeed()*.96,dt);else{k.yaw+=dt*4;k.sp=0}return}
  if(k.goal0&&G.t>4){k.goal=nearFree(rndFree(q=>dist(q,k.goal0)<9),k);k.gT=G.t+16;k.goal0=null}
  if(ulting('angler')){const q=S.filter(s=>s.st==='free').sort((a,b)=>dist(a,k)-dist(b,k))[0];if(q)k.goal=nearFree(q,k)}
  if(o.kk==='angler'&&k.pow2<0&&G.t>8&&(W.obs.some(q=>dist(q,k)<1.9)||W.gens.some(g=>!g.done&&dist(g,k)<2.4))&&!W.traps.some(t=>dist(t,k)<4)){k.busy={t:'place',T:1,e:0};k.pow2=22;return}
  if(o.kk==='neighbor'&&k.pow<0&&G.t>6){k.stalk=G.t+9;k.pow=24}
  if(o.kk==='hush'&&k.pow2<0&&G.t>20){k.busy={t:'shriek',T:1.3,e:0};k.pow2=34;return}
  if(k.noise&&G.t-k.noise.t<1){k.goal=nearFree(k.noise,k);k.gT=G.t+14;k.noise=null}
  if(!k.goal||G.t>k.gT||dist(k,k.goal)<1){k.gT=G.t+18;let q;const far=q=>!(k.leave&&k.leave.t>G.t&&hyp(q.x-k.leave.x,q.z-k.leave.z)<13);
   if(G.pw)q=pick(W.gates.filter(far))||W.gates[0];else{const gs=W.gens.filter(g=>!g.done&&far(g)).map(g=>[g.p*26-dist(g,k)*.35+R()*16,g]).sort((a,b)=>b[0]-a[0]);q=gs[0]&&gs[0][1]}
   k.goal=q&&R()>.25?nearFree(q.px?{x:q.x,z:q.s?N-4:3}:q,k):rndFree();
   if(o.kk==='hush'&&k.warp<0&&dist(k,k.goal)>18){const g=k.goal;k.busy={t:'warp',T:1.1,e:0,to:rndFree(q=>dist(q,g)<12&&dist(q,g)>6&&S.every(s=>dist(q,s)>5))};k.warp=20;return}}
  goKill(k.goal,kSpeed(),dt)}

 function events(dt){while(W.smokes.length&&W.smokes[0].t<G.t)W.smokes.shift();const c=W.crate;if(c&&c.s===0&&G.t>c.l){c.s=1;snd('crateland',c);all('ring',c.x,c.z,5);if(K.bot&&K.st!=='chase'&&R()<.7)K.noise={x:c.x,z:c.z,t:G.t}}
  if(G.evt&&G.t>G.evT){if(G.evt==='drop')W.crate=null;G.evt=null}
  if(G.evt||G.t<G.evN||G.end)return;let L=EK.filter(k=>k!==G.last&&(k!=='surge'||!G.pw)&&(k!=='quake'||W.obs.filter(q=>q.down).length>2));const k=L[R()*L.length|0]||'moon',E=EVENTS[k];G.last=k;G.evt=k;G.evT=G.t+E.t;G.evN=G.evT+22+R()*14;all('event',k);snd('event',K);
  if(k==='drop'){const a=S.filter(alive),q=rndFree(q=>q.x>12&&q.x<58&&q.z>12&&q.z<58&&a.some(s=>dist(q,s)<24)&&dist(q,K)>10);W.crate={x:q.x,z:q.z,s:0,l:G.t+5}}
  if(k==='quake'){for(const q of W.obs)if(q.t==='pal'&&(q.down||q.gone)){if(!q.gone)for(const c of q.cs)W.g[c]=0;q.down=q.gone=false}for(const s of S)tell(s,'shake',1);kt('shake',1)}}
 function step(dt){if(G.over)return;G.t+=dt;
  for(const s of S){if(s.st==='hooked'){s.sp=0;s.ht-=dt;if(s.ht<=0)die(s);continue}if(s.st==='carried'){s.x=K.x;s.z=K.z;s.yaw=K.yaw;s.sp=0;continue}if(!alive(s)||s.st==='locker')continue;
   if(s.bot){s.lit=false;botStep(s,dt)}else{playerStep(s,dt);shine(s,dt)}if(G.over)return;
   if(s.st==='free'&&!s.sneak&&s.sp>3){for(const c of W.crows)if(G.t>c.up&&hyp(c.x-s.x,c.z-s.z)<2.4){c.up=G.t+30;all('crow',W.crows.indexOf(c));snd('crows',c);K.noise={x:c.x,z:c.z,t:G.t};kt('ping',c.x,c.z)}}if(s.st==='free'&&!s.sneak&&s.sp>3&&G.t>(s.quiet||0)&&(s.tr-=dt)<0){s.tr=.3;const q={x:s.x+(R()-.5)*.5,z:s.z+(R()-.5)*.5,t:G.t};trails.push(q);all('tr',+q.x.toFixed(1),+q.z.toFixed(1))}
   if(s.st==='free'&&(s.z<1.4||s.z>N-1.4))esc(s)}
  while(trails.length&&G.t-trails[0].t>trailT)trails.shift();
  events(dt);if(K.bot){if(G.t>2)killerStep(dt)}else humanK(dt);projStep(dt);
  if(G.tollT&&G.t>G.tollT){G.tollT=0;if(hexOn('toll')){sv('toast',...CURSE.toll);kt('toast','Last Toll','One hit downs anyone until they break the totem.')}}
  /* nobody left who could save anyone: don't make people sit through the timers */
  {const a=S.filter(alive);if(a.length&&a.every(s=>s.st==='down'&&!(pk(s,'unbroken')&&!s.ubU)||s.st==='hooked')){if(!G.cook){G.cook=G.t+1.6;all('toast','Nobody left standing')}else if(G.t>G.cook){for(const s of a)die(s);return}}else G.cook=0}
  if(G.end&&G.t>G.end)for(const s of S)if(alive(s)&&!G.over)die(s)}

 /* ---------- network snapshots ---------- */
 const ST=['free','down','carried','hooked','locker','dead','escaped'],AT=['gen','heal','gate','unhook','chest','totem','patch','disarm','crate','up'],TS=['','x','haste','decay','toll'],AO=t=>t==='gen'?W.gens:t==='gate'?W.gates:t==='chest'?W.chests:t==='totem'?W.totems:t==='disarm'?W.traps:t==='crate'?[W.crate]:S,BT=['lunge','rest','stun','smash','wind','rush','aim','warp','kick','search','blind','reel','slam','place','shriek','phase','roar','crush','spin','board'],PS=['run','lug','vault','swing','stun','smash','charge','slam'];
 const f2=v=>Math.round(v*100)/100,rem=t=>Math.max(0,Math.round((t-G.t)*10)/10);
 function snap(){return{t:f2(G.t),g:[G.left,+G.pw,rem(G.end),+G.over,G.hatch?G.hatch.x:0,G.hatch?G.hatch.z:0,G.evt?EK.indexOf(G.evt)+1:0,rem(G.evT)],w:W.crate?[W.crate.x,W.crate.z,W.crate.s,rem(W.crate.l)]:0,f:W.smokes.map(q=>[q.x,q.z,rem(q.t)]),
  s:S.map(s=>{const A=s.act;return[f2(s.x),f2(s.z),f2(s.yaw),f2(s.sp),ST.indexOf(s.st),s.hp,+!!s.v,+s.sneak,A?AT.indexOf(A.t):-1,A?AO(A.t).indexOf(A.o):0,A&&A.p?f2(A.p):0,Math.round(s.ht),f2(s.heal),rem(s.boost),rem(s.inv),rem(s.cd),s.score,+s.bot,s.tries||0,rem(s.dash),s.hooks,s.item?IK.indexOf(s.item.k)+1:0,s.item?f2(s.item.c):0,+!!s.lit,f2((s.bp||0)/.85),rem(s.slow),rem(s.rev),(s.trap?1:0)|(s.drag?2:0),f2(s.tp),G.t<(s.cbT||0)?s.cb:0,rem(s.cbT||0),Object.values(s.stat).map(Math.round),rem(s.exh),rem(s.exp),f2(s.mark),rem(s.end),+s.ubU]}),
  k:[f2(K.x),f2(K.z),f2(K.yaw),f2(K.sp),+(K.st==='chase'),K.tgt?K.tgt.i:-1,K.busy?BT.indexOf(K.busy.t):-1,K.busy?f2(K.busy.e):0,K.busy?K.busy.T:0,K.carry?K.carry.i:-1,f2(K.wig),+!!K.v,PS.indexOf(K.pose),f2(K.px),Math.max(0,f2(K.pow)),K.score,+K.bot,Math.max(0,f2(K.pow2)),f2(K.ult),rem(K.ultT),rem(K.quick),G.t<(K.cbT||0)?K.cb:0,rem(K.cbT||0),Object.values(K.stat),rem(K.stalk),rem(K.frz),rem(K.hushT)],gl:W.gens.map(g=>g.lock>G.t?1:0).join(''),tr:W.traps.map(t=>[t.id,t.x,t.z,t.s]),
  c:W.chests.map(c=>+c.open).join(''),h:W.totems.map(q=>TS.indexOf(q.s)).join(''),
  o:W.obs.map(o=>(o.down?1:0)|(o.gone?2:0)|(o.block>G.t?4:0)).join(''),n:W.gens.map(g=>g.done?-1:Math.round(g.p*1000)+(g.hot>G.t-.3?2000:0)),e:W.gates.map(e=>f2(e.p)),l:W.lockers.map(l=>l.s?l.s.i:-1),p:proj?[f2(proj.x),f2(proj.z),f2(proj.a)]:0}}
 function apply(d,mine,skipPos){G.t=d.t;W.traps=(d.k?d.tr:[]).map(t=>({id:t[0],x:t[1],z:t[2],s:t[3]}));G.left=d.g[0];G.pw=!!d.g[1];G.end=d.g[2]?G.t+d.g[2]:0;G.over=!!d.g[3];G.hatch=d.g[4]?{x:d.g[4],z:d.g[5]}:null;G.evt=d.g[6]?EK[d.g[6]-1]:null;G.evT=G.t+d.g[7];{const c=d.w;if(!c)W.crate=null;else{if(!W.crate||W.crate.x!==c[0])W.crate={x:c[0],z:c[1]};W.crate.s=c[2];W.crate.l=G.t+c[3]}}W.smokes=d.f.map(q=>({x:q[0],z:q[1],t:G.t+q[2]}));
  d.o.split('').forEach((c,i)=>{const o=W.obs[i],b=+c;if(!(b&3)&&(o.down||o.gone)){if(!o.gone)for(const q of o.cs)W.g[q]=0;o.down=o.gone=false}if(b&1&&!o.down){o.down=true;for(const q of o.cs)W.g[q]=4}if(b&2&&!o.gone){o.gone=true;for(const q of o.cs)W.g[q]=0}o.block=b&4?G.t+1:0});
  d.n.forEach((v,i)=>{const g=W.gens[i];if(v<0){g.done=true;g.p=1}else{if(v>=1500){g.hot=G.t;v-=2000}g.p=v/1000}});d.e.forEach((p,i)=>{const e=W.gates[i];e.p=p;if(p>=1&&!e.open){e.open=true;for(const c of e.cells)W.g[c]=10}});
  d.l.forEach((v,i)=>{W.lockers[i].s=v<0?null:S[v];if(v>=0)S[v].lk=W.lockers[i]});
  d.s.forEach((a,i)=>{const s=S[i];s.net={x:a[0],z:a[1],yaw:a[2],sp:a[3]};s.st=ST[a[4]];s.hp=a[5];s.v=a[6]?{}:null;if(i!==mine)s.sneak=!!a[7];s.act=a[8]<0?null:{t:AT[a[8]],o:AO(AT[a[8]])[a[9]],p:a[10]};s.ht=a[11];s.heal=a[12];s.boost=G.t+a[13];s.inv=G.t+a[14];s.cd=G.t+a[15];s.score=a[16];s.bot=!!a[17];s.tries=a[18];s.dash=G.t+a[19];s.hooks=a[20]||0;s.item=a[21]?{k:IK[a[21]-1],c:a[22]}:null;s.lit=!!a[23];s.bp=(a[24]||0)*.85;s.slow=G.t+(a[25]||0);s.rev=G.t+(a[26]||0);s.trap=a[27]&1?{}:null;s.drag=!!(a[27]&2);s.tp=a[28]||0;s.cb=a[29]||0;s.cbT=G.t+(a[30]||0);if(a[31])Object.keys(s.stat).forEach((k,j)=>s.stat[k]=a[31][j]);s.exh=G.t+(a[32]||0);s.exp=G.t+(a[33]||0);s.mark=a[34]||0;s.end=G.t+(a[35]||0);s.ubU=!!a[36]});
  d.c.split('').forEach((c,i)=>W.chests[i].open=c==='1');d.h.split('').forEach((c,i)=>W.totems[i].s=TS[+c]);
  const k=d.k;K.net={x:k[0],z:k[1],yaw:k[2],sp:k[3]};K.st=k[4]?'chase':'patrol';K.tgt=k[5]<0?null:S[k[5]];K.busy=k[6]<0?null:{t:BT[k[6]],e:k[7],T:k[8]};K.carry=k[9]<0?null:S[k[9]];K.wig=k[10];K.v=k[11]?{}:null;K.pose=PS[k[12]]||'run';K.px=k[13];K.pow=k[14];K.score=k[15];K.bot=!!k[16];K.pow2=k[17];K.ult=k[18];K.ultT=k[19]?G.t+k[19]:0;K.quick=G.t+k[20];K.stalk=G.t+(k[24]||0);K.frz=G.t+(k[25]||0);K.hushT=G.t+(k[26]||0);d.gl.split('').forEach((c,i)=>W.gens[i].lock=c==='1'?G.t+1:0);K.cb=k[21]||0;K.cbT=G.t+(k[22]||0);if(k[23])Object.keys(K.stat).forEach((q,j)=>K.stat[q]=k[23][j]);
  proj=d.p?{x:d.p[0],z:d.p[1],a:d.p[2]}:null}
 return{G,S,K,W,kd,D,trailT,ulting,hexOn,useItem,ability,step,use,dash,check,attack,power:kpower,ctx:i=>i===4?ctxK():ctx(S[i]),walk,snap,apply,los,alive,rndFree,
  get trails(){return trails},addTrail(x,z){trails.push({x,z,t:G.t});while(trails.length&&G.t-trails[0].t>6.5)trails.shift()},get proj(){return proj},drain(){const e=ev;ev=[];return e},
  setHuman(i,h,name){const e=i===4?K:S[i];e.bot=!h;e.in.m=0;if(name)e.name=name;if(!h){e.act=null;e.job=null;e.flee=null;e.path=null;e.think=0;if(e.st==='locker')leaveLocker(e);if(i===4){K.goal=null;if(K.busy&&K.busy.t==='phase')settle(K);if(K.busy&&K.busy.t!=='stun')K.busy=null;if(K.st==='chase'){K.st='patrol';K.tgt=null}}}},
  stats:()=>({over:G.over,t:Math.round(G.t),k:{name:K.name,kk:o.kk,bot:K.bot,score:K.score,...K.stat},s:S.map(s=>({name:s.name,st:s.st,score:s.score,bot:s.bot,...s.stat}))})}}
const API={EVENTS,DASH_CD,ULT_T,PERKS,ITEMS,CURSE,okPerks,makeSim,layout,rng,KILLERS,DIFF,MAPS,NAMES,N,I,HOOK_T,angd,dist,clamp};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.HYSim=API;
})(typeof self!=='undefined'?self:globalThis);
