/* Hollow Yard: menus, controls, sound, network and drawing the match. Rules live in sim.js, models and maps in world.js. */
{
const Y=HYSim,{EVENTS,DASH_CD,PERKS,ITEMS,CURSE,KILLERS,DIFF,MAPS,NAMES,N,I,angd,clamp,dist}=Y,{scene,cam,rn}=HYW,hyp=Math.hypot,PI=Math.PI,R=Math.random;
const $=i=>document.getElementById(i),show=(i,v)=>$(i).toggleAttribute('hidden',!v),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const store={get(k,d){try{return JSON.parse(localStorage.getItem('hy_'+k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem('hy_'+k,JSON.stringify(v))}catch(e){}}};
const LIVE='https://hollow-yard.onrender.com',ONLINE=/(^|\.)onrender\.com$|^localhost$|^127\./.test(location.hostname);
let vol=store.get('vol',store.get('mute',false)?0:.9),sens=store.get('sens',1),slow=0,kick=0,buffer=0,intro=0;
let mvol=store.get('mvol',.8),beatA=0,reveal=0;
/* perks: up to 4 each for survivor and killer, new ones open up as you level */
const lvl=x=>{let n=1;while(x>=n*1000){x-=n*1000;n++}return{n,a:x,b:n*1000}},level=()=>lvl(store.get('xp',0)).n;
const loadout=w=>Y.okPerks(store.get('pk_'+w,Object.keys(PERKS[w]).slice(0,4)),w).filter(k=>PERKS[w][k].lv<=level());
let o={role:store.get('role','surv'),name:store.get('name','')};
const any=q=>{const k=Object.keys(q);return k[R()*k.length|0]}; // map, killer and difficulty are random every match
let sim=null,mode=null,me=0,paused=false,ended=false,watch=false,cy=0,cp=.2,camD=4,shake=0,fp=store.get('fp',true),lookBack=false,touch=matchMedia('(pointer:coarse)').matches;
let sc=null,scT=3,toT=0,subT=0,pings=[],inp={x:0,y:0},keys={},screen='menu';
const self=()=>me===4?sim.K:sim.S[me],mine=()=>!ended||!watch;
const view=()=>{if(watch)return sim.S.find(s=>s.i===watchI&&sim.alive(s))||sim.S.find(sim.alive)||sim.K;return self()};let watchI=0;

/* ================= SOUND: real recordings, placed around you ================= */
let ac,mg,rv;const buf={},loops={};
function audio(){if(ac){if(ac.state!=='running')ac.resume();return}try{ac=new(window.AudioContext||webkitAudioContext)()}catch(e){return}
 const cmp=ac.createDynamicsCompressor();cmp.threshold.value=-14;cmp.ratio.value=5;cmp.connect(ac.destination);mg=ac.createGain();mg.gain.value=vol;mg.connect(cmp);
 rv=ac.createConvolver();const L=ac.sampleRate*1.3|0,b=ac.createBuffer(2,L,ac.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let l=0;for(let i=0;i<L;i++){l+=((R()*2-1)-l)*.35;d[i]=l*Math.pow(1-i/L,3.2)}}rv.buffer=b;const rg=ac.createGain();rg.gain.value=.35;rv.connect(rg);rg.connect(mg);
 const go=()=>{for(const k in HYSounds)HYSounds[k].forEach((s,i)=>{const a=Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;ac.decodeAudioData(a,q=>{(buf[k]=buf[k]||[]).push(q)},()=>{})})};
 if(window.HYSounds)go();else{const s=document.createElement('script');s.src='sounds.js';s.onload=go;document.head.append(s)}}
function play(k,v=1,p=null,rate=1,wet=.2,delay=0,far=0){if(!ac||!buf[k])return;let g=v,pan=0,lp=0;if(p&&sim){const e=view(),dx=p.x-e.x,dz=p.z-e.z,d=hyp(dx,dz);g*=far?Math.max(.12,1-d/80)/(1+d*.05):Math.max(0,1-d/38)/(1+d*.14);if(g<.012)return;pan=d<.5?0:-Math.sin(angd(cy,Math.atan2(dx,dz)))*Math.min(.85,d/6);lp=d>7?9000*Math.pow(.93,d-7)+500:0}
 const s=ac.createBufferSource(),q=ac.createGain();s.buffer=buf[k][R()*buf[k].length|0];s.playbackRate.value=rate*(.95+R()*.1);q.gain.value=g;let n=s;if(lp){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=lp;n.connect(f);n=f}n.connect(q);n=q;
 if(ac.createStereoPanner){const t=ac.createStereoPanner();t.pan.value=pan;n.connect(t);n=t}n.connect(mg);if(wet){const w=ac.createGain();w.gain.value=wet;n.connect(w);w.connect(rv)}s.start(ac.currentTime+delay)}
function loop(k,v,rate=1){if(!ac||!buf[k])return;let l=loops[k];if(!l){if(v<.004)return;const s=ac.createBufferSource(),g=ac.createGain();s.buffer=buf[k][0];s.loop=true;const D=s.buffer.duration;s.loopStart=.06;s.loopEnd=D-.08;g.gain.value=0;s.connect(g);g.connect(mg);s.start(0,.1);l=loops[k]={s,g}}l.g.gain.setTargetAtTime(v,ac.currentTime,.12);l.s.playbackRate.value=rate}
/* music loops are padded at both ends, so the loop points sit inside the seamless part */
const MUS={chase:{len:40/3,v:0},near:{len:16,v:0}};
function music(k,v,rise=.4,rate=1){const m=MUS[k];v*=mvol;if(!ac||!buf[k])return;if(!m.s||v>0&&m.v<=.001&&ac.currentTime-m.off>4){if(v<=0)return;if(m.s)m.s.stop();const s=ac.createBufferSource(),g=ac.createGain();s.buffer=buf[k][0];s.loop=true;s.loopStart=.3;s.loopEnd=.3+m.len;g.gain.value=0;s.connect(g);g.connect(mg);s.start(0,.3);m.s=s;m.g=g;m.v=0;m.off=0}
 m.s.playbackRate.value=rate;if(Math.abs(m.v-v)>.004){if(v<=.001)m.off=ac.currentTime;m.g.gain.setTargetAtTime(v,ac.currentTime,v>m.v?rise:1.1);m.v=v}}
const quiet=()=>{music('chase',0);music('near',0);for(const k in loops)loops[k].g.gain.setTargetAtTime(0,ac.currentTime,.2)};
const SND={brace(p){play('cloth',.8,p,1.3);play('whooshs',.4,p,1.3)},nott(p){play('clang',.9,p,1.3,.3);play('whooshs',.8,p,1)},rev(p){play('start',1.2,p,1.5,.6);play('metal',.6,p,1.4,.3,.1)},vault(p){play('cloth',.7,p);play('wood',.35,p,.8,.2,.12)},slam(p){play('plank',1.3,p,.8,.4);play('wood',1.1,p,.7,.4,.03)},smash(p){play('chop',1,p,.8);play('plank',1,p,.95,.3,.05);play('snap',.8,p,.8,.2,.1);play('wood',.8,p,.6,.3,.16)},
 swing(p){play('whoosh',.8,p,1.25)},hit(p){play('punch',1.3,p,.85,.3)},hook(p){play('chain',1,p,.85,.4);play('metal',.7,p,.7,.4,.05)},
 cry(p,i){play('cry'+i,.5,p,1,.3,.05)},yell(p,i){play('yell'+i,.55,p,1,.45,.06)},hookyell(p,i){play('yell'+i,.6,p,1,.6,.12,1)},boom(p){play('crunch',1,p,.8,.4);play('spark',.5,p,1,.3,.1)},
 gendone(p){play('lever',1.2,p,.9,.4);play('start',.9,p,1,.4,.15)},horn(){play('whistle',.5,null,.8,.5)},gate(p){play('gate',1.2,p,1,.4)},stun(p){play('clang',.8,p,.8,.4);play('punch',.8,p,.8)},dash(p){play('whooshs',.5,p,.9);play('cloth',.6,p,1.2)},
 slam2(p){play('crunch',1.2,p,.55,.5);play('heavy',1.6,p,.5,.4);play('plank',.8,p,.6,.4,.03)},reel(p){play('chain',1.1,p,1.1,.3);play('metal',.8,p,.9,.3)},snap(p){play('clang',.9,p,1.1,.3);play('metal',.8,p,.7,.3,.02)},place(p){play('latch',.5,p,.8,.1);play('chains',.3,p,1.2,.1)},shriek(p){play('yell1',1.3,p,.82,1,0,1);play('yell3',.8,p,.6,1,.05,1)},phaseout(p){play('warp',.6,p,.9,.7)},ult(p){play('drum',1.3,null,.5,1);play('whistle',.3,null,.5,1);play('drum',1,null,.5,1,.35)},throw(p){play('chains',.9,p,1);play('whooshs',.6,p,.8)},clank(p){play('metal',.9,p,.9,.4)},charge(p){play('chains',.8,p,.8,.3);play('whoosh',.6,p,.8,.3)},warp(p){play('warp',.45,p,1.5,.6)},chest(p){play('creak',.9,p,.9,.3);play('latch',.7,p,.9,.2)},bones(p){play('snap',1,p,.7,.4);play('wood',.8,p,1.1,.4,.04);play('chop',.5,p,1.2,.4,.08)},light(p){play('click',.9,p,.8,.1)},curse(){play('whistle',.18,null,.45,1);play('drum',.8,null,.6,.9)},smoke(p){play('warp',.7,p,1.3,.4);play('cloth',.5,p,.7,.2)},flare(p){play('crunch',.9,p,1.5,.5);play('whooshs',.8,p,1.3,.4)},crateland(p){play('plank',1.4,p,.6,.5,0,1);play('heavy',1.4,p,.6,.5,0,1);play('chains',.6,p,.9,.3,.08)},event(){play('drum',1,null,.6,.9);play('clang',.35,null,.5,1);play('drum',.8,null,.6,.9,.3)},crows(p){play('flap',.8,p,1,.2);play('cawl',.5,p,1.05,.4,.05,1)},locker(p){play('lock',.9,p,.95,.3);play('latch',.6,p,1,.2,.12)}};

/* ================= HUD ================= */
let now=0;
function toast(a,b){const t=$('toast');t.textContent=a;t.classList.remove('in');void t.offsetWidth;t.classList.add('in');t.style.opacity=1;toT=now+1.7;if(b!=null)say(b)}
function say(s){const e=$('sub');e.textContent=s;e.style.opacity=s?1:0;subT=now+3.6}
/* one-time tips, each shown in the first two matches it matters */
const tips=store.get('tips',{});let tipped={};
function tip(k,t){if(intro>0||tipped[k]||(tips[k]||0)>1||now<toT||now<subT)return;tipped[k]=1;tips[k]=(tips[k]||0)+1;store.set('tips',tips);say(t)}
const ico=k=>`<svg viewBox="0 0 24 24"><use href="#i-${k}"/></svg>`,BC={};
function btn(id,i,l,o={}){const k=i+'|'+l+'|'+(o.on?1:0)+(o.cd?1:0);const b=$(id);if(BC[id]!==k){BC[id]=k;b.innerHTML=ico(i)+`<span>${l}</span>`;b.classList.toggle('on',!!o.on);b.classList.toggle('cd',!!o.cd)}b.style.setProperty('--p',(o.p??1).toFixed(3))}
const AI={drop:'pallet',vault:'vault',unhook:'hook',hatch:'hatch',heal:'heal',gen:'wrench',gate:'gate',crate:'chest',crush:'pallet',snare:'snare',disarm:'snare',chest:'chest',totem:'totem',patch:'heal',hide:'locker',out:'locker',up:'fist',wig:'hand',self:'hand',hook:'hook',pick:'hand',smash:'pallet',kick:'gen',search:'locker'};
function onEv(q){for(const[to,k,a,b,c,d]of q){if(to!==-1&&to!==me)continue;
 if(k==='snd'){SND[a]&&SND[a]({x:b,z:c},d);HYW.fx(a,b,c)}if(k==='tr'){if(mode==='net')sim.addTrail(a,b)}if(k==='toast'&&!(ended&&!watch))toast(a,b);if(k==='say')say(a);if(k==='shake'){shake=a;flash(me===4?'#fff':'#c3200b');if(mode==='solo')slow=.14}if(k==='spark')HYW.spark(a);if(k==='ping')pings.push({x:a,z:b,t:now+4});
 if(k==='crow')HYW.crow(a);if(k==='ring')HYW.ring(a,b,c);if(k==='tracer')HYW.tracer(a,b,c,d);if(k==='event'){const E=EVENTS[a];toast(E.n+'!',E.d);subT=now+5}if(k==='perfect'){if(mode==='solo')slow=.5;flash('#bff4ff');const e=$('score');e.classList.remove('in');void e.offsetWidth;e.classList.add('in')}if(k==='wisp'&&me!==4)HYW.fx('warp2',a,b);if(k==='perk')perkFlash(a);if(k==='reveal')reveal=now+a;if(k==='blind'){const e=$('bl');e.style.animationDuration=a+.5+'s';e.classList.remove('in');void e.offsetWidth;e.classList.add('in');toast('Blinded')}
 if(k==='done')endMine();if(k==='over'&&mode==='solo'&&!ended)endMine()}}
let perkL=[],cbL=0;const perkFlash=k=>{const e=$('pk').children[perkL.indexOf(k)];if(e){e.classList.remove('in');void e.offsetWidth;e.classList.add('in')}};
/* one goal per match, paid in score at the end */
const GOALS={s:[['dodges',1,'Perfect dodge a hit: dash as he swings'],['stuns',2,'Stun or blind the killer'],['jukes',3,'Juke the killer'],['saves',1,'Rescue someone from a hook'],['totems',2,'Break totems'],['chests',2,'Open chests'],['gens',2,'Finish generators']],k:[['hits',5,'Land hits'],['hooks',3,'Hook survivors'],['breaks',4,'Break pallets and generators'],['kills',3,'Take out survivors']]};let goal=null;
const goalNow=st=>goal?Math.min(goal[1],st[goal[0]]||0):0;
let hudN=0;
const flash=c=>{const f=$('fl');f.style.background=c;f.classList.remove('in');void f.offsetWidth;f.classList.add('in')};
/* one line on what each survivor is doing. A killer player only learns what they could know anyway. */
function doing(s,hide){const nm=q=>q.i===me?'you':q.name,A=s.act;if(s.st==='dead')return'Out of the match';if(s.st==='escaped')return'Got out';if(s.st==='down')return s.act&&s.act.t==='up'?'Getting back up':'Needs healing';if(s.st==='carried')return'Taken to a hook';if(s.st==='hooked')return'Needs a rescue';if(hide)return'Out of sight';if(s.st==='locker')return'Hiding in a locker';
 if(A)return A.t==='gen'?'Repairing '+Math.floor(A.o.p*100)+'%':A.t==='gate'?'Opening gate '+Math.floor(A.o.p*100)+'%':A.t==='heal'?'Healing '+nm(A.o):A.t==='chest'?'Opening a chest':A.t==='totem'?'Breaking a totem':A.t==='patch'?'Healing alone':A.t==='disarm'?'Disarming a snare':A.t==='up'?'Getting back up':A.t==='crate'?'Grabbing the drop!':'Rescuing '+nm(A.o);if(s.trap)return'Stuck in a snare!';if(s.drag)return'Being reeled in!';if(s.v)return'Vaulting';if(s.heal>0&&sim.S.some(q=>q.act&&q.act.t==='heal'&&q.act.o===s))return'Being healed';if(s.sp<.3)return'Standing still';return s.sneak?'Sneaking':'Running'}
function hud(){if(--hudN>0)return;hudN=4;const G=sim.G,K=sim.K,E=self(),kl=me===4;
 $('gn').textContent=G.pw?(G.end?Math.max(0,Math.ceil(G.end-G.t)):'!'):G.left;$('gt').textContent=G.pw?(G.end?'seconds until collapse':kl?'gates have power':'open an exit gate'):G.left===1?'generator left':'generators left';{const q=$('score');if(q.textContent!==''+E.score){q.textContent=E.score;q.classList.remove('in');void q.offsetWidth;q.classList.add('in')}}
 $('team').innerHTML=sim.S.map(s=>{const hunted=K.st==='chase'&&K.tgt===s&&s.st==='free',d=doing(s,kl&&!watch),[ic,c]=s.st==='free'||s.st==='locker'?(s.hp>1?['run','#8fc7a8']:['heal','#f0b24a']):{down:['down','#ff7a55'],carried:['down','#ff7a55'],hooked:['hook','#ff7a55'],dead:['dead','#a9b3ae'],escaped:['gate','#8fc7a8']}[s.st];
  return`<div class="${hunted?'ch':''}${s.st==='dead'||s.st==='escaped'?' off':''}" style="--c:${c}">${ico(ic)}<b>${s.i===me?'You':esc(s.name)}</b><em>${s.st==='hooked'?Math.ceil(s.ht)+'s':'<u></u>'.repeat(Math.min(3,s.hooks||0))}</em><span>${hunted?(kl&&!watch?'Your target':'Being chased!'):(s.exp>G.t&&s.st==='free'?'EXPOSED! ':s.hp<2&&s.st==='free'?'Hurt. ':'')+esc(d)}</span></div>`}).join('');
 {const E2=G.evt&&EVENTS[G.evt],b=$('ev');show('ev',!!E2);if(E2){const l=Math.max(0,G.evT-G.t);if(b.dataset.k!==G.evt){b.dataset.k=G.evt;b.innerHTML=ico(E2.i)+`<b>${E2.n}</b><i></i>`}b.lastChild.textContent=Math.ceil(l)+'s';b.style.setProperty('--p',l/E2.t)}
  const cb=E.cb>1&&E.cbT>G.t;show('cb',cb&&!watch);if(cb){$('cb').firstChild.textContent='x'+E.cb;$('cb').style.setProperty('--p',(E.cbT-G.t)/13);if(cbL!==E.cb&&E.cb>1){$('cb').classList.remove('in');void $('cb').offsetWidth;$('cb').classList.add('in')}}cbL=cb?E.cb:0;
  if(goal&&!watch&&me>=0){const n=goalNow(E.stat),t=n>=goal[1]?'Challenge done! +1000':goal[2]+'  '+n+'/'+goal[1];if($('cg').textContent!==t){$('cg').textContent=t;$('cg').classList.toggle('ok',n>=goal[1]);if(n>=goal[1]){toast('Challenge done!');play('wrench',.8,null,1.2,.3)}}}}
 const c=sc?{l:'Hit!'}:E.act?null:sim.ctx(me),key=k=>touch?'':` <kbd>${k}</kbd>`;
 if(kl){const [P1,P2,P3]=KILLERS[G.kk].p,bz=K.busy,w=K.pow,w2=K.pow2,ph=bz&&bz.t==='phase',uu=K.ultT-G.t;btn('act','claw','Attack',{on:!bz&&!K.carry,p:bz&&bz.T?bz.e/bz.T:1});btn('dash',P1.i,ph?'Step out':w>0?Math.ceil(w)+'s':P1.n+key('Q'),{cd:w>0&&!ph,on:ph,p:ph?1-bz.e/bz.T:1-clamp(w/P1.cd,0,1)});show('abl',false);show('item',true);btn('item',P2.i,w2>0?Math.ceil(w2)+'s':P2.n+key('R'),{cd:w2>0,p:1-clamp(w2/P2.cd,0,1)});show('ult',true);btn('ult',P3.i,uu>0?Math.ceil(uu)+'s':K.ult>=1?P3.n+key('F'):Math.floor(K.ult*100)+'%',{on:uu>0||K.ult>=1,cd:uu<=0&&K.ult<1,p:uu>0?uu/HYSim.ULT_T[G.kk]:K.ult});btn('sneak',c?AI[c.t]||'hand':K.carry?'hook':'hand',c?c.l+key('E'):K.carry?'Find a hook':'Use',{on:!!c});btn('back','eye','View'+key('V'))}
 else{const w=E.cd-G.t;btn('act',sc?'hit':c?AI[c.t]||'hand':E.act?AI[E.act.t]:'hand',c?c.l+key('E'):E.act?'Working':'Act',{on:!!c});btn('dash','dash',w>0?Math.ceil(w)+'s':'Dash'+key('Q'),{cd:w>0,p:1-clamp(w/(E.perks.includes('wind')?10:DASH_CD),0,1)});btn('sneak','sneak','Sneak'+key('Shift'),{on:sneak});btn('back','back','Look back');show('ult',false);{const a=E.perks.includes('nott'),x=E.exh-G.t;show('abl',a);if(a)btn('abl','fist',x>0?Math.ceil(x)+'s':'Not Today'+key('C'),{on:x<=0&&E.hp<2&&E.st==='free',cd:x>0||E.hp>1,p:1-clamp(x/30,0,1)});[...$('pk').children].forEach((n,i)=>n.style.opacity=PERKS.s[perkL[i]]?.ex&&x>0?.35:1);const j=perkL.indexOf('chill'),n=$('pk').children[j];if(n){const d=dist(E,K);n.classList.toggle('hot',d<36&&Math.cos(angd(K.yaw,Math.atan2(E.x-K.x,E.z-K.z)))>.8)}}show('item',!!E.item);if(E.item){const D=ITEMS[E.item.k];btn('item',E.item.k,(E.item.k==='light'?Math.ceil(E.item.c/D.c*100)+'%':{smoke:'Smoke',flare:'Fire!'}[E.item.k]||D.n)+key('R'),{p:E.item.c/D.c,on:!!E.lit||E.item.k==='flare'})}}
 if(!watch&&!ended){if(kl){if(K.ult>=1)tip('ku','Your ultimate is ready. Press the glowing button.');else if(K.carry)tip('kc','Carry them to a hook marker before they break loose.');else if(sim.S.some(s=>s.st==='down'))tip('kd','Walk to the downed survivor and press Pick up.');else if(K.st==='chase')tip('kh','Get close, then attack. Your two powers catch people who loop.')}
  else if(K.st==='chase'&&K.tgt===E)tip('sc','He is on you! Loop walls, vault windows, and drop pallets on him.');else if(E.act&&E.act.t==='gen')tip('sg','When the ring pops up, press as the needle hits the bright part.');else if(E.hp<2&&E.st==='free'&&E.perks.includes('nott')&&!(E.exh>G.t))tip('nt','Hurt? Press Not Today just before his swing lands to take no damage.');else if(E.hp<2&&E.st==='free')tip('sh','Hurt. Find a teammate to heal you.');else if(E.st==='free'&&K.st==='chase'&&K.tgt===E&&tipped.sc)tip('pd','Dash right as he swings for a PERFECT DODGE. It stuns him.');else if(E.item&&E.item.k==='light')tip('sl','Tap the flashlight on and keep it on his face to blind him. Watch the battery.');else if(c&&c.t==='chest')tip('ch','Chests hold a medkit, toolbox or flashlight.');else if(c&&c.t==='totem')tip('to','Burning totems power a curse. Break them to end it.');else if(!G.pw)tip('s1','Follow the bolt markers to a generator and repair it.')}
 const A=E.act;let v=null,t='';if(kl){const wt=K.stalk>G.t&&sim.S.filter(q=>q.mark>.02&&q.st==='free'&&!(q.exp>G.t)).sort((a,b)=>b.mark-a.mark)[0];if(wt){v=wt.mark;t='Watching '+wt.name}if(K.carry){v=K.wig;t='They are breaking loose'}else if(K.busy&&K.busy.t==='stun'){v=1-K.busy.e/K.busy.T;t='Stunned'}else if(K.busy&&/smash|kick|search|crush/.test(K.busy.t)){v=K.busy.e/K.busy.T;t={crush:'Smashing the drop',smash:'Breaking',kick:'Damaging',search:'Searching'}[K.busy.t]}}
 else if(A){v=A.t==='gen'||A.t==='gate'?A.o.p:A.t==='heal'||A.t==='patch'?A.o.heal:A.p||0;t={gen:'Repairing',gate:'Opening gate',heal:'Healing',unhook:'Rescuing',up:'Getting up',chest:'Opening chest',totem:'Breaking totem',patch:'Healing yourself',disarm:'Disarming snare',crate:'Grabbing the drop'}[A.t]}else if(E.exp>G.t&&E.st==='free'){v=(E.exp-G.t)/22;t='Exposed: one hit downs you'}else if(E.trap){v=E.tp;t='Getting loose'}else if(E.lit&&E.bp>.02){v=E.bp/.85;t='Blinding'}else if(E.st==='carried'){v=K.wig;t='Wiggle free'}else if(E.heal>0&&E.hp<2){v=E.heal;t='Being healed'}else if(E.st==='hooked'){v=E.ht/Y.HOOK_T;t='Hang on'}
 show('bar',v!=null&&!watch);if(v!=null){$('bar').children[0].textContent=t;$('bar').querySelector('i').style.width=clamp(v,0,1)*100+'%'}
 show('btns',!watch);show('joy',!watch);show('spec',watch);if(watch)$('spec').firstElementChild.textContent='Watching '+view().name}
/* objective markers: icon and distance, pinned to the screen edge when the thing is behind you */
const V3=new THREE.Vector3(),MP=[];
function markers(){const L=[],G=sim.G,kl=me===4&&!watch,e=view();cam.updateMatrixWorld();
 if(G.pw)for(const q of sim.W.gates)L.push(['gate',q.open?q.x:q.px,2.2,q.pz,1]);else{let b=null,bd=1e9;const gs=sim.W.gens.filter(g=>!g.done);for(const g of gs){const d=dist(g,e);if(d<bd){bd=d;b=g}}for(const g of gs)L.push([g.lock>G.t?'lock':'gen',g.x,1.7,g.z,!kl&&g===b&&!(g.lock>G.t)?1:0])}
 if(kl){if(sim.K.carry)for(const h of sim.W.hooks)if(!h.s&&!sim.S.some(s=>s.st==='hooked'&&hyp(s.x-h.x,s.z-h.z)<1.2))L.push(['hook',h.x,2.4,h.z,0]);for(const s of sim.S)if(s.st==='down')L.push(['help',s.x,1.2,s.z,1]);pings=pings.filter(p=>p.t>now);for(const p of pings)L.push(['noise',p.x,2,p.z,1])}
 else{for(const s of sim.S)if(s!==e&&(s.st==='down'||s.st==='hooked'))L.push(['help',s.x,2.3,s.z,1]);if(G.hatch)L.push(['hatch',G.hatch.x,1.2,G.hatch.z,1])}
 if(sim.W.crate)L.push(['drop',sim.W.crate.x,2.4,sim.W.crate.z,1]);
 const has=k=>!kl&&e.perks&&e.perks.includes(k);if(!kl)for(const c of sim.W.chests)if(!c.open){const d=dist(c,e);if(d<8||has('nose'))L.push(['chest',c.x,1,c.z,0])}
 if(has('routes'))for(const q of sim.W.obs.filter(q=>(q.t==='win'?!(q.block>G.t):!q.gone&&!q.down)&&dist(q,e)<22).sort((a,b)=>dist(a,e)-dist(b,e)).slice(0,6))L.push([q.t==='win'?'vault':'pallet',q.x,1.1,q.z,0]);
 if(has('lifeline')){const h=sim.S.find(s=>s.st==='hooked'&&s!==e);if(h){for(const s of sim.S)if(s!==e&&s.st==='free')L.push(['mate',s.x,1.4,s.z,1]);if(dist(sim.K,h)<16)L.push(['claw',sim.K.x,1.8,sim.K.z,1])}}
 if(kl&&sim.K.perks.includes('scent'))for(const s of sim.S)if(s.st==='free'&&dist(s,e)<28&&sim.S.some(q=>q.act&&(q.act.t==='heal'&&q.act.o===s||q.act.t==='patch'&&q===s)))L.push(['run',s.x,1.4,s.z,1]);
 if(kl)for(const t of sim.W.traps)if(!t.s)L.push(['snare',t.x,.5,t.z,0]);
 for(const q of sim.W.totems)if(q.s!=='x'){const d=dist(q,e);if(q.s==='toll'&&!kl&&d<45)L.push(['curse',q.x,1.3,q.z,1]);else if(!kl&&(d<7||has('bones')&&d<32))L.push([q.s?'curse':'totem',q.x,1.3,q.z,0]);else if(kl&&q.s)L.push(['curse',q.x,1.3,q.z,0])}
 if(kl)for(const s of sim.S)if((reveal>now||s.rev>G.t||sim.ulting('angler'))&&(s.st==='free'||s.st==='locker'))L.push(['run',s.x,1.4,s.z,1]);
 const w=innerWidth,h=innerHeight,mx=30,my=34;L.forEach(([k,x,y,z,pin],i)=>{let m=MP[i];if(!m){m=MP[i]=document.createElement('div');m.innerHTML='<svg viewBox="0 0 24 24"><use/></svg><b></b>';$('mk').append(m)}
  const d=hyp(x-e.x,z-e.z);V3.set(x,y,z).project(cam);let X=(V3.x+1)/2*w,Y=(1-V3.y)/2*h;const bh=V3.z>1;if(bh){X=w-X;Y=h}const off=bh||X<mx||X>w-mx||Y<my||Y>h-my;
  if(d<2.6&&k!=='help'||off&&!pin){m.style.display='none';return}if(off){X=clamp(X,mx,w-mx);Y=clamp(bh?h*.62:Y,my,h*.62)}
  if(m.k!==k){m.k=k;m.className='m-'+k;m.querySelector('use').setAttribute('href','#i-'+(k==='help'?'heal':k==='curse'?'totem':k==='drop'?'chest':k==='mate'?'run':k))}const t=Math.round(d)+'m';if(m.t!==t){m.t=t;m.lastChild.textContent=t}
  m.style.display='';m.style.opacity=off?.95:clamp(1.15-d/70,.45,1);m.style.transform=`translate(${X|0}px,${Y|0}px) translate(-50%,-50%) scale(${off?.9:clamp(1.15-d/90,.7,1.1).toFixed(2)})`});for(let i=L.length;i<MP.length;i++)MP[i].style.display='none'}

/* skill check */
function startCheck(){const z=1.9+R()*2.8;sc={t:0,z};play('cue',.45,null,1.6,.1);const arc=(a,b)=>`M${Math.sin(a)*40} ${-Math.cos(a)*40}A40 40 0 0 1 ${Math.sin(b)*40} ${-Math.cos(b)*40}`;$('z1').setAttribute('d',arc(z,z+.75));$('z2').setAttribute('d',arc(z,z+.22))}
function endCheck(r){sc=null;scT=1.8+R()*2.6;if(r)play('wrench',r>1?.7:.45,null,1,.1);if(mode==='solo')sim.check(me,r);else net({t:'ck',r})}
function hitCheck(){const a=sc.t/1.25*2*PI;endCheck(a<sc.z-.07||a>sc.z+.75?0:a<sc.z+.22?2:1)}

/* ================= CONTROLS ================= */
const abil=()=>{if(active()&&me!==4&&me>=0){sc=null;cmd('ab',()=>sim.ability(me))}};
const cmd=(t,f,x)=>{if(mode==='solo')f();else net({t,c:cy,...x})};
const kpow=n=>{if(!active()||me!==4)return;const K=sim.K;if(n===3&&K.ult<1)say('The ultimate charges from hits, hooks and chases.');cmd('pw',()=>{K.in.cy=cy;sim.power(n)},{n})};
const active=()=>sim&&!paused&&!ended&&screen==='game';
function press(){if(!active())return;if(me===4)return cmd('at',()=>{sim.K.in.cy=cy;sim.attack()});if(sc)return hitCheck();const c=sim.ctx(me);if(!c){buffer=now+.32;return}buffer=0;if(c.t==='gen'||c.t==='heal')scT=1.2+R()*1.6;cmd('u',()=>sim.use(me));if(c.t==='wig'||c.t==='snare')navigator.vibrate?.(8)}
function itemBtn(){if(!active())return;if(me===4)return kpow(2);if(!self().item)return;sc=null;cmd('it',()=>{self().in.cy=cy;sim.useItem(me)})}
function useBtn(){if(!active())return;if(me===4)cmd('u',()=>sim.use(4));else press()}
function power(){if(!active())return;if(me===4)kpow(1);else{sc=null;cmd('da',()=>sim.dash(me))}}
let sneak=false;function setSneak(v){sneak=v;$('sneak').setAttribute('aria-pressed',v&&me!==4)}
function side2(){if(!active())return;if(me===4)useBtn();else setSneak(!sneak)}
const hold=(id,d,u)=>{const b=$(id),go=e=>{if(e.cancelable)e.preventDefault();audio();d()};b.addEventListener('touchstart',go,{passive:false});b.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault();audio();u&&u()},{passive:false});b.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'){e.stopPropagation();go(e)}});if(u)for(const[n]of[['touchcancel'],['pointerup'],['pointercancel'],['pointerleave']])b.addEventListener(n,e=>{if(e.pointerType!=='touch')u()})};
hold('act',press);hold('dash',power);hold('item',itemBtn);hold('ult',()=>kpow(3));hold('abl',abil);hold('sneak',side2);hold('back',()=>{if(me===4){fp=!fp;store.set('fp',fp)}else lookBack=true},()=>lookBack=false);
const cv=$('c'),joy=$('joy'),knob=joy.firstElementChild;let jid=null,lid=null,jx,jy,lx,ly;
const lock=()=>{if(!touch)try{const p=cv.requestPointerLock();p&&p.catch&&p.catch(()=>{})}catch(e){}};
const look=(dx,dy,q)=>{q*=sens;cy-=dx*q;cp=clamp(cp+dy*q*.7,-.6,1.1)},canTouch=()=>screen==='game'&&!paused&&(!ended||watch);
/* Thumbstick. The phone's own list of fingers is the truth: a finger that is not on it is let go, so the stick can't get stuck. */
const JR=46;
function jend(){jid=null;inp.x=inp.y=0;knob.style.transform='';joy.style.cssText=''}
function jplace(){joy.style.left=jx-60+'px';joy.style.top=jy-60+'px';joy.style.bottom='auto';joy.style.opacity=1}
function jstart(t){const b=joy.getBoundingClientRect(),x=b.left+60,y=b.top+60;jid=t.identifier;if(hyp(t.clientX-x,t.clientY-y)<62){jx=x;jy=y}else{jx=Math.max(56,t.clientX);jy=Math.min(innerHeight-56,t.clientY)}jplace();jmove(t)}
function jmove(t){let x=t.clientX-jx,y=t.clientY-jy,d=hyp(x,y);if(d>JR+14){const k=1-(JR+14)/d;jx+=x*k;jy+=y*k;x=t.clientX-jx;y=t.clientY-jy;d=hyp(x,y);jplace()}const m=Math.min(d,JR)/(d||1);knob.style.transform=`translate(${x*m}px,${y*m}px)`;if(d>9){inp.x=x/d;inp.y=-y/d}else inp.x=inp.y=0}
function lstart(t){lid=t.identifier;lx=t.clientX;ly=t.clientY}
function grabT(t){if(jid===null&&t.clientX<innerWidth*.5)jstart(t);else if(lid===null)lstart(t)}
const sync=e=>{const on=[...e.touches].map(t=>t.identifier);if(jid!==null&&!on.includes(jid))jend();if(lid!==null&&!on.includes(lid))lid=null};
for(const n of['touchstart','touchend','touchcancel'])addEventListener(n,sync,{capture:true,passive:true});
cv.addEventListener('touchstart',e=>{if(!(e.touches.length>1&&document.documentElement.classList.contains('zoomed')))e.preventDefault();audio();if(!touch){touch=true;device()}if(canTouch())for(const t of e.changedTouches)grabT(t)},{passive:false});
cv.addEventListener('touchmove',e=>{if(!(e.touches.length>1&&document.documentElement.classList.contains('zoomed')))e.preventDefault();sync(e);if(!canTouch())return;for(const t of e.changedTouches){if(t.identifier===jid)jmove(t);else if(t.identifier===lid){look(t.clientX-lx,t.clientY-ly,.0062);lx=t.clientX;ly=t.clientY}else grabT(t)}},{passive:false});
cv.addEventListener('touchend',e=>{e.preventDefault();audio()},{passive:false});
/* No page zoom. iPhones ignore the page's no-zoom setting, so the second tap of a double tap is swallowed here and passed on as a normal press. */
{const vv=window.visualViewport,zoomed=()=>vv&&vv.scale>1.02,vm=document.querySelector('meta[name=viewport]'),base=vm.content;let lt=0;
document.addEventListener('touchend',e=>{const T=performance.now(),q=T-lt<400;lt=T;const b=e.target.closest?.('button,a,label');if(!e.cancelable||e.defaultPrevented||/INPUT/.test(e.target.tagName)||!q&&(b||screen!=='game'))return;e.preventDefault();if(b)b.click()},{passive:false});
document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
for(const n of['gesturestart','gesturechange'])document.addEventListener(n,e=>{if(!zoomed())e.preventDefault()},{passive:false});
document.addEventListener('touchmove',e=>{if(e.touches.length>1&&e.cancelable&&!zoomed())e.preventDefault()},{passive:false});
/* if it is ever zoomed anyway, snap back to normal size, and allow pinching out until it is */
const fix=()=>{const z=zoomed();document.documentElement.classList.toggle('zoomed',!!z);if(z){vm.content='width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1.001,user-scalable=no';setTimeout(()=>{vm.content=base;scrollTo(0,0)},60)}};if(vv)vv.addEventListener('resize',fix);fix()}
/* mouse */
let drag=false;
cv.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')return;audio();if(screen!=='game')return;if(touch){touch=false;device()}if(!canTouch())return;if(document.pointerLockElement===cv){if(e.button===0)press();return}drag=true;try{cv.setPointerCapture(e.pointerId)}catch(_){}lx=e.clientX;ly=e.clientY;lock()});
cv.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;if(document.pointerLockElement===cv)look(e.movementX,e.movementY,.0024);else if(drag){look(e.clientX-lx,e.clientY-ly,.005);lx=e.clientX;ly=e.clientY}});
for(const n of['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(n,()=>drag=false);addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{if(screen!=='game'||e.repeat||/INPUT/.test(e.target.tagName))return;keys[e.code]=true;if(e.code==='KeyE'||e.code==='Space'){e.preventDefault();useBtn()}if(e.code==='KeyQ')power();if(e.code==='KeyR')itemBtn();if(e.code==='KeyC')abil();if(e.code==='KeyF'&&me===4)kpow(3);if(e.code.startsWith('Shift')&&me!==4)setSneak(true);if(e.code==='KeyV'&&me===4){fp=!fp;store.set('fp',fp)}if(e.code==='KeyP'||e.code==='Escape')pause(!paused);if(e.code.startsWith('Arrow'))e.preventDefault()});
addEventListener('keyup',e=>{keys[e.code]=false;if(e.code.startsWith('Shift')&&me!==4)setSneak(false)});
const still=()=>{for(const k in keys)keys[k]=false;jend();lid=null};addEventListener('blur',still);
document.addEventListener('visibilitychange',()=>{if(document.hidden){still();if(sim&&mode==='net')sendIn(true);if(sim&&mode==='solo'&&!ended)pause(true);if(ac)ac.suspend()}else if(ac)ac.resume()});
function readInput(){let x=inp.x,y=inp.y;if(keys.KeyW||keys.ArrowUp)y+=1;if(keys.KeyS||keys.ArrowDown)y-=1;if(keys.KeyA||keys.ArrowLeft)x-=1;if(keys.KeyD||keys.ArrowRight)x+=1;const q=self().in;q.m=!paused&&!ended&&hyp(x,y)>.25?1:0;if(q.m)q.a=Math.atan2(Math.sin(cy)*y-Math.cos(cy)*x,Math.cos(cy)*y+Math.sin(cy)*x);q.sn=sneak?1:0;q.cy=cy;return q}
function device(){document.body.classList.toggle('pc',!touch);$('how').textContent=touch?'Left thumb moves, right thumb looks. Running leaves scratch marks the killer follows; sneaking doesn\'t.':'WASD move, mouse look, E use, Q dash or power, Shift sneak, F look back. As killer: click to attack, V changes view.'}

/* ================= NETWORK ================= */
let ws=null,tok=null,code='',lob=null,retry=0,seq=0,sendT={},hist=[],lastIn=0,lastM='',result=null;
const net=m=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(m))};
function connect(first){if(ws){ws.onclose=null;ws.close()}status('Connecting...');const w=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
 w.onopen=()=>{retry=0;w.send(JSON.stringify(first))};w.onmessage=e=>{if(ws===w)onNet(JSON.parse(e.data))};
 w.onclose=()=>{if(ws!==w)return;ws=null;if(tok&&code&&retry<12){retry++;if(screen==='game')toast('Reconnecting');else status('Reconnecting...');setTimeout(()=>{if(!ws&&tok)connect({t:'back',tok,code})},Math.min(4000,500*retry))}else if(screen==='game'&&mode==='net'){leave();status('Lost the connection.')}else status('Could not connect. Try again.')}}
