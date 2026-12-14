// 게임판(단계 E·F). 기준: tw-game docs/MOTIONPAD.md 5장(연동 규격 v1). 이 저장소의 docs/design/game-player-spec.md는 계획 기록.
// 게임판 = 이 앱을 html class 'gamePlayer'로 만든 별도 파일(tools/build.js가 game/motionpad-player.html로 만든다. 효과음은 game/sfx/*.wav).
// 편집 화면·장식 없이 플레이 화면만, 배경은 투명(단계 D). 장면(프로젝트 파일 형식 JSON)은 게임이 mp:loadScene으로 준다.
// 주소 쿼리: allowOrigin(쉼표로 여러 개, 'null'은 적었을 때만 허용 → 그때 응답 targetOrigin '*'), fit=contain|cover.
// 게임 → 플레이어 명령은 장면 mp:ready 전에는 mp:loadScene만 받는다(나머지는 버림). 부팅 직후 장면 없는 mp:ready를 한 번 보낸다.

// ── 실행 중 값(편집기에서는 쓰지 않음, 저장하지 않음) ──
let gameReady=false,gameInput=true,gameSfx=true,gameHaptics=true,gamePaused=false,gameSceneId=null,gameSfxBase='sfx/';
const gameZoneOff=new Set();
let gameIdle=null;// mp:idleFace {ref,amt}: 몸체 '평소 표정' 대신
let gameFaceTemp=null;// mp:face {ref,amt,until}
const gameFx=[{},{},{}];// mp:fx 외부 FX 채널(얼굴마다): blush 0~3, blushEar, sweat 0~3, tears, symbol
let ambientSpeed=1,ambientClock=0;
const gameQuery=new URLSearchParams(location.search);
const gameFit=gameQuery.get('fit')==='cover'?'cover':'contain';
const gameAllow=(gameQuery.get('allowOrigin')||'').split(',').map(s=>s.trim()).filter(Boolean);

// ── 주고받기 ──
function gameOriginOk(o){
 if(gameAllow.length)return gameAllow.includes(o);
 // allowOrigin을 안 주면 같은 사이트(같은 origin)에서 띄운 경우만
 return o===location.origin&&o!=='null';
}
function gameTarget(o){return o==='null'?'*':o}
function gameDefaultTarget(){const o=gameAllow[0]||location.origin;return gameTarget(o)}
function gamePost(msg,origin){
 if(!gamePlayer||window.parent===window)return;
 try{window.parent.postMessage({v:1,...msg},origin?gameTarget(origin):gameDefaultTarget())}catch(e){console.warn('mp 보내기',e)}
}
function gameError(code,message,seq,origin){gamePost({type:'mp:error',code,message:String(message||''),...(seq!=null?{seq}:{})},origin)}

// ── 장면 불러오기 ──
async function gameFetchBlob(url,base){
 if(typeof url!=='string')throw Error('그림 주소가 없습니다');
 if(url.startsWith('data:'))return fromDataURL(url);
 const r=await fetch(new URL(url,base));if(!r.ok)throw Error(`${url}: ${r.status}`);
 return r.blob();
}
// 장면에 담긴 효과음 파일: data:audio/ 또는 장면 기준 주소
async function gameFetchAudio(url,base){
 if(url.startsWith('data:')){const b=audioFromDataURL(url);if(!b)throw Error('효과음 파일이 올바르지 않습니다');return b}
 const r=await fetch(new URL(url,base));if(!r.ok)throw Error(`${url}: ${r.status}`);
 return r.blob();
}
async function gameLoadScene(m,origin){
 gameReady=false;
 let data=m.data,base=location.href;
 try{
  if(!data){
   if(typeof m.url!=='string')throw Error('url 또는 data가 필요합니다');
   base=new URL(m.url,location.href).href;
   const r=await fetch(base);if(!r.ok)throw Error(`장면 파일 ${r.status}`);
   data=await r.json();
  }
 }catch(e){gameError('load',e.message||e,m.seq,origin);return}
 try{
  if(data?.format!=='motionpad-project'||![1,2,3].includes(data.version)||!Array.isArray(data.zones))throw Error('MotionPad 장면(프로젝트 파일) 형식이 아닙니다');
  if(data.zones.length>LIMIT)throw Error(`영역은 최대 ${LIMIT}개입니다`);
  {const n=Array.isArray(data.extra?.layers)?data.extra.layers.length:0;if(n>LAYER_MAX)throw Error(`착장 레이어는 최대 ${LAYER_MAX}장인데 장면에 ${n}장이 있습니다`)}// 남는 레이어를 조용히 버리지 않는다(MOTIONPAD.md 2.4)
  let image,layers,sounds,sfx=null;
  try{
   image=await gameFetchBlob(data.image,base);
   if(typeof data.sfx==='string')sfx=await gameFetchAudio(data.sfx,base);
   layers=await Promise.all((data.extra?.layers||[]).map(async l=>({...l,blob:await gameFetchBlob(l.blob,base)})));
   sounds=await Promise.all((Array.isArray(data.extra?.sounds)?data.extra.sounds:[]).map(async s=>({...s,blob:typeof s?.blob==='string'?await gameFetchAudio(s.blob,base):null})));
  }catch(e){gameError('load',e.message||e,m.seq,origin);return}
  if(endLayerFade)endLayerFade();
  gameZoneOff.clear();gameIdle=null;gameFaceTemp=null;for(const f of gameFx)for(const k of Object.keys(f))delete f[k];
  hitSpots=[];hitCracks=[];
  const extra={...(data.extra||{}),sounds,layers:layers.map(l=>({...l,visible:l.initial!==false}))};// 게임 시작 상태 = 처음 표시
  await restoreProjectObject({image,zones:data.zones,audio:null,audioName:'',sfx,sfxName:sfx?String(data.sfxName||''):'',extra});
  if(!gl)throw Object.assign(Error('WebGL을 쓸 수 없습니다'),{code:'webgl'});
  gameSceneId=m.sceneId??data.sceneId??null;
  gameSfxBase=typeof data.sfxBase==='string'?data.sfxBase:'sfx/';
  if(audioCtx)decodeBuiltinSfx();
  if(!viewerOpen)await enterViewer();else fit();
  ambientClock=0;
  gameReady=true;
  gamePost({type:'mp:ready',...(gameSceneId!=null?{sceneId:String(gameSceneId)}:{}),zones:zones.map(z=>z.name),faces:faceOn?faces.length:0,layers:outfitLayers.map(l=>({id:l.id,initial:l.initial})),...(m.seq!=null?{seq:m.seq}:{})},origin);
 }catch(e){gameError(e.code||'scene',e.message||e,m.seq,origin)}
}

