'use strict';
const express  = require('express');
const http     = require('http');
const { Server } = require('socket.io');
const path     = require('path');

const app  = express();
const srv  = http.createServer(app);
const io   = new Server(srv, { cors:{ origin:'*' } });

// Serve socket.io client explicitly (fixes CDN fallback issues on Render)
app.get('/socket.io/socket.io.js', (req, res) => {
  res.sendFile(require.resolve('socket.io/client-dist/socket.io.js'));
});
app.get('/favicon.ico', (req, res) => res.status(204).end());
app.use(express.static(path.join(__dirname)));

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const TILE            = 40;
const COLS            = 44;
const ROWS            = 30;
const TICK_MS         = 1000/60;

// Tile types
const T = { FLOOR:0, WALL:1, WINDOW:2, GEN:3, HOOK:4, EXIT:5, PALLET:6, DOOR:7, BUSH:8 };

// Speeds (px/tick)
const SURV_SPEED      = 2.7;
const SURV_INJ_SPD    = 2.0;
const SURV_BOOST_SPD  = 3.6;
const KILL_SPEED      = 3.5;
const KILL_CARRY      = 2.4;

// Radii
const SURV_R          = 10;
const KILL_R          = 12;

// Ranges
const HIT_RANGE       = 56;
const VAULT_RANGE     = 46;
const INTERACT_R      = 62;
const FLEE_RANGE      = 220;
const HEAL_RANGE      = 52;

// Cooldowns / timers (ticks)
const HIT_CD          = 60;   // 1 second
const VAULT_CD_SURV   = 38;
const VAULT_CD_KILL   = 90;
const STUN_VAULT      = 30;
const STUN_PALLET     = 70;
const GEN_TICKS       = 480;
const EXIT_TICKS      = 260;
const HOOK_STAGE_TICKS= 1800; // 30s per stage
const ENDURANCE_DUR   = 120;
const CARRY_WIGGLE    = 600;  // 10s
const WIGGLE_THRESH   = 220;
const SURV_BOOST_DUR  = 120;
const HEAL_TICKS      = 300;  // 5s to heal injured→healthy
const REVIVE_TICKS    = 480;  // 8s to revive downed→injured
const ANTI_CAMP_RANGE = 3*40; // 3 tiles
const ANTI_CAMP_TICKS = 600;  // 10 seconds at 60fps
const SELF_UNHOOK_TICKS = 120; // 2s to self-unhook once unlocked

// ─── MAP BUILDER ─────────────────────────────────────────────────────────────
function buildMap() {
  const map = new Uint8Array(COLS * ROWS).fill(T.FLOOR);
  const set = (r,c,t) => { if(r>=0&&r<ROWS&&c>=0&&c<COLS) map[r*COLS+c]=t; };
  const fill = (r1,c1,r2,c2,t) => { for(let r=r1;r<=r2;r++) for(let c=c1;c<=c2;c++) set(r,c,t); };
  const hwall = (r,c1,c2) => { for(let c=c1;c<=c2;c++) set(r,c,T.WALL); };
  const vwall = (c,r1,r2) => { for(let r=r1;r<=r2;r++) set(r,c,T.WALL); };

  // ── Building 1 (top-left) ──
  // Outer walls with 2-wide door openings
  hwall(2,2,18); hwall(12,2,18);
  vwall(2,2,12); vwall(18,2,12);
  // Doors: south wall gap at c=9-10, east wall gap at r=6-7
  set(12,9,T.DOOR); set(12,10,T.DOOR);
  set(6,18,T.DOOR); set(7,18,T.DOOR);
  // Inner wall with window
  hwall(7,4,9); set(7,10,T.WINDOW); hwall(7,11,16);
  // Gens and hooks inside
  set(4,5,T.GEN); set(4,15,T.GEN);
  set(9,5,T.HOOK); set(9,15,T.HOOK);

  // ── Building 2 (top-right) ──
  hwall(2,24,41); hwall(12,24,41);
  vwall(24,2,12); vwall(41,2,12);
  set(12,31,T.DOOR); set(12,32,T.DOOR);
  set(6,24,T.DOOR); set(7,24,T.DOOR);
  hwall(7,26,29); set(7,30,T.WINDOW); hwall(7,31,39);
  set(4,27,T.GEN); set(4,38,T.GEN);
  set(9,27,T.HOOK); set(9,38,T.HOOK);

  // ── Building 3 (bottom-left) ──
  hwall(18,2,18); hwall(27,2,18);
  vwall(2,18,27); vwall(18,18,27);
  set(18,9,T.DOOR); set(18,10,T.DOOR);
  set(22,18,T.DOOR); set(23,18,T.DOOR);
  hwall(22,4,8); set(22,9,T.WINDOW); hwall(22,10,16);
  set(20,5,T.GEN); set(25,14,T.GEN);
  set(25,5,T.HOOK); set(20,14,T.HOOK);

  // ── Building 4 (bottom-right) ──
  hwall(18,24,41); hwall(27,24,41);
  vwall(24,18,27); vwall(41,18,27);
  set(18,31,T.DOOR); set(18,32,T.DOOR);
  set(22,24,T.DOOR); set(23,24,T.DOOR);
  hwall(22,26,30); set(22,31,T.WINDOW); hwall(22,32,39);
  set(20,27,T.GEN); set(25,38,T.GEN);
  set(25,27,T.HOOK); set(20,38,T.HOOK);

  // ── Centre structure ──
  hwall(13,19,24); hwall(16,19,24);
  vwall(19,13,16); vwall(24,13,16);
  set(13,21,T.DOOR); set(13,22,T.DOOR);
  set(16,21,T.DOOR); set(16,22,T.DOOR);
  set(14,21,T.WINDOW);
  set(14,22,T.GEN);

  // ── Exit gates ──
  fill(0,19,0,24,T.EXIT);
  fill(29,19,29,24,T.EXIT);

  // ── Pallets ──
  // GOD pallets (2) — wide open corridors
  set(14,1,T.PALLET);  // west corridor god
  set(14,43,T.PALLET); // east corridor god
  // SAFE pallets (5) — near windows/loops
  set(12,20,T.PALLET); set(12,23,T.PALLET);
  set(7,20,T.PALLET);  set(7,23,T.PALLET);
  set(17,11,T.PALLET);
  // UNSAFE pallets (10)
  set(2,11,T.PALLET);  set(2,31,T.PALLET);
  set(27,11,T.PALLET); set(27,31,T.PALLET);
  set(14,9,T.PALLET);  set(14,34,T.PALLET);
  set(5,20,T.PALLET);  set(24,20,T.PALLET);
  set(10,20,T.PALLET); set(19,20,T.PALLET);

  // ── Bushes (decorative) ──
  for(const [r,c] of [[1,1],[1,42],[28,1],[28,42],[14,11],[14,32],[7,11],[21,11]]){
    if(map[r*COLS+c]===T.FLOOR) set(r,c,T.BUSH);
  }

  return map;
}

const MAP = buildMap();