const status=s=>$('ns').textContent=s;
function onNet(m){
 if(m.t==='hi'){tok=m.tok;code=m.code;status('')}
 if(m.t==='err'){if(m.gone||screen==='game'){tok=null;leave()}status(m.m);go('online')}
 if(m.t==='lobby'){lob=m;if(screen!=='game')go('lobby')}
 if(m.t==='start'){result=null;begin(m.o,m.me,'net');if(m.me<0){watch=true;ended=true}}
 if(m.t==='ev'&&sim&&mode==='net')onEv(m.e);
 if(m.t==='s'&&sim&&mode==='net')onSnap(m);
 if(m.t==='over'){result=m;watch=false;ended=true;setTimeout(()=>{if(result===m)results(m.st)},900)}}
function pred(e){return me===4?!e.v&&!e.busy:!e.trap&&!e.drag&&(e.st==='free'||e.st==='down')&&!e.v&&(!e.act||e.in.m)&&!(e.dash>sim.G.t)}
function onSnap(m){const T=performance.now(),keep=me>=0?{sneak:self().sneak}:null;sim.apply(m.d,me);for(const e of[...sim.S,sim.K]){const b=e.buf||(e.buf=[]);b.push({t:T,...e.net});if(b.length>12)b.shift();if(e.fresh===undefined){e.x=e.net.x;e.z=e.net.z;e.yaw=e.net.yaw;e.fresh=1}}
 if(me<0)return;const e=self();if(first){first=false;cy=me===4?e.yaw:Math.atan2(35-e.x,35-e.z)}
 if(!pred(e)){hist.length=0;return}const st=sendT[m.q];if(st==null)return;const at=st+m.a;let h=null;for(let i=hist.length;i-->1;)if(hist[i-1].t<=at&&hist[i].t>=at){const a=hist[i-1],b=hist[i],k=(at-a.t)/(b.t-a.t||1);h={x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k};break}if(!h)return;
 const ex=e.net.x-h.x,ez=e.net.z-h.z,d=hyp(ex,ez),k=d>1.6?1:d<.05?0:.18;if(k){e.x+=ex*k;e.z+=ez*k;for(const q of hist){q.x+=ex*k;q.z+=ez*k}}}
