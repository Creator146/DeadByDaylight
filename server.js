// Hollow Yard server: serves the page and runs online matches.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const Y=require('./public/sim.js');
const PUB=path.join(__dirname,'public'),TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const files={};for(const f of fs.readdirSync(PUB))if(TYPES[path.extname(f)]){const b=fs.readFileSync(path.join(PUB,f));files['/'+f]={b,z:require('zlib').gzipSync(b),t:TYPES[path.extname(f)],e:'"'+crypto.createHash('sha1').update(b).digest('hex').slice(0,16)+'"'}}
files['/']=files['/index.html'];
const server=http.createServer((q,r)=>{const p=q.url.split('?')[0];if(p==='/healthz'){r.end('ok');return}const f=files[p];if(!f){r.writeHead(404);r.end('Not found');return}
 if(q.headers['if-none-match']===f.e){r.writeHead(304);r.end();return}const gz=/gzip/.test(q.headers['accept-encoding']||'');r.writeHead(200,{'content-type':f.t,etag:f.e,'cache-control':'no-cache','x-content-type-options':'nosniff',...(gz?{'content-encoding':'gzip'}:{})});r.end(gz?f.z:f.b)});

const wss=new WebSocketServer({server,path:'/ws',maxPayload:1024}),rooms=new Map(),MAXROOMS=+process.env.MAX_ROOMS||20;
const has=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k),rnd=a=>a[Math.random()*a.length|0];
const clean=n=>String(n??'').replace(/[^\p{L}\p{N} _.-]/gu,'').replace(/\s+/g,' ').trim().slice(0,14)||'Player';
const send=(p,o)=>{if(p.ws&&p.ws.readyState===1&&p.ws.bufferedAmount<2e5)p.ws.send(typeof o==='string'?o:JSON.stringify(o))};
const code=()=>{let c;do{c='';for(let i=0;i<4;i++)c+=rnd('ABCDEFGHJKLMNPQRSTUVWXYZ')}while(rooms.has(c));return c};
function newRoom(pub){if(rooms.size>=MAXROOMS)return null;const r={code:code(),pub,ps:[],st:'lobby',map:'random',dif:'normal',cd:0,sim:null,n:0};rooms.set(r.code,r);return r}
function lobby(r){const o={t:'lobby',code:r.code,pub:r.pub,map:r.map,dif:r.dif,cd:r.cd?Math.max(0,Math.ceil((r.cd-Date.now())/1000)):0,ps:r.ps.map(p=>({id:p.id,name:p.name,role:p.role,kk:p.kk,on:!!p.ws}))};r.ps.forEach((p,i)=>send(p,{...o,me:p.id,host:r.ps[0].id}))}
function join(r,ws,m){const p={id:crypto.randomBytes(4).toString('hex'),tok:crypto.randomBytes(12).toString('hex'),ws,name:clean(m.name),role:'any',kk:'foreman',slot:-1,room:r,seq:0,at:0};pref(p,m);r.ps.push(p);ws.p=p;send(p,{t:'hi',tok:p.tok,code:r.code});if(r.pub&&!r.cd)r.cd=Date.now()+25000;lobby(r);return p}
function pref(p,m){if(['any','surv','kill'].includes(m.role))p.role=m.role;if(has(Y.KILLERS,m.kk)||m.kk==='random')p.kk=m.kk}
function leave(p,hard){const r=p.room;p.ws=null;if(!r||!rooms.has(r.code))return;
 if(r.st==='play'&&p.slot>=0)r.sim.setHuman(p.slot,false);
 if(hard||r.st==='lobby'){r.ps=r.ps.filter(q=>q!==p);p.room=null}
 if(!r.ps.some(q=>q.ws)){if(r.st==='lobby'||hard)rooms.delete(r.code);else r.dead=Date.now()+30000}else if(r.st==='lobby')lobby(r)}
function start(r){r.cd=0;const ps=r.ps.filter(p=>p.ws),ks=ps.filter(p=>p.role==='kill');let k=ks.length?rnd(ks):ps.length>4?rnd(ps.filter(p=>p.role==='any').length?ps.filter(p=>p.role==='any'):ps):ps.length>1&&ps.some(p=>p.role==='any')?rnd(ps.filter(p=>p.role==='any')):null;
 const kk=k&&k.kk!=='random'?k.kk:rnd(Object.keys(Y.KILLERS)),sv=ps.filter(p=>p!==k).slice(0,4),map=r.map==='random'?rnd(Object.keys(Y.MAPS)):r.map;
 const o={map,kk,dif:r.dif,seed:Math.random()*2**31|0,surv:Y.NAMES.map((n,i)=>sv[i]?{name:sv[i].name,human:1}:{name:n,human:0}),khuman:!!k,kname:k?k.name:undefined};
 for(const p of r.ps)p.slot=-1;sv.forEach((p,i)=>p.slot=i);if(k)k.slot=4;
 try{r.sim=Y.makeSim(o)}catch(e){console.error(e);r.sim=null;return}
 r.o=o;r.st='play';r.n=0;r.last=Date.now();r.dead=0;for(const p of r.ps){p.seq=0;p.at=0;send(p,{t:'start',o,me:p.slot})}}
