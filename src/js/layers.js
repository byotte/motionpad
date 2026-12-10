// 착장 레이어(게임 연동 스펙 단계 A, docs/design/game-player-spec.md).
// 베이스 그림(옷 아래까지 그린 원화) 위에, 같은 캔버스·같은 위치로 그린 투명 PNG를 최대 8장 겹친다.
// 보이는 레이어는 그림을 열 때(useBlob) 베이스 위에 얹혀 하나의 그림(bitmap)이 된다. 그래서 움직임·선택·빈자리 채우기·눈 깜빡임·영상이 모두 합친 그림을 쓴다.
// 레이어마다: 보이기(지금 편집 화면), 처음 표시(게임 시작 때 보일지), ID(게임과 약속한 이름).
// 위치·크기는 베이스 원본 기준 0~1 비율(불러올 때 투명한 바깥을 잘라 낸 상자). 그래서 그림 크기를 바꿔도 그대로, 잘라 내면 crop.js가 옮긴다.
const LAYER_MAX=8;
let outfitLayers=[];// 아래 → 위 순서. {key,id,x,y,w,h,initial,visible}
const layerBlobs=new Map(),layerImages=new Map();// key → 그림 파일 · 푼 그림(되돌리기로 지운 레이어를 살리려고 세션 동안 들고 있는다)
let layerKeyCount=0,layersPreset=false;
function layerKeyFor(blob){
 for(const [k,b] of layerBlobs)if(b===blob)return k;
 const k='L'+(++layerKeyCount);layerBlobs.set(k,blob);return k;
}
function layerImage(key){
 let p=layerImages.get(key);
 if(!p){p=loadImage(layerBlobs.get(key));layerImages.set(key,p);p.catch(()=>layerImages.delete(key))}
 return p;
}
async function drawOutfitLayers(g,W,H){
 for(const l of outfitLayers){
  if(!l.visible)continue;
  let im;try{im=await layerImage(l.key)}catch(_){continue}
  g.drawImage(im,l.x*W,l.y*H,l.w*W,l.h*H);
 }
}
function layerMeta(l){return {key:l.key,id:l.id,x:l.x,y:l.y,w:l.w,h:l.h,initial:l.initial,visible:l.visible}}
function historyLayers(){return outfitLayers.map(layerMeta)}
function applyLayerHistory(list){outfitLayers=(list||[]).filter(l=>layerBlobs.has(l.key)).map(l=>({...l}))}
function layersDiffer(list){return JSON.stringify(list||[])!==JSON.stringify(historyLayers())}
// 저장(자동 저장·프로젝트 파일)용: 그림 파일을 같이 든다. 프로젝트 파일은 project-file.js가 data URL로 바꾼다.
function layersForSave(){return outfitLayers.map(l=>({...layerMeta(l),blob:layerBlobs.get(l.key)}))}
function layerId(s,fallback){
 const v=String(s||'').trim().replace(/\.[^.]+$/,'').replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40);
 return v||fallback;
}
function uniqueLayerId(want,skip){
 const used=new Set(outfitLayers.filter(l=>l!==skip).map(l=>l.id));
 if(!used.has(want))return want;
 for(let i=2;;i++)if(!used.has(`${want}_${i}`))return `${want}_${i}`;
}
// 저장본에서 되살린다(동기: 그림을 푸는 것은 다음 합성 때). 옛 파일·깨진 항목은 건너뛴다.
function restoreLayers(list){
 const out=[];
 for(const e of Array.isArray(list)?list:[]){
  if(out.length>=LAYER_MAX)break;
  if(typeof e?.blob==='string'){try{e.blob=fromDataURL(e.blob)}catch(_){continue}}
  if(!(e?.blob instanceof Blob))continue;
  const n=(v,d)=>Number.isFinite(v)?v:d;
  const w=clamp(n(e.w,1),.0005,64),h=clamp(n(e.h,1),.0005,64);
  out.push({key:layerKeyFor(e.blob),id:layerId(e.id,`layer${out.length+1}`),x:clamp(n(e.x,0),-64,64),y:clamp(n(e.y,0),-64,64),w,h,initial:e.initial!==false,visible:e.visible!==false});
 }
 outfitLayers=out;
}
// 보이는 레이어가 바뀌면 그림을 다시 합친다. 그림 판(되돌리기용 imageVersions)은 그대로, 눈·얼굴·영역 설정도 그대로(crop.js replaceImage).
let layerJob=Promise.resolve();
function recomposeLayers(){
 layerJob=layerJob.then(()=>ready&&imgBlob?replaceImage(imgBlob,imageVersion):null).catch(e=>showNotice('착장 레이어','그림을 다시 합치지 못했습니다.'+why(e)));
 return layerJob;
}