let first=true;
function sendIn(force){if(me<0)return;const q=self().in,t=performance.now(),k=q.m+'|'+q.sn;if(!force&&t-lastIn<50&&k===lastM)return;lastIn=t;lastM=k;seq++;sendT[seq]=t;delete sendT[seq-60];net({t:'i',q:seq,a:+q.a.toFixed(3),m:q.m,n:q.sn,c:+cy.toFixed(3)})}
function netFrame(dt){const T=performance.now(),rt=T-120;sim.G.t+=dt;
 for(const e of[...sim.S,sim.K]){if(!e.buf||me===e.i&&!ended)continue;const b=e.buf;let a=b[0],c=b[b.length-1];for(let i=1;i<b.length;i++)if(b[i].t>=rt){a=b[i-1];c=b[i];break}const far=hyp(c.x-a.x,c.z-a.z)>3,k=far?1:clamp((rt-a.t)/(c.t-a.t||1),0,1.25);e.x=a.x+(c.x-a.x)*k;e.z=a.z+(c.z-a.z)*k;e.yaw=a.yaw+angd(a.yaw,c.yaw)*Math.min(1,k);e.sp=c.sp}
 if(me<0||ended)return;const e=self();if(e.net&&(e.st==='dead'||e.st==='escaped'))return endMine();readInput();if(!e.net)return;
 if(pred(e)){if(e.in.m&&e.act)e.act=null;sim.walk(e,dt)}else follow(e,dt);
 hist.push({t:T,x:e.x,z:e.z});if(hist.length>90)hist.shift();sendIn()}