function finish(r){const st=r.sim.stats();for(const p of r.ps)send(p,{t:'over',st,me:p.slot});r.st='lobby';r.sim=null;r.ps=r.ps.filter(p=>p.ws);if(!r.ps.length){rooms.delete(r.code);return}for(const p of r.ps)p.slot=-1;r.cd=r.pub?Date.now()+40000:0;lobby(r)}
function tick(r,now){
 if(r.st==='lobby'){if(r.cd){if(now>r.cd)start(r);else if((r.n=(r.n+1)%30)===0)lobby(r)}return}
 if(r.dead&&now>r.dead){rooms.delete(r.code);return}
 const s=r.sim;let el=Math.min(200,now-r.last);const h=1000/30;while(el>=h&&!s.G.over){s.step(h/1000);el-=h;r.n++}r.last=now-el;
 const ev=s.drain();if(ev.length)for(const p of r.ps){const e=ev.filter(q=>q[0]===-1||q[0]===p.slot);if(e.length)send(p,{t:'ev',e})}
 if(now-(r.sn||0)>=62){r.sn=now;const d=JSON.stringify(s.snap());for(const p of r.ps)send(p,`{"t":"s","q":${p.seq},"a":${p.at?now-p.at:0},"d":${d}}`)}
 if(s.G.over)finish(r)}
setInterval(()=>{const now=Date.now();for(const r of[...rooms.values()])try{tick(r,now)}catch(e){console.error('room',r.code,e);for(const p of r.ps)send(p,{t:'err',m:'That match broke. Please start again.'});rooms.delete(r.code)}},16);

const num=v=>Number.isFinite(v)?v:0;
wss.on('connection',ws=>{ws.ok=true;ws.n=0;ws.nt=Date.now();ws.on('pong',()=>ws.ok=true);ws.on('error',()=>{});
 ws.on('message',(b,bin)=>{const now=Date.now();if(now-ws.nt>1000){ws.nt=now;ws.n=0}if(++ws.n>90||bin)return;let m;try{m=JSON.parse(b)}catch(e){return}if(!m||typeof m!=='object')return;const p=ws.p,r=p&&p.room;
  if(m.t==='ping'){ws.send('{"t":"pong"}');return}
  if(!p){let q=null;
   if(m.t==='quick'){for(const x of rooms.values())if(x.pub&&x.st==='lobby'&&x.ps.length<5){q=x;break}q=q||newRoom(true)}
   if(m.t==='make')q=newRoom(false);
   if(m.t==='join'){q=rooms.get(String(m.code||'').toUpperCase());if(!q)return ws.send(JSON.stringify({t:'err',m:'No room with that code.'}));if(q.st==='play')return ws.send(JSON.stringify({t:'err',m:'That room is mid-match. Try again in a few minutes.'}));if(q.ps.length>=5)return ws.send(JSON.stringify({t:'err',m:'That room is full.'}))}
   if(m.t==='back'){q=rooms.get(String(m.code||''));const o=q&&q.ps.find(x=>x.tok===m.tok);if(!o)return ws.send(JSON.stringify({t:'err',m:'That match has ended.',gone:1}));if(o.ws&&o.ws!==ws){o.ws.p=null;o.ws.close()}o.ws=ws;ws.p=o;q.dead=0;send(o,{t:'hi',tok:o.tok,code:q.code});if(q.st==='play'){if(o.slot>=0)q.sim.setHuman(o.slot,true);send(o,{t:'start',o:q.o,me:o.slot,re:1})}else lobby(q);return}
   if(['quick','make','join'].includes(m.t)){if(!q)return ws.send(JSON.stringify({t:'err',m:'Servers are full right now. Try again soon.'}));join(q,ws,m)}return}
  if(!r)return;
  if(m.t==='leave'){leave(p,true);ws.p=null;return}
  if(r.st==='lobby'){const host=r.ps[0]===p;if(m.t==='pref'){pref(p,m);lobby(r)}if(host&&m.t==='set'){if(has(Y.MAPS,m.map)||m.map==='random')r.map=m.map;if(has(Y.DIFF,m.dif))r.dif=m.dif;lobby(r)}if(host&&m.t==='go')start(r);return}
  const s=r.sim,i=p.slot;if(!s||i<0)return;const e=i===4?s.K:s.S[i];
  if(m.t==='i'){e.in.a=num(m.a);e.in.m=m.m?1:0;e.in.sn=m.n?1:0;e.in.cy=num(m.c);p.seq=num(m.q);p.at=now}
  if(m.t==='u')s.use(i);if(i===4){if(m.t==='at'){e.in.cy=num(m.c);s.attack()}if(m.t==='pw'){e.in.cy=num(m.c);s.power()}}else{if(m.t==='da')s.dash(i);if(m.t==='ck')s.check(i,m.r===2?2:m.r===1?1:0)}});
 ws.on('close',()=>{const p=ws.p;if(p&&p.ws===ws)leave(p,false)})});
setInterval(()=>{for(const ws of wss.clients){if(!ws.ok){ws.terminate();continue}ws.ok=false;ws.ping()}},15000);
server.listen(process.env.PORT||3000,()=>console.log('Hollow Yard on',server.address().port));

// After a deploy, join a room through the public address once, so the logs show that online play really works from outside.
if(process.env.RENDER_EXTERNAL_URL)setTimeout(()=>{const W=require('ws'),t0=Date.now(),w=new W(process.env.RENDER_EXTERNAL_URL.replace(/^http/,'ws')+'/ws');let n=0,b=0;
 w.on('open',()=>w.send('{"t":"make","name":"Check"}'));w.on('message',d=>{const m=JSON.parse(d);b+=d.length;if(m.t==='hi')w.send('{"t":"go"}');if(m.t==='start')console.log('self-check: match started on',m.o.map,'after',Date.now()-t0,'ms');if(m.t==='s'&&++n===60){console.log('self-check: ok, 60 updates,',Math.round(b/1024),'KB');w.send('{"t":"leave"}');w.close()}});w.on('error',e=>console.log('self-check: FAILED',e.message))},20000);