// ── 레이어: 16ms 안의 요청은 한 번의 전환으로, 전환 중 요청은 차례로. pause 중 fade·sparkle은 resume 뒤 시작, none은 바로. ──
let gameLayerBatch=null;
let gameResumeWait=null;// pause 중이면 resume 때 풀리는 약속
function gameWhenRunning(){return gamePaused?(gameResumeWait??=new Promise(ok=>{gameResumeOk=ok})):Promise.resolve()}
let gameResumeOk=null;
function gameLayer(m,origin){
 const l=outfitLayers.find(o=>o.id===m.id);
 if(!l){gameError('scene',`레이어 '${m.id}'가 없습니다`,m.seq,origin);return}
 const kind=['fade','sparkle','none'].includes(m.transition)?m.transition:'fade';
 const dur=Number.isFinite(m.duration)?clamp(m.duration*1000,0,10000):LAYER_FADE_MS;// duration은 초
 const item={id:l.id,visible:!!m.visible,seq:m.seq,origin};
 if(kind==='none'||dur===0){
  // 바로: 줄을 서지 않고 바로 바꾸고 바로 알린다(pause 중에도)
  l.visible=item.visible;composeLayersFast().then(()=>gameLayerDone([item]));return;
 }
 if(gameLayerBatch&&gameLayerBatch.kind===kind&&gameLayerBatch.dur===dur){gameLayerBatch.items.push(item);return}
 const batch=gameLayerBatch={kind,dur,items:[item]};
 setTimeout(()=>{
  if(gameLayerBatch===batch)gameLayerBatch=null;
  // 같은 레이어를 여러 번 바꿨으면 마지막 값만(알림은 명령마다)
  const last=new Map();for(const it of batch.items)last.set(it.id,it.visible);
  const changes=[...last].map(([id,visible])=>({id,visible}));
  layerFadeQueue=layerFadeQueue.then(()=>gameWhenRunning());
  transitionLayers(changes,kind,dur).then(()=>gameLayerDone(batch.items));
 },16);
}
function gameLayerDone(items){for(const it of items)gamePost({type:'mp:layerDone',id:it.id,visible:it.visible,...(it.seq!=null?{seq:it.seq}:{})},it.origin)}
function gameLayers(m){
 const want=new Set(Array.isArray(m.visible)?m.visible:[]);
 for(const l of outfitLayers)l.visible=want.has(l.id);
 composeLayersFast();
}