function follow(e,dt){const n=e.net,d=hyp(n.x-e.x,n.z-e.z),k=d>4?1:Math.min(1,dt*13);e.x+=(n.x-e.x)*k;e.z+=(n.z-e.z)*k;e.yaw+=angd(e.yaw,n.yaw)*Math.min(1,dt*14);e.sp=n.sp}

/* ================= FLOW ================= */
function go(s){screen=s;for(const k of['menu','online','lobby','perks'])show(k,s===k);show('hud',s==='game');show('ttl',s!=='game');if(s!=='game'){show('end',false);show('pm',false)}if(s==='lobby')drawLobby();if(s==='menu')opts()}
function begin(op,who,md){audio();sim=null;mode=md;me=who;ended=watch=paused=false;sc=null;pings=[];shake=0;hist=[];first=true;lastM='';hudN=0;seq=0;sendT={};setSneak(false);still();
 sim=Y.makeSim(op);if(md==='net')for(const s of sim.S)s.sneak=false;HYW.load(sim,me);go('game');show('end',false);show('pm',false);document.body.classList.toggle('kl',me===4);const e=me>=0?self():sim.S[0];cy=Math.atan2(35-e.x,35-e.z);cp=me===4?.05:.2;$('back').textContent=me===4?'Change view':'Look back';
 now=toT=subT=0;tipped={};buffer=slow=kick=0;$('toast').style.opacity=$('sub').style.opacity=0;intro=2.6;const kl=me===4;$('cdm').textContent=MAPS[op.map].name;$('cdk').textContent=kl?'You are '+KILLERS[op.kk].name:KILLERS[op.kk].name+' is hunting';$('cdt').textContent=kl?KILLERS[op.kk].p.map(q=>q.n).join('  /  '):KILLERS[op.kk].d;$('pp').innerHTML=kl?KILLERS[op.kk].p.map((q,i)=>`<div><i>${ico(q.i)}</i><span><b>${q.n}</b>${q.d}</span></div>`).join(''):'';$('card').classList.remove('in');void $('card').offsetWidth;$('card').classList.add('in');for(const k in BC)delete BC[k];play('drum',.7,null,.6,.9);reveal=0;goal=me<0?null:(L=>L[R()*L.length|0])(GOALS[me===4?'k':'s']);$('cg').textContent='';$('cg').classList.remove('ok');cbL=0;perkL=me<0?[]:self().perks.slice();$('pk').innerHTML=perkL.map(k=>`<i>${ico((PERKS.s[k]||PERKS.k[k]).i)}</i>`).join('')}