function tileAt(r,c){ if(r<0||r>=ROWS||c<0||c>=COLS) return T.WALL; return MAP[r*COLS+c]; }
function isSolid(r,c){ const t=tileAt(r,c); return t===T.WALL; }
function isPassable(r,c){ const t=tileAt(r,c); return t!==T.WALL; }

// ─── PHYSICS ─────────────────────────────────────────────────────────────────
function collisionPoints(x,y,r){
  return [
    [x-r,y-r],[x,y-r],[x+r,y-r],
    [x-r,y],           [x+r,y],
    [x-r,y+r],[x,y+r],[x+r,y+r],
  ];
}

function isStuck(x,y,r){
  for(const [px,py] of collisionPoints(x,y,r)){
    if(isSolid(Math.floor(py/TILE),Math.floor(px/TILE))) return true;
  }
  return false;
}

function unstuck(e,r){
  if(!isStuck(e.x,e.y,r)) return;
  for(let dist=1;dist<=TILE*2;dist+=2){
    for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]){
      const nx=e.x+dx*dist, ny=e.y+dy*dist;
      if(!isStuck(nx,ny,r)){e.x=nx;e.y=ny;return;}
    }
  }
}

function moveEntity(e, dx, dy, r, palletMap){
  const steps=6;
  const sx=dx/steps, sy=dy/steps;
  for(let i=0;i<steps;i++){
    // Try full move
    const nx=e.x+sx, ny=e.y+sy;
    let blocked=false;
    for(const [px,py] of collisionPoints(nx,ny,r)){
      const tr=Math.floor(py/TILE), tc=Math.floor(px/TILE);
      if(isSolid(tr,tc)){ blocked=true; break; }
      if(palletMap&&palletMap[tr*COLS+tc]){ blocked=true; break; }
    }
    if(!blocked){ e.x=nx; e.y=ny; continue; }
    // Try X only
    let xok=true;
    for(const [px,py] of collisionPoints(e.x+sx,e.y,r)){
      const tr=Math.floor(py/TILE), tc=Math.floor(px/TILE);
      if(isSolid(tr,tc)||( palletMap&&palletMap[tr*COLS+tc])){ xok=false; break; }
    }
    if(xok){ e.x+=sx; continue; }
    // Try Y only
    let yok=true;
    for(const [px,py] of collisionPoints(e.x,e.y+sy,r)){
      const tr=Math.floor(py/TILE), tc=Math.floor(px/TILE);
      if(isSolid(tr,tc)||( palletMap&&palletMap[tr*COLS+tc])){ yok=false; break; }
    }
    if(yok){ e.y+=sy; }
  }
  unstuck(e,r);
}

// ─── VAULT ───────────────────────────────────────────────────────────────────
function nearestVaultable(x,y,range,palletMap){
  const cr=Math.floor(y/TILE), cc=Math.floor(x/TILE);
  let best=null, bd=Infinity;
  for(let dr=-2;dr<=2;dr++) for(let dc=-2;dc<=2;dc++){
    const r=cr+dr, c=cc+dc;
    const t=tileAt(r,c);
    const isWin=t===T.WINDOW;
    const isPal=t===T.PALLET&&palletMap&&palletMap[r*COLS+c];
    if(!isWin&&!isPal) continue;
    const wx=c*TILE+TILE/2, wy=r*TILE+TILE/2;
    const d=Math.hypot(x-wx,y-wy);
    if(d<range&&d<bd){ bd=d; best={r,c,wx,wy,t}; }
  }
  return best;
}

function doVault(e,v){
  const ex=e.x, ey=e.y;
  const dx=ex-v.wx, dy=ey-v.wy;
  const len=Math.hypot(dx,dy)||1;
  const dist=TILE*1.1;
  const offsets=[[dist,0],[-dist,0],[0,dist],[0,-dist],[dist*.7,dist*.7],[-dist*.7,dist*.7],[dist*.7,-dist*.7],[-dist*.7,-dist*.7]];
  for(const [ox,oy] of offsets){
    const nx=v.wx+ox, ny=v.wy+oy;
    if(Math.sign(ox||oy)===Math.sign(dx||dy)) continue;
    if(!isStuck(nx,ny,SURV_R)){e.x=nx;e.y=ny;return true;}
  }
  // Fallback: push through
  const nx=v.wx-(dx/len)*dist, ny=v.wy-(dy/len)*dist;
  if(!isStuck(nx,ny,SURV_R)){e.x=nx;e.y=ny;return true;}
  return false;
}

// ─── BOT PATHFINDING ─────────────────────────────────────────────────────────
// Simple grid-based A* for bots
function heuristic(r1,c1,r2,c2){ return Math.abs(r1-r2)+Math.abs(c1-c2); }

function aStar(sr,sc,er,ec,maxSteps=400){
  if(sr===er&&sc===ec) return [];
  const key=(r,c)=>r*COLS+c;
  const open=new Map();
  const closed=new Set();
  const parent=new Map();
  const g=new Map();
  const start=key(sr,sc);
  open.set(start,heuristic(sr,sc,er,ec));
  g.set(start,0);
  let steps=0;
  while(open.size>0&&steps++<maxSteps){
    // Pick lowest f
    let bestKey=null,bestF=Infinity;
    for(const [k,f] of open){ if(f<bestF){bestF=f;bestKey=k;} }
    if(bestKey===null) break;
    const cr=Math.floor(bestKey/COLS), cc=bestKey%COLS;
    if(cr===er&&cc===ec){
      // Reconstruct path
      const path=[];
      let cur=bestKey;
      while(parent.has(cur)){
        path.unshift({r:Math.floor(cur/COLS),c:cur%COLS});
        cur=parent.get(cur);
      }
      return path;
    }
    open.delete(bestKey);
    closed.add(bestKey);
    for(const [dr,dc] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const nr=cr+dr, nc=cc+dc;
      if(nr<0||nr>=ROWS||nc<0||nc>=COLS) continue;
      if(!isPassable(nr,nc)) continue;
      const nk=key(nr,nc);
      if(closed.has(nk)) continue;
      const ng=(g.get(bestKey)||0)+(dr&&dc?1.41:1);
      if(!g.has(nk)||ng<g.get(nk)){
        g.set(nk,ng);
        parent.set(nk,bestKey);
        open.set(nk,ng+heuristic(nr,nc,er,ec));
      }
    }
  }
  return null; // no path
}

// Line-of-sight check between two tiles (Bresenham)
function hasLOS(r0,c0,r1,c1){
  let dr=Math.abs(r1-r0),dc=Math.abs(c1-c0);
  let sr=r0<r1?1:-1,sc=c0<c1?1:-1,err=dr-dc;
  let r=r0,c=c0;
  for(let i=0;i<100;i++){
    if(r===r1&&c===c1) return true;
    if(!isPassable(r,c)) return false;
    const e2=2*err;
    if(e2>-dc){err-=dc;r+=sr;}
    if(e2<dr){err+=dr;c+=sc;}
  }
  return false;
}

// ─── SCRATCH MARKS ───────────────────────────────────────────────────────────
const MAX_SCRATCHES=80;
function mkScratch(x,y,angle){ return {x,y,angle,life:480,maxLife:480}; }