// ── 표정·FX ──
function gameFaceRef(face,expr){
 const k=clamp(Math.round(Number(face)||0),0,2);
 if(expr==='none'||!expr)return '';
 return EXPRS.some(([id])=>id===expr)&&faces[k]?`${k}:${expr}`:null;
}
const gameAmt=a=>Number.isFinite(a)?clamp(a>1?a/100:a,0,1):1;// 0~100(%) 또는 0~1
const GAME_BLUSH=[0,35,65,100];
function gameFxSet(m){
 const k=clamp(Math.round(Number(m.face)||0),0,2),f=gameFx[k],keys=['blush','blushEar','sweat','tears','symbol'].filter(key=>Object.hasOwn(m,key));
 const before={};for(const key of keys)before[key]=f[key];
 for(const key of keys){
  const v=m[key];
  f[key]=key==='blush'||key==='sweat'?clamp(Math.round(Number(v)||0),0,3):key==='symbol'?(v==='anger'||v==='heart'||v==='sparkle'?v:null):!!v;
  f['@'+key]=(f['@'+key]||0)+1;
 }
 if(Number.isFinite(m.duration)&&m.duration>0){
  const ver=Object.fromEntries(keys.map(key=>[key,f['@'+key]]));
  // 일시 효과: 시간이 지나면 보내기 전 값으로(그사이 같은 키로 새 명령이 왔으면 그대로)
  setTimeout(()=>{for(const key of keys)if(f['@'+key]===ver[key])f[key]=before[key]},m.duration*1000);
 }
}
// face-engine.js faceActive가 부른다: 외부 FX의 홍조를 섞은 표정 값에 max로
function gameFxBlush(k,e){
 const f=gameFx[k];if(!f||!f.blush)return;
 const v=GAME_BLUSH[f.blush]||0;e.bl=Math.max(e.bl,v);if(f.blushEar)e.earBl=Math.max(e.earBl,v);
}
function gameFxActive(k){const f=gameFx[k];return !!f&&!!(f.blush||f.sweat||f.tears||f.symbol)}
// face-fx.js faceFxPlan이 부른다: 땀·눈물·기호를 max로
function gameFxPlan(a,P,take){
 const f=gameFx[a.k],fc=faces[a.k];if(!f||!fc)return;
 if(f.sweat){P.sweat=Math.max(P.sweat,f.sweat);P.sweatW=Math.max(P.sweatW,1);take('sweat',1,fc.exprs.shy)}
 if(f.tears){P.tear=Math.max(P.tear,1);take('tear',1,fc.exprs.cry);if(P.tearAmt==null)P.tearAmt=fc.exprs.cry?.ta||1}
 if(f.symbol==='anger'){P.anger=Math.max(P.anger,1);take('anger',1,fc.exprs.angry)}
 if(f.symbol==='heart'){P.heart=Math.max(P.heart,1);take('heart',1,fc.exprs.shy)}
 if(f.symbol==='sparkle'){P.sparkle=Math.max(P.sparkle,1);take('sparkle',1,fc.exprs.smile)}
}
// faceActive가 부른다: 게임이 시킨 일시 표정의 세기(hold초 머문 뒤 0.6초에 풀림)
function gameFaceTempAmount(){
 const t=gameFaceTemp;if(!t)return 0;
 const now=performance.now()/1000;
 if(now<t.until)return t.amt;
 const k=1-(now-t.until)/.6;if(k<=0){gameFaceTemp=null;return 0}
 return t.amt*k*k*(3-2*k);
}

// ── 터치 알림(pointer.js finishPointer가 부른다) ──
const gameTouchLog=new Map();// zone 이름 → 최근 3초 터치 시각
function gameTouch(z,kind,power,duration){
 if(!gamePlayer||!gameReady||!z)return;
 const now=performance.now()/1000,list=(gameTouchLog.get(z.name)||[]).filter(t=>now-t<3);list.push(now);gameTouchLog.set(z.name,list);
 gamePost({type:'mp:touch',zone:z.name,kind,power:Math.round(clamp(power,0,1)*1000)/1000,duration:Math.round(Math.max(0,duration)*1000)/1000,count:list.length,
  ...(touchPick?.mat?{material:touchPick.mat.name}:{}),...(touchPick?.layer?{layer:touchPick.layer.id}:{})});// 12-10 제안(tw-game #7): 손가락 아래 재질·레이어
 if(list.length>5)gamePost({type:'mp:combo',zone:z.name,count:list.length});// 3초 안 5번 초과
}

// ── pause·resume: 그리기와 물리 시간을 멈춘다(상태 명령은 그대로 받는다) ──
function gamePause(){gamePaused=true}
function gameResume(){
 if(!gamePaused)return;gamePaused=false;last=performance.now();
 requestAnimationFrame(tick);
 if(gameResumeOk){const ok=gameResumeOk;gameResumeOk=null;gameResumeWait=null;ok()}
}