function solo(){const k=o.role==='kill';
 begin({map:any(MAPS),kk:any(KILLERS),dif:any(DIFF),seed:R()*2**31|0,khuman:k,surv:NAMES.map((n,i)=>({name:!k&&i===0?(o.name||'You'):n,human:!k&&i===0,perks:loadout('s')})),kperks:loadout('k')},k?4:0,'solo');lock()}
function endMine(){if(ended)return;ended=true;sc=null;show('sc',false);document.exitPointerLock?.();const e=me>=0?self():null;if(ac)quiet();
 setTimeout(()=>{if(!sim||screen!=='game'||result)return;if(mode==='solo')results(sim.stats());else{const s=self();head(s.st==='escaped'?'Escaped':'Sacrificed',s.st==='escaped'?'You got out. Your team is still in there.':'You are out. You can watch how it ends.');$('eb').innerHTML='';show('lv',false);$('again').textContent='Keep watching';$('tomenu').textContent='Leave match';show('end',true)}},1300)}
const head=(a,b)=>{$('et').textContent=a;$('es').textContent=b};
function results(st){if(ac)quiet();show('end',true);show('pm',false);document.exitPointerLock?.();const kn=KILLERS[st.k.kk].name,esd=st.s.filter(s=>s.st==='escaped').length,T=Math.floor(st.t/60)+':'+String(st.t%60).padStart(2,'0');let rows,score;
 if(me===4){const k=st.k.kills;head(['They got away','They got away','Even match','Brutal','Nobody left'][k],`${k} caught, ${esd} escaped.`);score=st.k.score;rows=[['Caught',k],['Hits',st.k.hits],['Hooks',st.k.hooks],['Broken',st.k.breaks]]}
 else if(me>=0){const s=st.s[me];head(s.st==='escaped'?'Escaped':'Sacrificed',s.st==='escaped'?'You got out. '+kn+' did not catch you.':kn+' got you this time.');score=s.score;rows=[['Perfect dodges',s.dodges],['Jukes',s.jukes],['Pallet stuns',s.stuns],['Time in chase',Math.round(s.chase)+'s'],['Generators',s.gens],['Rescues',s.saves],['Totems and chests',s.totems+s.chests]]}
 else{head('Match over',esd+' escaped.');rows=[];score=0}
 if(goal&&me>=0){const n=goalNow(me===4?st.k:st.s[me]);if(n>=goal[1])score+=1000;rows.push(['Challenge',n>=goal[1]?'+1000':n+' of '+goal[1]])}
 const bk=me===4?'bestk':'best',b=store.get(bk,0);if(score>b)store.set(bk,score);rows.push(['Match time',T],['Score',score],['Best',Math.max(b,score)+(score>b?' (new)':'')]);
 {const x0=store.get('xp',0),x1=x0+(score||0);store.set('xp',x1);const A=lvl(x0),B=lvl(x1);show('lv',me>=0);$('lvn').textContent='Level '+B.n;const nw=B.n>A.n?['s','k'].flatMap(w=>Object.values(PERKS[w])).filter(p=>p.lv>A.n&&p.lv<=B.n).map(p=>p.n):[];$('lvp').textContent=nw.length?'New perk'+(nw.length>1?'s':'')+': '+nw.join(', '):'';$('lvx').textContent=B.n>A.n?'Level up!':B.a+' / '+B.b;const f=$('lvb');f.style.transition='none';f.style.width=(B.n>A.n?0:A.a/A.b*100)+'%';void f.offsetWidth;f.style.transition='';f.style.width=B.a/B.b*100+'%'}
 $('eb').innerHTML=rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')+(mode==='net'?st.s.filter((s,i)=>i!==me).map(s=>`<tr><td>${esc(s.name)}${s.bot?' (bot)':''}</td><td>${s.st==='escaped'?'Escaped':'Caught'}</td></tr>`).join(''):'');
 $('again').textContent=mode==='net'?'Back to lobby':'Play again';$('tomenu').textContent=mode==='net'?'Leave':'Main menu'}