// ─── PALLET TYPES ────────────────────────────────────────────────────────────
const PALLET_TYPES={};
// GOD
[[14,1],[14,43]].forEach(([r,c])=>PALLET_TYPES[r*COLS+c]='god');
// SAFE
[[12,20],[12,23],[7,20],[7,23],[17,11]].forEach(([r,c])=>PALLET_TYPES[r*COLS+c]='safe');
// UNSAFE (rest)

// ─── ROOM ────────────────────────────────────────────────────────────────────
class Room {
  constructor(id){ this.id=id; this.tick=0; this.killer=null; this.realSurvivors=[]; this.botSurvivors=[]; this.gensRepaired=0; this.phase='playing'; this.interval=null; this.scratches=[]; this.palletMap=new Uint8Array(COLS*ROWS); this.pallets=[]; this.gens=[]; this.hooks=[]; this.exits=[]; this.init(); }

  init(){
    // Gens
    this.gens=[];
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) if(MAP[r*COLS+c]===T.GEN) this.gens.push({r,c,prog:0,done:false,repairing:false});
    // Hooks
    this.hooks=[];
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) if(MAP[r*COLS+c]===T.HOOK) this.hooks.push({r,c,occ:null});
    // Exits
    this.exits=[];
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) if(MAP[r*COLS+c]===T.EXIT) this.exits.push({r,c,prog:0,done:false});
    // Pallets
    this.pallets=[];
    this.palletMap.fill(0);
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) if(MAP[r*COLS+c]===T.PALLET){
      const idx=r*COLS+c;
      const type=PALLET_TYPES[idx]||'unsafe';
      this.pallets.push({r,c,standing:true,type});
      this.palletMap[idx]=1;
    }
    this.gensRepaired=0;
    this.phase='playing';
    this.scratches=[];
  }

  get allSurvivors(){ return [...this.realSurvivors,...this.botSurvivors]; }

  addKiller(socketId,name){
    this.killer={id:socketId,name,x:COLS*TILE/2,y:ROWS*TILE/2,inp:{u:0,d:0,l:0,r:0,hit:0,pickup:0,hook:0,vault:0},hitCD:0,vaultCD:0,stunned:0,stunType:'',carrying:null,carryTimer:0};
  }

  addRealSurvivor(socketId,name,idx){
    const spawnPoints=[[3*TILE,3*TILE],[3*TILE,(COLS-4)*TILE],[(ROWS-4)*TILE,3*TILE],[(ROWS-4)*TILE,(COLS-4)*TILE]];
    const sp=spawnPoints[idx%spawnPoints.length];
    this.realSurvivors.push({id:socketId,name,isBot:false,botIdx:-1,x:sp[1],y:sp[0],inp:{u:0,d:0,l:0,r:0,vault:0,pallet:0,action:0,unhook:0,wiggle:0,heal:0},hp:2,state:'alive',hookTimer:0,hookCount:0,hookStage:0,vaultCD:0,actCD:0,wiggle:0,wigglePrev:false,boostTimer:0,endurance:false,healCD:0,healProgress:0,healTarget:null,reviveProgress:0,reviveTarget:null});
  }

  addBots(count){
    const botSpawns=[[6*TILE,6*TILE],[6*TILE,(COLS-7)*TILE],[(ROWS-7)*TILE,6*TILE]];
    for(let i=0;i<count;i++){
      const sp=botSpawns[i%botSpawns.length];
      this.botSurvivors.push({id:'bot_'+i,name:'Bot '+(i+1),isBot:true,botIdx:i,x:sp[1],y:sp[0],inp:{},hp:2,state:'alive',hookTimer:0,hookCount:0,hookStage:0,vaultCD:0,actCD:0,wiggle:0,wigglePrev:false,boostTimer:0,endurance:false,healCD:0,
        // Bot AI state
        aiMode:'gen',aiTarget:null,aiPath:[],aiPathTick:0,aiStuckTick:0,aiLastPos:{x:0,y:0},aiLoopPallet:null,aiLoopSide:0,aiRescueCooldown:0,aiHealTarget:null,aiHealCooldown:0,
      });
    }
  }

  start(){
    this.interval=setInterval(()=>this.update(),TICK_MS);
  }

  stop(){
    if(this.interval){ clearInterval(this.interval); this.interval=null; }
  }

  // ── BOT AI ──────────────────────────────────────────────────────────────────
  // Assign bots to different gens so they don't all crowd the same one
  assignGenTargets(){
    const incomplete=this.gens.filter(g=>!g.done);
    if(!incomplete.length) return;
    const bots=this.botSurvivors.filter(b=>!['dead','escaped','hooked','carried','downed'].includes(b.state));
    // Spread bots across gens: sort gens by how many bots are already assigned
    const assigned=new Map(); // genIdx -> count
    for(const b of bots){
      if(b._assignedGen){
        const idx=incomplete.indexOf(b._assignedGen);
        if(idx>=0) assigned.set(idx,(assigned.get(idx)||0)+1);
      }
    }
    for(const b of bots){
      if(b._assignedGen&&!b._assignedGen.done) continue; // keep current assignment
      // Pick the gen with fewest bots assigned, closest to this bot
      let best=null,bestScore=Infinity;
      for(let i=0;i<incomplete.length;i++){
        const g=incomplete[i];
        const gx=g.c*TILE+TILE/2,gy=g.r*TILE+TILE/2;
        const dist=Math.hypot(b.x-gx,b.y-gy);
        const crowding=(assigned.get(i)||0)*800; // penalty per extra bot on same gen
        const score=dist+crowding;
        if(score<bestScore){bestScore=score;best=g;}
      }
      b._assignedGen=best;
      const idx=incomplete.indexOf(best);
      if(idx>=0) assigned.set(idx,(assigned.get(idx)||0)+1);
    }
  }

  tickBot(bot){
    if(['hooked','dead','escaped','carried'].includes(bot.state)) return;
    if(bot.state==='downed'){ bot.aiMode='downed'; return; }

    const k=this.killer;
    const killerDist=k?Math.hypot(k.x-bot.x,k.y-bot.y):Infinity;

    // Cooldowns
    if(bot.actCD>0) bot.actCD--;
    if(bot.aiRescueCooldown>0) bot.aiRescueCooldown--;
    if(bot.aiHealCooldown>0) bot.aiHealCooldown--;
    if(bot.boostTimer>0) bot.boostTimer--;
    if(bot.vaultCD>0) bot.vaultCD--;

    // ── Stuck detection ──
    const moved=Math.hypot(bot.x-bot.aiLastPos.x,bot.y-bot.aiLastPos.y);
    if(moved<0.5) bot.aiStuckTick++;
    else{ bot.aiStuckTick=0; bot.aiLastPos={x:bot.x,y:bot.y}; }
    if(bot.aiStuckTick>30){
      // Force unstuck: clear path, pick random walkable direction
      bot.aiPath=[];bot.aiTarget=null;bot.aiStuckTick=0;
      const dirs=[[0,-TILE],[0,TILE],[-TILE,0],[TILE,0]];
      for(const [dy,dx] of dirs){
        const nr=Math.floor((bot.y+dy)/TILE),nc=Math.floor((bot.x+dx)/TILE);
        if(isPassable(nr,nc)){bot.x+=dx*.5;bot.y+=dy*.5;break;}
      }
    }

    // ── Mode selection (priority order) ──
    const safe=killerDist>FLEE_RANGE*0.85;
    const verySafe=killerDist>FLEE_RANGE*1.3;

    // Priority 1: flee if killer is close
    if(killerDist<FLEE_RANGE&&bot.state!=='downed'){
      if(bot.aiMode!=='flee') bot._fleeLoopPallet=null; // reset loop state on new flee
      bot.aiMode='flee';
    }
    // Priority 2: rescue a hooked survivor (only if safe and not already rescuing)
    else if(safe&&bot.aiRescueCooldown===0&&bot.aiMode!=='rescue'){
      // Find the most urgent hooked survivor (highest hook stage first)
      const hooked=this.allSurvivors
        .filter(s=>s.state==='hooked'&&s!==bot)
        .sort((a,b)=>b.hookStage-a.hookStage);
      // Only rescue if no other bot is already heading to same hook
      const alreadyRescuing=this.botSurvivors.some(b=>b!==bot&&b.aiMode==='rescue'&&b.aiTarget?.surv===hooked[0]);
      if(hooked.length&&!alreadyRescuing){
        bot.aiMode='rescue';
        bot.aiTarget={x:hooked[0].x,y:hooked[0].y,surv:hooked[0]};
      }
    }
    // Priority 3: revive a downed survivor (safe, no one else reviving, any distance)
    else if(safe&&bot.state==='alive'&&bot.aiHealCooldown===0&&bot.aiMode!=='revive'){
      const downed=this.allSurvivors.find(s=>s!==bot&&s.state==='downed'&&
        !this.botSurvivors.some(b=>b!==bot&&(b.aiMode==='revive')&&b.aiHealTarget===s));
      if(downed){ bot.aiMode='revive'; bot.aiHealTarget=downed; }
    }
    // Priority 4: heal an injured survivor (safe, any distance up to 10 tiles)
    else if(safe&&bot.state==='alive'&&bot.aiHealCooldown===0&&bot.aiMode!=='heal'){
      const injured=this.allSurvivors.find(s=>s!==bot&&
        (s.state==='injured'||(s.state==='alive'&&s.hp===1))&&s.hp<2&&
        Math.hypot(bot.x-s.x,bot.y-s.y)<TILE*10&&
        !this.botSurvivors.some(b=>b!==bot&&b.aiMode==='heal'&&b.aiHealTarget===s));
      if(injured){ bot.aiMode='heal'; bot.aiHealTarget=injured; }
    }
    // Priority 5: do gens or open exit
    else if(!['flee','rescue','revive','heal'].includes(bot.aiMode)){
      if(this.gensRepaired>=5) bot.aiMode='exit';
      else{ bot.aiMode='gen'; this.assignGenTargets(); }
    }

    // ── Execute mode ──
    let dx=0,dy=0;

    if(bot.aiMode==='flee'){
      if(!k){ bot.aiMode='gen'; return; }

      // Simple flee: run directly away from killer using A* to safest tile
      if(!bot._fleeTarget||!bot._fleeTick||bot._fleeTick<=0){
        let bestTile=null, bestDist=0;
        const searchR=8;
        const br=Math.floor(bot.y/TILE), bc=Math.floor(bot.x/TILE);
        for(let dr=-searchR;dr<=searchR;dr++) for(let dc=-searchR;dc<=searchR;dc++){
          const nr=br+dr, nc=bc+dc;
          if(!isPassable(nr,nc)) continue;
          const tx=nc*TILE+TILE/2, ty=nr*TILE+TILE/2;
          const dFromKiller=Math.hypot(k.x-tx,k.y-ty);
          if(dFromKiller>bestDist){ bestDist=dFromKiller; bestTile={x:tx,y:ty}; }
        }
        bot._fleeTarget=bestTile;
        bot._fleeTick=20;
      }
      bot._fleeTick--;

      if(bot._fleeTarget){
        const path=this.getBotPath(bot,bot._fleeTarget.x,bot._fleeTarget.y);
        if(path&&path.length>0){
          const next=path[0]; dx=next.x-bot.x; dy=next.y-bot.y;
          const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl;
        } else {
          dx=bot.x-k.x; dy=bot.y-k.y;
          const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl;
        }
      }

      // Drop pallet if killer is very close and there's one nearby
      if(bot.actCD===0&&killerDist<TILE*2.5){
        const dropped=this.tryDropPallet(bot.x,bot.y);
        if(dropped){ bot.actCD=30; io.to(this.id).emit('sfx',{n:'palletStun',x:bot.x,y:bot.y}); }
      }
      // Vault window if killer is right behind
      if(bot.vaultCD===0&&killerDist<TILE*2){
        const v=nearestVaultable(bot.x,bot.y,VAULT_RANGE,this.palletMap);
        if(v&&doVault(bot,v)){ bot.vaultCD=VAULT_CD_SURV; io.to(this.id).emit('sfx',{n:'vault',x:bot.x,y:bot.y}); }
      }

      // Reset to gen mode when safe
      if(killerDist>FLEE_RANGE*1.5){ bot.aiMode='gen'; bot._fleeTarget=null; bot._fleeTick=0; }
    }

    else if(bot.aiMode==='rescue'){
      const target=bot.aiTarget?.surv;
      // Abort if target no longer hooked or killer is too close
      if(!target||target.state!=='hooked'||killerDist<FLEE_RANGE*0.6){ bot.aiMode='gen'; bot.aiTarget=null; return; }
      const tx=target.x,ty=target.y;
      const dist=Math.hypot(bot.x-tx,bot.y-ty);
      if(dist<INTERACT_R){
        const h=this.hooks.find(h=>h.occ===target);
        if(h&&bot.actCD===0){
          this.doUnhook(h,bot);
          bot.actCD=60; bot.aiRescueCooldown=240; bot.aiMode='gen'; bot.aiTarget=null;
        }
      } else {
        const path=this.getBotPath(bot,tx,ty);
        if(path&&path.length>0){ const next=path[0]; dx=next.x-bot.x; dy=next.y-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
        else{ dx=tx-bot.x; dy=ty-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
      }
    }

    else if(bot.aiMode==='revive'){
      const target=bot.aiHealTarget;
      if(!target||target.state!=='downed'||killerDist<FLEE_RANGE*0.7){ bot.aiMode='gen'; bot.aiHealTarget=null; return; }
      const dist=Math.hypot(bot.x-target.x,bot.y-target.y);
      if(dist<HEAL_RANGE){
        if(bot.actCD===0){
          target.reviveProgress=(target.reviveProgress||0)+1;
          if(target.reviveProgress>=REVIVE_TICKS){
            target.state='injured'; target.hp=1; target.reviveProgress=0;
            target.boostTimer=SURV_BOOST_DUR; target.endurance=true;
            bot.aiHealCooldown=180; bot.aiMode='gen'; bot.aiHealTarget=null;
            io.to(this.id).emit('sfx',{n:'revive',x:target.x,y:target.y});
          }
        }
      } else {
        const path=this.getBotPath(bot,target.x,target.y);
        if(path&&path.length>0){ const next=path[0]; dx=next.x-bot.x; dy=next.y-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
        else{ dx=target.x-bot.x; dy=target.y-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
      }
    }

    else if(bot.aiMode==='heal'){
      const target=bot.aiHealTarget;
      // Abort if target is no longer injured, or killer is too close
      const targetNeedsHeal=target&&(target.state==='injured'||(target.state==='alive'&&target.hp<2))&&target.hp<2;
      if(!targetNeedsHeal||killerDist<FLEE_RANGE*0.7){ bot.aiMode='gen'; bot.aiHealTarget=null; return; }
      const dist=Math.hypot(bot.x-target.x,bot.y-target.y);
      if(dist<HEAL_RANGE){
        // Bot heals every tick (no actCD check — actCD is for actions, not healing)
        target.healProgress=(target.healProgress||0)+1;
        if(target.healProgress>=HEAL_TICKS){
          target.hp=2; target.state='alive'; target.healProgress=0;
          bot.aiHealCooldown=300; bot.aiMode='gen'; bot.aiHealTarget=null;
          io.to(this.id).emit('sfx',{n:'heal',x:target.x,y:target.y});
        }
      } else {
        const path=this.getBotPath(bot,target.x,target.y);
        if(path&&path.length>0){ const next=path[0]; dx=next.x-bot.x; dy=next.y-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
        else{ dx=target.x-bot.x; dy=target.y-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
      }
    }

    else if(bot.aiMode==='gen'){
      // Use assigned gen (coordinated via assignGenTargets)
      if(!bot._assignedGen||bot._assignedGen.done){
        this.assignGenTargets();
      }
      const bestGen=bot._assignedGen;
      if(!bestGen||bestGen.done){ bot.aiMode='exit'; return; }
      const tx=bestGen.c*TILE+TILE/2,ty=bestGen.r*TILE+TILE/2;
      const dist=Math.hypot(bot.x-tx,bot.y-ty);
      if(dist<INTERACT_R){
        if(bot.actCD===0){
          bestGen.prog++;bestGen.repairing=true;
          if(bestGen.prog>=GEN_TICKS){
            bestGen.done=true;bestGen.repairing=false;this.gensRepaired++;
            bot._assignedGen=null;
            io.to(this.id).emit('sfx',{n:'genDone',x:tx,y:ty});
          } else if(bestGen.prog%90===0) io.to(this.id).emit('sfx',{n:'genSpark'});
        }
        dx=0;dy=0;
      } else {
        const path=this.getBotPath(bot,tx,ty);
        if(path&&path.length>0){ const next=path[0]; dx=next.x-bot.x; dy=next.y-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
        else{ dx=tx-bot.x; dy=ty-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
      }
    }

    else if(bot.aiMode==='exit'){
      const ex=this.exits[0];
      if(!ex) return;
      const tx=ex.c*TILE+TILE/2,ty=ex.r*TILE+TILE/2;
      const dist=Math.hypot(bot.x-tx,bot.y-ty);
      if(dist<INTERACT_R+20){
        if(this.gensRepaired>=5){ ex.prog++;if(ex.prog>=EXIT_TICKS){ex.done=true;bot.state='escaped';} }
      } else {
        const path=this.getBotPath(bot,tx,ty);
        if(path&&path.length>0){ const next=path[0]; dx=next.x-bot.x; dy=next.y-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
        else{ dx=tx-bot.x; dy=ty-bot.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl; }
      }
    }

    // Move bot
    const spd=bot.boostTimer>0?SURV_BOOST_SPD:bot.state==='injured'?SURV_INJ_SPD:SURV_SPEED;
    if(dx!==0||dy!==0) moveEntity(bot,dx*spd,dy*spd,SURV_R,this.palletMap);
  }

  // Get or compute A* path for bot, cached and refreshed smartly
  getBotPath(bot,tx,ty){
    const tr=Math.floor(ty/TILE),tc=Math.floor(tx/TILE);
    const br=Math.floor(bot.y/TILE),bc=Math.floor(bot.x/TILE);
    const targetChanged=bot._pathTarget?.r!==tr||bot._pathTarget?.c!==tc;
    const pathEmpty=!bot.aiPath||bot.aiPath.length===0;
    const stale=bot.aiPathTick<=0;
    if(pathEmpty||stale||targetChanged){
      const raw=aStar(br,bc,tr,tc,600); // allow more steps for complex paths
      if(raw&&raw.length>0){
        // Smooth path: skip intermediate nodes that are in line-of-sight
        const smoothed=[raw[raw.length-1]];
        let i=0;
        while(i<raw.length-1){
          let j=raw.length-1;
          while(j>i+1){
            if(hasLOS(raw[i].r,raw[i].c,raw[j].r,raw[j].c)){break;}
            j--;
          }
          smoothed.unshift(raw[j]);
          i=j;
        }
        bot.aiPath=smoothed.map(p=>({x:p.c*TILE+TILE/2,y:p.r*TILE+TILE/2}));
      } else {
        bot.aiPath=[];
      }
      bot.aiPathTick=targetChanged?20:35; // recompute faster when target moved
      bot._pathTarget={r:tr,c:tc};
    }
    bot.aiPathTick--;
    // Advance path when close enough to next waypoint
    while(bot.aiPath.length>0&&Math.hypot(bot.x-bot.aiPath[0].x,bot.y-bot.aiPath[0].y)<TILE*0.65){
      bot.aiPath.shift();
    }
    return bot.aiPath;
  }

  // ── KILLER TICK ─────────────────────────────────────────────────────────────
  tickKiller(){
    const k=this.killer; if(!k) return;
    if(k.hitCD>0) k.hitCD--;
    if(k.vaultCD>0) k.vaultCD--;
    if(k.stunned>0){ k.stunned--; return; }
    const i=k.inp;
    let dx=0,dy=0;
    if(i.u)dy=-1; if(i.d)dy=1; if(i.l)dx=-1; if(i.r)dx=1;
    if(dx&&dy){dx*=.7071;dy*=.7071;}
    const spd=k.carrying?KILL_CARRY:KILL_SPEED;
    moveEntity(k,dx*spd,dy*spd,KILL_R,this.palletMap);
    if(k.carrying){
      const s=k.carrying; s.x=k.x; s.y=k.y-22; k.carryTimer++;
      const wn=s.inp&&s.inp.wiggle;
      if(wn&&!s.wigglePrev) s.wiggle++;
      s.wigglePrev=wn;
      if(s.wiggle>=WIGGLE_THRESH||k.carryTimer>=CARRY_WIGGLE){
        s.state='injured'; s.hp=1; s.wiggle=0; s.wigglePrev=false;
        s.x=k.x+32; s.y=k.y; s.boostTimer=SURV_BOOST_DUR;
        k.carrying=null; k.carryTimer=0;
      }
    }
    if(i.hit&&k.hitCD===0&&!k.carrying){
      k.hitCD=HIT_CD;
      for(const s of this.allSurvivors){
        if(['downed','hooked','dead','escaped','carried'].includes(s.state)) continue;
        if(Math.hypot(k.x-s.x,k.y-s.y)<HIT_RANGE) this.hitSurv(s);
      }
    }
    if(i.pickup&&!k.carrying){
      for(const s of this.allSurvivors){
        if(s.state!=='downed') continue;
        if(Math.hypot(k.x-s.x,k.y-s.y)<HIT_RANGE+14){
          k.carrying=s; k.carryTimer=0; s.state='carried'; s.wiggle=0; break;
        }
      }
    }
    if(i.hook&&k.carrying){
      for(const h of this.hooks){
        if(h.occ) continue;
        const hx=h.c*TILE+TILE/2,hy=h.r*TILE+TILE/2;
        if(Math.hypot(k.x-hx,k.y-hy)<INTERACT_R){
          const s=k.carrying; k.carrying=null; k.carryTimer=0;
          s.hookCount++; s.hookStage++;
          s.state='hooked'; s.hookTimer=HOOK_STAGE_TICKS;
          h.occ=s; s.x=hx; s.y=hy;
          io.to(this.id).emit('sfx',{n:'hook',x:hx,y:hy});
          break;
        }
      }
    }
    if(i.vault&&k.vaultCD===0){
      const v=nearestVaultable(k.x,k.y,VAULT_RANGE,this.palletMap);
      if(v){if(doVault(k,v)){k.vaultCD=VAULT_CD_KILL;io.to(this.id).emit('sfx',{n:'vault'});}}
    }
  }

  hitSurv(s){
    // Guard: never hit someone who is already downed/hooked/dead/escaped/carried
    if(['downed','hooked','dead','escaped','carried'].includes(s.state)) return;
    if(s.endurance){ s.endurance=false; s.boostTimer=SURV_BOOST_DUR; io.to(this.id).emit('sfx',{n:'hit',x:s.x,y:s.y}); return; }
    if(s.hp>=2){ s.hp=1; s.state='injured'; s.boostTimer=SURV_BOOST_DUR; io.to(this.id).emit('sfx',{n:'hit',x:s.x,y:s.y}); }
    else { s.hp=0; s.state='downed'; io.to(this.id).emit('sfx',{n:'down',x:s.x,y:s.y}); }
  }

  // ── SURVIVOR TICK ──────────────────────────────────────────────────────────
  tickSurvivor(s){
    if(['dead','escaped'].includes(s.state)) return;
    if(s.actCD>0) s.actCD--;
    if(s.vaultCD>0) s.vaultCD--;
    if(s.boostTimer>0) s.boostTimer--;

    // ── PASSIVE EXIT ESCAPE: if survivor walks into an open exit gate, they escape ──
    if(!['hooked','carried','downed'].includes(s.state)&&this.gensRepaired>=5){
      for(const eg of this.exits){
        if(!eg.done) continue;
        const ex=eg.c*TILE+TILE/2, ey=eg.r*TILE+TILE/2;
        // Exit tiles are on row 0 or row 29 — survivor escapes when close enough
        if(Math.hypot(s.x-ex,s.y-ey)<TILE*1.5){
          s.state='escaped';
          io.to(this.id).emit('sfx',{n:'escaped',x:s.x,y:s.y});
          return;
        }
      }
    }
    // Hook timer
    if(s.state==='hooked'){
      s.hookTimer--;
      if(s.hookTimer<=0){
        if(s.hookStage>=3){ s.state='dead'; const h=this.hooks.find(h=>h.occ===s); if(h) h.occ=null; }
        else { s.hookStage++; s.hookTimer=HOOK_STAGE_TICKS; }
      }

      // ── ANTI-CAMP SYSTEM ──
      const k=this.killer;
      if(k&&!k.carrying){
        const killerNearHook=Math.hypot(k.x-s.x,k.y-s.y)<ANTI_CAMP_RANGE;
        if(killerNearHook){
          s.antiCampTicks=(s.antiCampTicks||0)+1;
        } else {
          // Killer moved away — drain the counter slowly (not instantly)
          if(s.antiCampTicks>0) s.antiCampTicks=Math.max(0,s.antiCampTicks-2);
        }
        // Once threshold reached, survivor can self-unhook
        if(s.antiCampTicks>=ANTI_CAMP_TICKS){
          s.selfUnhookUnlocked=true;
        }
      }

      // Self-unhook: survivor holds action key while selfUnhookUnlocked
      if(s.selfUnhookUnlocked&&!s.isBot){
        const i=s.inp;
        if(i.action||i.unhook){
          s.selfUnhookProgress=(s.selfUnhookProgress||0)+1;
          if(s.selfUnhookProgress>=SELF_UNHOOK_TICKS){
            // Self-unhook!
            const h=this.hooks.find(h=>h.occ===s);
            if(h){
              h.occ=null;
              s.state='injured'; s.hp=1;
              s.hookTimer=0; s.selfUnhookUnlocked=false;
              s.selfUnhookProgress=0; s.antiCampTicks=0;
              s.endurance=true; s.boostTimer=SURV_BOOST_DUR;
              s.x+=40; // step away from hook
              io.to(this.id).emit('sfx',{n:'unhook',x:s.x,y:s.y});
              io.to(this.id).emit('anticamp',{survivorId:s.id});
            }
          }
        } else {
          // Drain progress if not holding
          if(s.selfUnhookProgress>0) s.selfUnhookProgress=Math.max(0,s.selfUnhookProgress-2);
        }
      }

      return;
    }
    if(s.state==='carried') return;
    if(s.isBot){ this.tickBot(s); return; }

    const i=s.inp;
    let dx=0,dy=0;
    if(i.u)dy=-1; if(i.d)dy=1; if(i.l)dx=-1; if(i.r)dx=1;
    if(dx&&dy){dx*=.7071;dy*=.7071;}
    if(s.state==='downed'){ moveEntity(s,dx*.85,dy*.85,SURV_R,this.palletMap); return; }
    const spd=s.boostTimer>0?SURV_BOOST_SPD:s.state==='injured'?SURV_INJ_SPD:SURV_SPEED;
    moveEntity(s,dx*spd,dy*spd,SURV_R,this.palletMap);
    if(dx!==0||dy!==0) this.tryLeaveScratches(s,dx,dy);

    // Vault
    if(i.vault&&s.vaultCD===0){
      const v=nearestVaultable(s.x,s.y,VAULT_RANGE,this.palletMap);
      if(v){if(doVault(s,v)){s.vaultCD=VAULT_CD_SURV;io.to(this.id).emit('sfx',{n:'vault'});const k=this.killer;if(k&&Math.hypot(k.x-v.wx,k.y-v.wy)<80){k.stunned=STUN_VAULT;k.stunType='vault';io.to(this.id).emit('sfx',{n:'stun',x:k.x,y:k.y});}}}
    }
    // Pallet drop
    if(i.pallet&&s.actCD===0){
      const dropped=this.tryDropPallet(s.x,s.y);
      if(dropped){ s.actCD=18; io.to(this.id).emit('sfx',{n:'palletDrop'}); }
    }
    // Heal (hold heal/click near injured/downed survivor)
    // Each survivor tracks their OWN healProgress/reviveProgress — no global reset bug
    if(i.heal){
      let healed=false;
      for(const t of this.allSurvivors){
        if(t===s) continue;
        const dist=Math.hypot(s.x-t.x,s.y-t.y);
        if(dist>HEAL_RANGE) continue;
        if(t.state==='downed'){
          // Revive downed survivor
          t.reviveProgress=(t.reviveProgress||0)+1;
          if(t.reviveProgress>=REVIVE_TICKS){
            t.state='injured'; t.hp=1; t.reviveProgress=0;
            t.boostTimer=SURV_BOOST_DUR; t.endurance=true;
            io.to(this.id).emit('sfx',{n:'revive',x:t.x,y:t.y});
          }
          healed=true; break;
        }
        // Heal injured survivor (state is 'injured' OR state is 'alive' with hp===1)
        if((t.state==='injured'||(t.state==='alive'&&t.hp===1))&&t.hp<2){
          t.healProgress=(t.healProgress||0)+1;
          if(t.healProgress>=HEAL_TICKS){
            t.hp=2; t.state='alive'; t.healProgress=0;
            io.to(this.id).emit('sfx',{n:'heal',x:t.x,y:t.y});
          }
          healed=true; break;
        }
      }
      // Only reset progress for targets NOT being healed right now
      if(!healed){
        for(const t of this.allSurvivors) if(t!==s){
          if(Math.hypot(s.x-t.x,s.y-t.y)>HEAL_RANGE){
            t.healProgress=0; t.reviveProgress=0;
          }
        }
      }
    } else {
      // Not holding heal — reset progress for nearby targets only if no one else is healing them
      for(const t of this.allSurvivors) if(t!==s){
        const anyoneHealing=this.allSurvivors.some(h=>h!==t&&h!==s&&h.inp&&h.inp.heal&&Math.hypot(h.x-t.x,h.y-t.y)<HEAL_RANGE);
        if(!anyoneHealing){ t.healProgress=0; t.reviveProgress=0; }
      }
    }
    // Action (repair gen / open exit / unhook)
    if(i.action&&s.actCD===0){
      let acted=false;
      if(this.gensRepaired>=5){
        // Check if survivor walked INTO an already-open exit gate
        for(const eg of this.exits){
          const ex=eg.c*TILE+TILE/2,ey=eg.r*TILE+TILE/2;
          if(eg.done&&Math.hypot(s.x-ex,s.y-ey)<INTERACT_R+20){
            // Walk through open gate = instant escape
            s.state='escaped';
            io.to(this.id).emit('sfx',{n:'escaped',x:s.x,y:s.y});
            acted=true; break;
          }
          // Open the gate if not yet open
          if(!eg.done&&Math.hypot(s.x-ex,s.y-ey)<INTERACT_R+16){
            eg.prog++;acted=true;
            if(eg.prog===1) io.to(this.id).emit('sfx',{n:'exitOpen'});
            if(eg.prog>=EXIT_TICKS){ eg.done=true; io.to(this.id).emit('sfx',{n:'exitOpen'}); }
            break;
          }
        }
        // Also check: if survivor is AT map edge near an open exit, auto-escape
        if(!acted){
          for(const eg of this.exits){
            if(!eg.done) continue;
            const ex=eg.c*TILE+TILE/2,ey=eg.r*TILE+TILE/2;
            if(Math.hypot(s.x-ex,s.y-ey)<INTERACT_R+32){
              s.state='escaped';
              io.to(this.id).emit('sfx',{n:'escaped',x:s.x,y:s.y});
              acted=true; break;
            }
          }
        }
      } else {
        for(const g of this.gens){
          if(g.done) continue;
          if(Math.hypot(s.x-(g.c*TILE+TILE/2),s.y-(g.r*TILE+TILE/2))<INTERACT_R){
            g.prog++;g.repairing=true;acted=true;
            if(g.prog>=GEN_TICKS){g.done=true;g.repairing=false;this.gensRepaired++;io.to(this.id).emit('sfx',{n:'genDone',x:g.c*TILE+TILE/2,y:g.r*TILE+TILE/2});}
            else if(g.prog%90===0) io.to(this.id).emit('sfx',{n:'genSpark'});
            break;
          }
        }
      }
      if(!acted) for(const g of this.gens) g.repairing=false;
    } else {
      for(const g of this.gens) g.repairing=false;
    }
    // Unhook
    if(i.unhook&&s.actCD===0){
      for(const h of this.hooks){
        if(!h.occ||h.occ===s) continue;
        if(Math.hypot(s.x-(h.c*TILE+TILE/2),s.y-(h.r*TILE+TILE/2))<INTERACT_R){ this.doUnhook(h,s); s.actCD=50; break; }
      }
    }
  }

  tryDropPallet(x,y){
    for(const p of this.pallets){
      if(!p.standing) continue;
      const px=p.c*TILE+TILE/2,py=p.r*TILE+TILE/2;
      if(Math.hypot(x-px,y-py)<INTERACT_R){
        p.standing=false;
        this.palletMap[p.r*COLS+p.c]=0;
        const k=this.killer;
        if(k&&Math.hypot(k.x-px,k.y-py)<TILE*2){ k.stunned=STUN_PALLET; k.stunType='pallet'; io.to(this.id).emit('sfx',{n:'palletStun',x:px,y:py}); }
        return true;
      }
    }
    return false;
  }

  doUnhook(h,rescuer){
    const s=h.occ; if(!s) return;
    h.occ=null;
    s.state='alive'; s.hp=1; s.hookTimer=0;
    s.endurance=true; s.boostTimer=SURV_BOOST_DUR;
    // Move away from hook
    s.x=rescuer.x+20; s.y=rescuer.y;
    io.to(this.id).emit('sfx',{n:'unhook',x:s.x,y:s.y});
  }

  tryLeaveScratches(s,dx,dy){
    if(this.tick%8!==0) return;
    if(this.scratches.length>=MAX_SCRATCHES) this.scratches.shift();
    this.scratches.push(mkScratch(s.x,s.y,Math.atan2(dy,dx)));
  }

  checkWin(){
    if(this.phase!=='playing') return;
    const all=this.allSurvivors;

    // Notify each real survivor individually when they escape or die
    for(const s of this.realSurvivors){
      if(s.state==='escaped'&&!s._notifiedEscape){
        s._notifiedEscape=true;
        io.to(s.id).emit('playerEnd',{result:'escaped'});
      }
      if(s.state==='dead'&&!s._notifiedDead){
        s._notifiedDead=true;
        io.to(s.id).emit('playerEnd',{result:'dead'});
      }
    }

    // Check if ALL survivors (real + bots) are done (dead or escaped)
    const allDone=all.every(s=>['dead','escaped'].includes(s.state));
    const allRealDone=this.realSurvivors.every(s=>['dead','escaped'].includes(s.state));

    if(allDone){
      // Entire match over
      const anyEscaped=all.some(s=>s.state==='escaped');
      this.phase=anyEscaped?'survivorWin':'killerWin';
      io.to(this.id).emit('end',{winner:anyEscaped?'survivors':'killer'});
      this.stop();
    } else if(allRealDone&&this.realSurvivors.length>0){
      // All real players are done but bots still alive — killer keeps playing
      // Notify killer that real survivors are all gone (but game continues)
      if(!this._realSurvsDoneNotified){
        this._realSurvsDoneNotified=true;
        // No interruption — killer just keeps playing vs bots
      }
    }
  }

  update(){
    this.tick++;
    // Tick scratches
    for(let i=this.scratches.length-1;i>=0;i--){ this.scratches[i].life--; if(this.scratches[i].life<=0) this.scratches.splice(i,1); }
    this.tickKiller();
    for(const s of this.allSurvivors) this.tickSurvivor(s);
    this.checkWin();
    io.to(this.id).emit('S',this.getState());
  }

  getState(){
    const k=this.killer;
    return {
      t:  this.tick,
      gr: this.gensRepaired,
      k:  k?{x:k.x,y:k.y,hcd:k.hitCD,st:k.stunned,stype:k.stunType,vcd:k.vaultCD,car:k.carrying?.id||null,ct:k.carryTimer}:null,
      s:  this.allSurvivors.map(s=>({
            id:s.id,bot:s.isBot,bi:s.botIdx,x:s.x,y:s.y,hp:s.hp,
            st:s.state,ht:s.hookTimer,hc:s.hookCount,hs:s.hookStage,
            wg:s.wiggle,wgmax:WIGGLE_THRESH,boost:s.boostTimer>0,end:s.endurance,
            hp2:s.healProgress||0,rp:s.reviveProgress||0,
            ac:s.antiCampTicks||0,acMax:ANTI_CAMP_TICKS,acUnlocked:s.selfUnhookUnlocked||false,
            sup:s.selfUnhookProgress||0,supMax:SELF_UNHOOK_TICKS,
          })),
      g:  this.gens.map(g=>({r:g.r,c:g.c,p:g.prog,d:g.done,rep:g.repairing})),
      h:  this.hooks.map(h=>({r:h.r,c:h.c,occ:!!h.occ})),
      e:  this.exits.map(e=>({r:e.r,c:e.c,p:e.prog,d:e.done})),
      p:  this.pallets.map(p=>({r:p.r,c:p.c,st:p.standing,type:p.type})),
      sc: this.scratches.map(s=>({x:s.x,y:s.y,a:s.angle,l:s.life,m:s.maxLife})),
    };
  }
}

// ─── MATCHMAKER ──────────────────────────────────────────────────────────────
class MM {
  constructor(onMatch){ this.q=[]; this.timer=null; this.cd=0; this.onMatch=onMatch; }
  join(id,name){
    if(this.q.find(p=>p.id===id)) return;
    this.q.push({id,name}); this.broadcast();
    if(this.q.length>=5) this.go();
    else if(this.q.length>=2&&!this.timer) this.startCD();
  }
  leave(id){
    this.q=this.q.filter(p=>p.id!==id);
    if(this.q.length<2&&this.timer){clearInterval(this.timer);this.timer=null;this.cd=0;}
    this.broadcast();
  }
  startCD(){
    this.cd=10;
    this.timer=setInterval(()=>{
      this.cd--;
      this.broadcast();
      if(this.cd<=0||this.q.length>=5){ clearInterval(this.timer);this.timer=null; this.go(); }
    },1000);
  }
  go(){
    if(this.timer){clearInterval(this.timer);this.timer=null;}
    const players=[...this.q]; this.q=[];
    // Fisher-Yates shuffle for true random roles
    for(let i=players.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1));[players[i],players[j]]=[players[j],players[i]]; }
    const killer=players[0];
    const survivorIds=players.slice(1).map(p=>p.id);
    this.onMatch(killer.id,survivorIds,players);
    this.broadcast();
  }
  broadcast(){ for(const p of this.q) io.to(p.id).emit('queue',{count:this.q.length,cd:this.cd}); }
}

// ─── ROOMS ───────────────────────────────────────────────────────────────────
const rooms=new Map();
let roomCounter=0;

const mm=new MM((killerId,survivorIds,allPlayers)=>{
  const roomId='room_'+(++roomCounter);
  const room=new Room(roomId);
  // Add killer
  room.addKiller(killerId,allPlayers.find(p=>p.id===killerId)?.name||'Killer');
  // Add real survivors
  survivorIds.forEach((sid,idx)=>{
    room.addRealSurvivor(sid,allPlayers.find(p=>p.id===sid)?.name||'Survivor '+(idx+1),idx);
  });
  // Fill with bots (total 4 survivors)
  const botCount=Math.max(0,4-survivorIds.length);
  room.addBots(botCount);
  rooms.set(roomId,room);

  // Send roles
  io.to(killerId).emit('role',{role:'killer'});
  survivorIds.forEach(sid=>io.to(sid).emit('role',{role:'survivor'}));

  // Add all to socket room and send init
  const consts={TILE,COLS,ROWS,T,MAP:Array.from(MAP)};
  allPlayers.forEach(p=>{
    const sock=io.sockets.sockets.get(p.id);
    if(sock){ sock.join(roomId); sock.data.roomId=roomId; }
  });
  io.to(roomId).emit('init',{roomId,consts,killerName:allPlayers[0].name,survivorNames:survivorIds.map(sid=>allPlayers.find(p=>p.id===sid)?.name)});
  room.start();
});

// ─── SOCKET.IO ───────────────────────────────────────────────────────────────
io.on('connection',sock=>{
  sock.on('join',({name})=>mm.join(sock.id,name||'Player'));
  sock.on('inp',(data)=>{
    const room=rooms.get(sock.data?.roomId); if(!room) return;
    if(room.killer?.id===sock.id){ Object.assign(room.killer.inp,data); }
    else{ const s=room.realSurvivors.find(s=>s.id===sock.id); if(s) Object.assign(s.inp,data); }
  });
  sock.on('disconnect',()=>{
    mm.leave(sock.id);
    const room=rooms.get(sock.data?.roomId);
    if(room){
      // If killer disconnects, end the room
      if(room.killer&&room.killer.id===sock.id){
        io.to(room.id).emit('end',{winner:'survivors',reason:'killerLeft'});
        room.stop(); rooms.delete(sock.data.roomId);
      } else {
        // Survivor disconnected: mark as dead so game can continue
        const s=room.realSurvivors.find(s=>s.id===sock.id);
        if(s&&!['dead','escaped'].includes(s.state)) s.state='dead';
        // Remove from real survivors list so they don't block checkWin
        room.realSurvivors=room.realSurvivors.filter(s=>s.id!==sock.id);
        room.checkWin();
      }
    }
  });
});

app.get('/api/map',(_,res)=>res.json({TILE,COLS,ROWS,T,MAP:Array.from(MAP)}));

const PORT=process.env.PORT||3000;
srv.listen(PORT,()=>console.log(`DBD2D v7 on :${PORT}`));