// ── 명령 받기 ──
function gameZone(name){return zones.find(z=>z.name===name)||null}
window.addEventListener('message',e=>{
 if(!gamePlayer)return;
 const m=e.data;if(!m||typeof m!=='object'||m.v!==1||typeof m.type!=='string'||!m.type.startsWith('mp:'))return;
 if(e.source!==window.parent||window.parent===window||!gameOriginOk(e.origin))return;// 띄운 게임(부모 창)만
 if(m.type==='mp:loadScene'){gameLoadScene(m,e.origin);return}
 if(!gameReady)return;// 장면 ready 전 명령은 버린다(MOTIONPAD.md 5.1)
 try{
  switch(m.type){
   case 'mp:input':gameInput=m.enabled!==false;if(!gameInput){gesture=null;pointers.clear();for(const z of zones)stopPlay(z)}break;
   case 'mp:zone':{const z=gameZone(m.zone);if(!z){gameError('scene',`영역 '${m.zone}'이 없습니다`,m.seq,e.origin);break}if(m.enabled===false)gameZoneOff.add(z.name);else gameZoneOff.delete(z.name);break}
   case 'mp:layer':gameLayer(m,e.origin);break;
   case 'mp:layers':gameLayers(m);break;
   case 'mp:idleFace':{const ref=gameFaceRef(m.face,m.expr);if(ref===null){gameError('scene',`표정 '${m.expr}'을 쓸 수 없습니다`,m.seq,e.origin);break}gameIdle={ref,amt:gameAmt(m.amount)};break}
   case 'mp:face':{const ref=gameFaceRef(m.face,m.expr);if(ref===null){gameError('scene',`표정 '${m.expr}'을 쓸 수 없습니다`,m.seq,e.origin);break}
    gameFaceTemp=ref?{ref,amt:gameAmt(m.amount),until:performance.now()/1000+(Number.isFinite(m.hold)?Math.max(0,m.hold):1.5)}:null;break}
   case 'mp:fx':gameFxSet(m);break;
   case 'mp:react':{const z=gameZone(m.zone);if(!z){gameError('scene',`영역 '${m.zone}'이 없습니다`,m.seq,e.origin);break}
    const p=Number.isFinite(m.power)?clamp(m.power,0,1):.65;
    if(m.kind==='flick')impact(z,clamp(p*1.6,.15,1.6),{x:z.x,y:z.y},{x:0,y:-1});else impact(z,p,{x:z.x,y:z.y});break}
   case 'mp:mark':gameMark(m,e.origin);break;
   case 'mp:ambient':
    if(Number.isFinite(m.breath))ambient.breath=clamp(m.breath>1?m.breath:m.breath*100,0,100);
    if(Number.isFinite(m.sway))ambient.sway=clamp(m.sway>1?m.sway:m.sway*100,0,100);
    if(Number.isFinite(m.speed))ambientSpeed=clamp(m.speed,.5,2);
    if(typeof m.enabled==='boolean')ambient.enabled=m.enabled;break;
   case 'mp:audio':if(typeof m.sfx==='boolean')gameSfx=m.sfx;if(typeof m.haptics==='boolean')gameHaptics=m.haptics;break;
   case 'mp:pause':gamePause();break;
   case 'mp:resume':gameResume();break;
  }
 }catch(err){gameError('scene',err.message||err,m.seq,e.origin)}
});
// 자국: level 0 = 그 영역 자국 지움. 명령으로 낸 자국은 저절로 사라지지 않는다(hold).
function gameMark(m,origin){
 const z=gameZone(m.zone);if(!z){gameError('scene',`영역 '${m.zone}'이 없습니다`,m.seq,origin);return}
 const zi=zones.indexOf(z),lv=clamp(Number(m.level)||0,0,1);
 if(!lv){hitSpots=hitSpots.filter(s=>s.zi!==zi);hitCracks=hitCracks.filter(c=>c.id!==z.id);return}
 const p={x:Number.isFinite(m.x)?m.x:z.x,y:Number.isFinite(m.y)?m.y:z.y},R=(z.hitMarkSize??70)/100*zoneDiam(z)/2;
 if(m.kind==='crack'){const c=makeCrack(z,p,lv,R);c.hold=true;hitCracks.push(c);if(hitCracks.length>10)hitCracks.shift();return}
 const near=hitSpots.find(s=>s.zi===zi&&s.hold&&Math.hypot((s.x-p.x)*renderWidth,(s.y-p.y)*renderHeight)<s.r*.6);
 if(near)near.s=Math.min(1.6,Math.max(near.s,lv*1.6));
 else{hitSpots.push({x:p.x,y:p.y,r:R,s:lv*1.6,at:elapsed,zi,hold:true});if(hitSpots.length>4)hitSpots.shift()}
}

// ── 시작 ──
function bootGame(){
 document.title='MotionPad Player';
 // 담는 칸(iframe) 크기가 바뀌면 맞춘다
 if(window.ResizeObserver)new ResizeObserver(()=>{if(ready)fit()}).observe(document.documentElement);
 gamePost({type:'mp:ready',zones:[],faces:0,layers:[]});// 부팅 신호(장면 없음)
}