$('again').onclick=()=>{if(mode==='solo')return solo();if(result){result=null;sim=null;HYW.title(tmap(),tk());go('lobby')}else{watch=true;show('end',false)}};
$('tomenu').onclick=()=>leave();
function leave(){if(mode==='net'||screen==='lobby'||screen==='online'){net({t:'leave'});tok=null;code='';if(ws){const w=ws;ws=null;w.onclose=null;setTimeout(()=>w.close(),50)}lob=null}sim=null;mode=null;result=null;if(ac)quiet();$('vig').style.opacity=0;show('end',false);show('pm',false);document.exitPointerLock?.();HYW.title(tmap(),tk());go('menu');history.replaceState?.(null,'',location.pathname)}
function pause(v){if(!sim||ended&&!watch)return;paused=v;show('pm',v);if(v){still();document.exitPointerLock?.();if(ac&&mode==='solo')quiet();$('pt').textContent=mode==='net'?'The match keeps running.':'Paused'}else lock()}
$('pause').onclick=()=>pause(!paused);$('resume').onclick=()=>pause(false);$('quit').onclick=()=>leave();$('vol').value=vol;$('sns').value=sens;$('mus').value=mvol;$('mus').oninput=e=>{mvol=+e.target.value;store.set('mvol',mvol)};$('vol').oninput=e=>{vol=+e.target.value;store.set('vol',vol);audio();if(mg)mg.gain.value=vol};$('sns').oninput=e=>{sens=+e.target.value;store.set('sens',sens)};
const gfx=v=>{store.set('gfx',v);HYW.quality(v);chips('gq',{auto:'Auto',low:'Fast',high:'Sharp'},v,gfx)};
$('spec').querySelector('button').onclick=()=>{const L=sim.S.filter(sim.alive);if(L.length){const i=L.indexOf(view());watchI=L[(i+1)%L.length].i}};
const tmap=()=>any(MAPS),tk=()=>any(KILLERS);
const chips=(id,L,sel,f)=>{$(id).innerHTML=Object.entries(L).map(([k,v])=>`<button data-v="${k}" aria-pressed="${k===sel}">${v}</button>`).join('');$(id).onclick=e=>{const b=e.target.closest('button');if(b){audio();play('click',.4,null,1,0);f(b.dataset.v)}}};
gfx(store.get('gfx','auto'));
const opts=()=>{device();const L=lvl(store.get('xp',0));$('ml').textContent=store.get('xp',0)?'Level '+L.n+'. Best as survivor '+store.get('best',0)+', as killer '+store.get('bestk',0)+'.':''},pickRole=r=>()=>{o.role=r;store.set('role',r);audio();solo()};
let pw='s';function drawPerks(){const L=loadout(pw),n=level();chips('pt2',{s:'Survivor',k:'Killer'},pw,v=>{pw=v;drawPerks()});$('pc').textContent=L.length+' of 4 picked';
 $('pl').innerHTML=Object.entries(PERKS[pw]).map(([k,p])=>`<button data-v="${k}" aria-pressed="${L.includes(k)}" ${p.lv>n?'disabled':''}><i>${ico(p.lv>n?'lock':p.i)}</i><span><b>${p.n}</b>${p.d}${p.lv>n?' Opens at level '+p.lv+'.':''}</span></button>`).join('')}