// ── 불러오기: 같은 캔버스 크기의 투명 PNG. 투명한 바깥은 잘라 내고 위치만 기억한다 ──
async function trimLayer(file){
 const im=await loadImage(file),W=im.naturalWidth,H=im.naturalHeight;
 const ratio=(W/H)/(sourceSize.w/sourceSize.h);
 if(Math.abs(ratio-1)>.015)throw Error(`‘${file.name}’의 크기(${W}×${H})가 그림(${sourceSize.w}×${sourceSize.h})과 비율이 다릅니다. 그림과 같은 캔버스 크기로 저장한 PNG를 넣어 주세요.`);
 // 투명하지 않은 부분의 상자는 작게 줄인 사본에서 찾는다(큰 그림도 빠르게)
 const s=Math.min(1,1024/Math.max(W,H)),aw=Math.max(1,Math.round(W*s)),ah=Math.max(1,Math.round(H*s));
 const a=document.createElement('canvas');a.width=aw;a.height=ah;const ag=a.getContext('2d',{willReadFrequently:true});ag.drawImage(im,0,0,aw,ah);
 const d=ag.getImageData(0,0,aw,ah).data;let x0=aw,y0=ah,x1=-1,y1=-1;
 for(let y=0;y<ah;y++)for(let x=0;x<aw;x++)if(d[(y*aw+x)*4+3]>2){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
 if(x1<0)throw Error(`‘${file.name}’은(는) 모두 투명해서 넣을 그림이 없습니다.`);
 // 줄인 사본의 한 칸만큼 넉넉히 잡고 원래 크기로 잘라 낸다
 const px=Math.max(0,Math.floor((x0-1)/s)),py=Math.max(0,Math.floor((y0-1)/s)),qx=Math.min(W,Math.ceil((x1+2)/s)),qy=Math.min(H,Math.ceil((y1+2)/s));
 const c=document.createElement('canvas');c.width=qx-px;c.height=qy-py;c.getContext('2d').drawImage(im,px,py,c.width,c.height,0,0,c.width,c.height);
 const blob=await new Promise(ok=>c.toBlob(ok,'image/png'));
 return {blob,x:px/W,y:py/H,w:c.width/W,h:c.height/H};
}
async function addLayerFiles(files){
 if(!ready){showNotice('착장 레이어','먼저 그림을 열어 주세요.');return}
 const list=[...files].filter(f=>f.type.startsWith('image/'));if(!list.length)return;
 const room=LAYER_MAX-outfitLayers.length;
 if(room<=0){showNotice('착장 레이어',`레이어는 ${LAYER_MAX}장까지 넣을 수 있습니다.`);return}
 const made=[],errors=[];
 for(const f of list.slice(0,room)){try{made.push({file:f,...await trimLayer(f)})}catch(e){errors.push(e.message||String(e))}}
 if(list.length>room)errors.push(`레이어는 ${LAYER_MAX}장까지라 ${list.length-room}장은 넣지 않았습니다.`);
 if(made.length){
  remember();
  for(const m of made){
   const id=uniqueLayerId(layerId(m.file.name,`layer${outfitLayers.length+1}`));
   // 게임 약속: ov_로 시작하는 오버레이는 처음에 숨김, 나머지(의상)는 처음에 보임
   outfitLayers.push({key:layerKeyFor(m.blob),id,x:m.x,y:m.y,w:m.w,h:m.h,initial:!/^ov_/i.test(id),visible:true});
  }
  await recomposeLayers();paintLayers();
  setStatus(`착장 레이어 ${made.length}장을 넣었습니다 · 되돌리기로 뺄 수 있습니다`);
 }
 if(errors.length)showNotice('착장 레이어',errors.join('\n'));
}

// ── 창 ──
function layerEdit(fn,picture=true){remember();fn();if(picture)recomposeLayers().then(paintLayers);else{scheduleSave();paintLayers()}}
async function paintLayerThumb(cv,l){
 const k=44/Math.max(sourceSize.w,sourceSize.h);cv.width=Math.max(1,Math.round(sourceSize.w*k));cv.height=Math.max(1,Math.round(sourceSize.h*k));
 try{const im=await layerImage(l.key);cv.getContext('2d').drawImage(im,l.x*cv.width,l.y*cv.height,l.w*cv.width,l.h*cv.height)}catch(_){}
}
function paintLayers(){
 const box=$('layerList');if(!box)return;
 const n=outfitLayers.length;
 $('layerCount').textContent=`${n} / ${LAYER_MAX}장`;
 $('layerAdd').disabled=n>=LAYER_MAX;
 $('layerEmpty').hidden=n>0;
 // 목록 위가 맨 앞(포토샵처럼). 배열은 아래 → 위.
 box.replaceChildren(...outfitLayers.map((l,i)=>i).reverse().map(i=>{
  const l=outfitLayers[i],row=document.createElement('li');row.className='layerRow';
  const vis=document.createElement('label');vis.className='toggle';vis.title='지금 편집 화면에서 보이기';
  const vc=document.createElement('input');vc.type='checkbox';vc.checked=l.visible;vc.setAttribute('aria-label',`${l.id} 보이기`);
  vc.onchange=()=>layerEdit(()=>{l.visible=vc.checked});vis.append(vc);
  const th=document.createElement('canvas');th.className='layerThumb';paintLayerThumb(th,l);
  const id=document.createElement('input');id.type='text';id.className='layerId';id.value=l.id;id.spellcheck=false;id.setAttribute('aria-label','레이어 ID(게임과 약속한 이름)');
  id.onchange=()=>{const v=uniqueLayerId(layerId(id.value,l.id),l);if(v===l.id){id.value=v;return}layerEdit(()=>{l.id=v},false)};
  const init=document.createElement('label');init.className='toggle layerInit';init.title='게임을 시작할 때 이 레이어가 보이는지';
  const ic=document.createElement('input');ic.type='checkbox';ic.checked=l.initial;ic.onchange=()=>layerEdit(()=>{l.initial=ic.checked},false);
  init.append(ic,'처음 표시');
  const btn=(text,label,fn,off)=>{const b=document.createElement('button');b.type='button';b.className='btn layerBtn';b.textContent=text;b.title=b.ariaLabel=label;b.disabled=!!off;b.onclick=fn;return b};
  const up=btn('▲','앞으로',()=>layerEdit(()=>{outfitLayers.splice(i,1);outfitLayers.splice(i+1,0,l)}),i===n-1);
  const down=btn('▼','뒤로',()=>layerEdit(()=>{outfitLayers.splice(i,1);outfitLayers.splice(i-1,0,l)}),i===0);
  const del=btn('삭제','레이어 삭제',async()=>{if(!await askConfirm({title:'레이어 삭제',message:`‘${l.id}’ 레이어를 뺄까요? 되돌리기로 다시 살릴 수 있습니다.`,ok:'삭제'}))return;layerEdit(()=>{outfitLayers=outfitLayers.filter(o=>o!==l)})});
  const btns=document.createElement('span');btns.className='layerBtns';btns.append(up,down,del);
  row.append(vis,th,id,init,btns);return row;
 }));
}
function openLayerDialog(){
 if(!ready){showNotice('착장 레이어','먼저 그림을 열어 주세요.');return}
 paintLayers();$('layerDialog').showModal();
}
$('menuLayers').onclick=()=>{document.querySelectorAll('nav details[open]').forEach(d=>d.open=false);openLayerDialog()};
$('layerAdd').onclick=()=>$('layerFile').click();
$('layerFile').onchange=async e=>{const files=[...e.target.files||[]];e.target.value='';if(files.length)await addLayerFiles(files)};