$('pl').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const k=b.dataset.v;let L=loadout(pw);if(L.includes(k))L=L.filter(q=>q!==k);else if(L.length>3){$('pc').textContent='4 is the most. Tap one to take it off first.';return}else L.push(k);store.set('pk_'+pw,L);play('click',.4,null,1,0);const y=$('pl').scrollTop;drawPerks();$('pl').scrollTop=y};
$('pkb').onclick=()=>{audio();pw=o.role==='kill'?'k':'s';go('perks');drawPerks()};$('pb').onclick=()=>go('menu');
$('asS').onclick=pickRole('surv');$('asK').onclick=pickRole('kill');
$('onl').onclick=()=>{audio();if(!ONLINE){return}status('');go('online')};if(!ONLINE){const a=document.createElement('a');a.href=LIVE;a.target='_blank';a.rel='noopener';a.className='alt';a.id='onl';a.textContent='Play online';$('onl').replaceWith(a)}
$('nm').value=o.name;const who=()=>{o.name=$('nm').value.trim().slice(0,14);store.set('name',o.name);return{name:o.name,role:o.role,pk:{s:loadout('s'),k:loadout('k')}}};
$('quick').onclick=()=>connect({t:'quick',...who()});$('make').onclick=()=>connect({t:'make',...who()});$('join').onclick=()=>{const c=$('cd').value.trim().toUpperCase();if(c.length!==4)return status('Room codes have 4 letters.');connect({t:'join',code:c,...who()})};$('nb').onclick=()=>leave();
$('cd').onkeydown=e=>{if(e.key==='Enter')$('join').click()};
let copyT=0;function drawLobby(){if(!lob)return;const p=lob.ps.find(q=>q.id===lob.me)||{},host=lob.host===lob.me;$('lc').textContent=lob.code;$('ll').innerHTML=lob.ps.map(q=>`<li><b>${esc(q.name)}${q.id===lob.me?' (you)':''}</b><span>${q.role==='kill'?'Killer':'Survivor'}</span></li>`).join('')+(lob.ps.length<5?`<li class="e"><span>${5-lob.ps.length} open. Bots fill empty spots.</span></li>`:'');
 chips('lr',{surv:'Survivor',kill:'Killer'},p.role,v=>{o.role=v;store.set('role',v);net({t:'pref',role:v})});
 $('lw').textContent=lob.cd?'Starts in '+lob.cd+' seconds':lob.ps.filter(q=>q.role==='kill').length>1?'More than one wants killer, so it will be picked at random.':host?'':'Waiting for the host to start.';show('lgo',host);$('lgo').textContent=lob.cd?'Start now':'Start match'}
$('lgo').onclick=()=>{audio();net({t:'go'})};$('lb').onclick=()=>leave();
$('lcp').onclick=()=>{const u=location.origin+'/?room='+lob.code,b=$('lcp'),ok=()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy link',1500)};navigator.clipboard?.writeText(u).then(ok,()=>{b.textContent=u})};

/* ================= FRAME ================= */
let last=0,bt=0,mt=0,brT=0;
function camera(dt){const e=view(),kl=e===sim.K,back=(lookBack||keys.KeyF)&&me!==4,F=kl&&fp&&!watch&&intro<=.9;kick+=((e.sp>5?7:0)+(kl&&e.busy&&e.busy.t==='rush'?6:0)-kick)*Math.min(1,dt*6);HYW.first(F,kick,dt);
 const f0=cy+(back?PI:0),f=[Math.sin(f0),Math.cos(f0)],cpx=Math.cos(cp);shake=Math.max(0,shake-dt);const j=shake*.25,jx=(R()-.5)*j,jy=(R()-.5)*j;
 if(F){HYW.cut();const bob=Math.sin(HYW.phase()*2)*.035*Math.min(1,e.sp/4),st=e.busy&&e.busy.t==='stun'?.25:0;const h=2.02+bob-(e.v?-.35:0);cam.position.set(e.x+f[0]*.12+jx,h+jy,e.z+f[1]*.12);const pi=clamp(cp-.05,-.6,.9)+st;cam.lookAt(e.x+f[0]*4*Math.cos(pi)+f[0]*.12,h-Math.sin(pi)*4,e.z+f[1]*4*Math.cos(pi)+f[1]*.12);return}
 const low=kl?2.4:e.st==='carried'?2.05:e.st==='down'?.7:e.sneak&&e.st==='free'?1.15:1.6,hy=low+(e.st==='hooked'?.5:0),of=kl?.85:.35,rx=-f[1]*of,rz=f[0]*of,D=kl?4.6:4.3;let b=D;for(let q=.3;q<D;q+=.12){const y=hy+Math.sin(cp)*q,x=e.x+rx-f[0]*cpx*q,z=e.z+rz-f[1]*cpx*q,c=sim.W.g[I(clamp(x|0,0,N-1),clamp(z|0,0,N-1))];if(y<3.15&&(c===1||c===6||c===9)||y<.2){b=q-.3;break}}
 b=Math.max(.35,b);camD=b<camD?b:camD+(b-camD)*Math.min(1,dt*5);cam.position.set(e.x+rx-f[0]*cpx*camD+jx,Math.max(.25,hy+Math.sin(cp)*camD+jy),e.z+rz-f[1]*cpx*camD);cam.lookAt(e.x+rx+f[0]*4*cpx,hy-Math.sin(cp)*4+.1,e.z+rz+f[1]*4*cpx);if(intro>0){const k=clamp(intro/2.2,0,1),q=k*k*(3-2*k);if(q>0){const a=f0+q*1.5,x=e.x-Math.sin(a)*(4+q*9),z=e.z-Math.cos(a)*(4+q*9);cam.position.lerp(V3.set(x,3+q*10,z),q);cam.lookAt(e.x+(f[0]*4+rx)*(1-q),1.2+(hy-Math.sin(cp)*4-1.1)*(1-q),e.z+(f[1]*4+rz)*(1-q))}}HYW.hideBody(e,camD<.75);HYW.cut(e.x+rx*.5,kl?1.7:1.2,e.z+rz*.5)}
function ambience(dt){const e=view(),K=sim.K,G=sim.G,kl=me===4&&!watch,d=dist(e,K),kd=KILLERS[G.kk],dark=sim.ulting('hush')||K.stalk>G.t||K.hushT>G.t||K.busy&&K.busy.t==='phase',tr=(K.st==='chase'?Math.max(kd.terror,16):kd.terror)*(K.perks&&K.perks.includes('boots')?.7:1),f=kl||dark?0:clamp(1-d/tr,0,1),c=K.st==='chase'&&K.tgt===e&&!kl;
 const hot=c||kl&&K.st==='chase',alive=e.st!=='dead'&&e.st!=='escaped';
 /* heartbeat: one beat drives the sound, the heart on screen and the red pulse together */
 beatA=Math.max(0,beatA-dt*3.4);if(f>0&&alive&&(bt-=dt)<0){bt=1.02-f*.58;beatA=1;play('beat',(.45+f*.75)*(hot?.7:1),null,1,.05)}
 const H=$('hrt');H.style.opacity=f>0&&alive?clamp(.35+f,0,1):0;if(f>0){H.style.transform=`translateX(-50%) scale(${(.72+f*.5+beatA*beatA*(.12+f*.3)).toFixed(3)})`;H.style.setProperty('--h',c?'#ff3a22':f>.6?'#e2482d':'#b8543f')}
 $('vig').style.opacity=kl?(K.busy&&K.busy.t==='stun'?.5:0):clamp(f*.22+beatA*f*.5+(e.hp<2?.14:0)+(c?.1:0),0,.85);
 document.body.classList.toggle('phase',kl&&!!K.busy&&K.busy.t==='phase');document.body.classList.toggle('rage',kl&&K.ultT>G.t);music('chase',hot&&alive&&!(dark&&!kl)?(kl?.42:.55):0,.12,{foreman:.96,hush:1.05,jack:.94,handy:1.04}[G.kk]||1);music('near',!hot&&alive?(f>0?.12+f*.4:G.end?.3:0):0,.8);
 let g=0;for(const q of sim.W.gens){const on=q.done||q.hot>G.t-.4;if(on){const x=dist(q,e);g=Math.max(g,(q.done?.4:.5)*Math.max(0,1-x/17)**2)}}loop('gen',g);loop('wind',MAPS[G.map]===MAPS.frost?.32:.13);{let q=0;for(const t of sim.W.totems)if(t.s&&t.s!=='x')q=Math.max(q,Math.max(0,1-dist(t,e)/13)**2);loop('fire',q*.5)}loop('breath',!kl&&e.hp<2&&e.st==='free'?.16:0);
 if((brT-=dt)<0){brT=18+R()*25;if(G.map!=='asylum'&&G.map!=='frost')play(G.map==='farm'?'crow':'owl',.16,null,1,.6)}
 HYW.steps((ent,isK)=>{if(isK&&K.busy&&K.busy.t==='phase')return;const s=MAPS[G.map]===MAPS.frost?'snow':G.map==='asylum'?'stone':'grass',q=ent===e&&!(isK&&!fp);if(isK){if(G.kk==='hush'&&!q)return;play('heavy',q?.35:1.1,q?null:ent,.75,.15);play(s,q?.2:.4,q?null:ent,.75,.05)}else play(s,(ent.sneak?.08:.3)*(q?.8:1.5),q?null:ent,1,.05)})}
/* one bad frame must never stop the game: log it and carry on with the next */
let oops=0;function frame(ts){requestAnimationFrame(frame);try{frame1(ts)}catch(e){if(oops++<5)console.error(e);try{rn.render(scene,cam)}catch(_){}}}
/* phones can take the graphics away when memory runs low. Bring the picture back, or offer a restart. */
let lost=0;cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=1;still();if(sim&&mode==='solo'&&!ended)pause(true);setTimeout(()=>{if(lost)show('gone',true)},1500)});cv.addEventListener('webglcontextrestored',()=>{lost=0;show('gone',false)});$('gonb').onclick=()=>location.reload();
function frame1(ts){const dt=clamp((ts-last)/1000||.016,.001,.05);last=ts;now+=dt;const real=Math.max(0,ts-(frame.p||ts))/1000;HYW.pace(real);frame.p=ts;if(intro>0)intro-=Math.min(.3,real);
 if(sim&&screen==='game'){
  if(mode==='solo'){if(!paused&&!(ended&&$('end').hidden===false)){if(!ended)readInput();else self().in.m=0;const sd=slow>0?dt*.25:dt;slow-=dt;sim.step(sd);onEv(sim.drain());if(!sim)return}}else netFrame(dt);
  const e=me>=0?self():null;
  if(!ended&&e&&me!==4){const A=e.act;if(sc){sc.t+=paused?0:dt;if(!A&&e.st!=='free')sc=null;else if(!A||A.t!=='gen'&&A.t!=='heal'){if(!A&&e.in.m)endCheck(0);else sc=null}else if(sc.t/1.25*2*PI>sc.z+.86)endCheck(0)}else if(A&&(A.t==='gen'||A.t==='heal')&&!paused&&(scT-=dt)<0)startCheck();if(sc)$('nd').setAttribute('transform',`rotate(${sc.t/1.25*360})`)}show('sc',!!sc);document.body.classList.toggle('dim',paused||!$('end').hidden||intro>.4);
  if(buffer>now&&e&&!ended&&!paused&&me!==4&&!sc&&!e.act&&sim.ctx(me))press();
  if(now>toT)$('toast').style.opacity=0;if(now>subT)$('sub').style.opacity=0;show('dotc',me===4&&fp&&!watch&&!ended&&intro<=0);
  if(!paused||mode==='net'){camera(dt);HYW.draw(sim,dt,view(),me,watch);if(!ended||watch){ambience(dt);hud();markers()}}}
 else{HYW.titleFrame(dt);music('near',document.hidden?0:.16,1.5)}
 rn.render(scene,cam)}
$('sc').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();press()});
document.addEventListener('click',e=>{if(e.target.closest('.go,.alt'))play('click',.4,null,1,0)});
show('ld',false);opts();go('menu');HYW.title(tmap(),tk());requestAnimationFrame(frame);
{const c=new URLSearchParams(location.search).get('room');if(c&&ONLINE){$('cd').value=c.slice(0,4).toUpperCase();go('online');status('Pick a name, then tap Join.')}}
window.HY={get sim(){return sim},get me(){return me},get lob(){return lob},get ws(){return ws},set cam(v){[cy,cp]=v},get cy(){return cy},begin,go,get sc(){return sc},buf,MUS,get ac(){return ac},get mg(){return mg},get mode(){return mode},set fp(v){fp=v}};
}
