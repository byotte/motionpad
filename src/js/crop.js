// 그림 크기·자르기(파일 메뉴 '그림 크기·자르기…', 창 #sizeDialog). 창 위 스위치로 '크기 바꾸기 | 잘라내기'를 고른다.
// 크기 바꾸기: 그림 전체를 배율(%)이나 픽셀로 줄이거나 키운다(200%·긴 변 8000px까지). 영역·축·눈은 0~1 비율 좌표라 그대로.
// 잘라내기: 미리보기의 상자(남길 부분, 바깥은 회색)를 끌어 옮기고 모서리로 크기를 바꾸거나, 숫자·화살표 9칸(기준)으로 정한다. 지금 크기(100%)까지만.
// 둘 다 원본 파일(imgBlob)에서 새 원본을 만들고, 바꾸기 전 그림은 '그림 판'으로 남겨 되돌리기·다시 실행으로 오간다(core.js imageVersions).
// 잘라낼 때 좌표(모두 0~1 비율)를 새 틀에 맞게 옮긴다: 영역(타원·다각형은 모양 그대로, 붓·래스터·기울인 타원은 384 격자로 다시 그림),
// 축·추가 축·가이드 선·가지 선, 눈 깜빡임 점·앞머리 붓, 얼굴의 입·눈썹·귀. 틀 밖으로 완전히 나간 영역은 지운다(확인창에 이름, 되돌리기로 살아남).

// ── 그림 판 바꿔 끼우기(자르기·크기 바꾸기·되돌리기가 같이 쓴다) ──
// useBlob은 새 그림을 열 때처럼 눈·얼굴·저장 위치·'저장됨' 표시를 비우므로, 그 앞뒤로 지금 상태를 들고 있다가 되살린다.
async function replaceImage(blob,id){
 const extra=extraState(),handle=projectFileHandle,saved=savedSignature,keepSel=selected,keepZones=zones;
 imageSwap=id;try{await useBlob(blob,false)}finally{imageSwap=null}
 projectFileHandle=handle;savedSignature=saved;zones=keepZones;selected=keepSel;restoreExtra(extra);
 hitSpots=[];hitCracks=[];markMask();updateUI();scheduleSave();
}
let imageHistoryCut=false;// 오래된 그림 판을 버려서 되돌리기가 거기서 멈추는가
function pruneImageVersions(){
 const ids=[...imageVersions.keys()],keep=new Set(ids.slice(-IMAGE_KEEP));
 for(const k of ids)if(!keep.has(k))imageVersions.delete(k);
 const ok=s=>{const m=/^\{"img":(\d+)/.exec(s);return !m||imageVersions.has(Number(m[1]))};
 let cut=0;while(cut<undoStack.length&&!ok(undoStack[cut]))cut++;
 if(cut){undoStack.splice(0,cut);historyShifts+=cut;imageHistoryCut=true}
 redoStack=redoStack.filter(ok);refreshHistory();
 return cut>0;
}
// 새 그림 판으로 바꾼다(되돌리기 지점을 먼저 남긴다)
async function commitImage(blob,makeZones,makeExtra){
 remember();
 const extraNow=extraState();
 await replaceImage(blob,++imageVersionCount);
 if(makeZones){zones=makeZones();normalizeBaseOrder();if(!getSelected())selected=zones[0]?.id||null}
 if(makeExtra){restoreExtra(makeExtra(extraNow));if(outfitLayers.length)await replaceImage(imgBlob,imageVersion)}
 const cut=pruneImageVersions();markMask();updateUI();scheduleSave();
 return cut?` · 그림을 바꾼 작업은 최근 ${IMAGE_KEEP-1}번까지만 되돌릴 수 있습니다`:'';
}
async function sourceImage(){return loadImage(imgBlob)}
function blobType(){return /jpeg|webp/.test(imgBlob.type)?imgBlob.type:'image/png'}
// 큰 폭으로 줄일 때는 반씩 여러 번 줄여야 계단이 덜 생긴다
function drawScaled(src,w,h){
 let cur=src,cw=src.naturalWidth||src.width,ch=src.naturalHeight||src.height;
 while(cw/2>=w&&ch/2>=h){const c=document.createElement('canvas');c.width=Math.round(cw/2);c.height=Math.round(ch/2);const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(cur,0,0,c.width,c.height);cur=c;cw=c.width;ch=c.height}
 const out=document.createElement('canvas');out.width=w;out.height=h;const g=out.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(cur,0,0,w,h);return out;
}
const RESIZE_MAX=2,RESIZE_SIDE=8000,MIN_SIDE=16;
async function applyResize(w,h){
 w=Math.round(clamp(w,MIN_SIDE,RESIZE_SIDE));h=Math.round(clamp(h,MIN_SIDE,RESIZE_SIDE));
 if(w===sourceSize.w&&h===sourceSize.h){setStatus('크기가 지금과 같습니다.');return false}
 const before=`${sourceSize.w}×${sourceSize.h}`;
 const cv=drawScaled(await sourceImage(),w,h),blob=await new Promise(r=>cv.toBlob(r,blobType(),.95));
 const note=await commitImage(blob);
 setStatus(`그림 크기를 바꿨습니다 · ${before} → ${w}×${h} · 되돌리기로 돌아갈 수 있습니다`+note);
 return true;
}
// ── 좌표 옮기기(가장 틀리기 쉬운 곳: 시험 fix_check.js h4) ──
function cropPointMap(c){
 const P=(x,y)=>[(x-c.x)/c.w,(y-c.y)/c.h];
 return {P,pt:p=>{const [x,y]=P(p.x,p.y);return {x,y}},arr:p=>P(p[0],p[1])};
}
function cropZone(z,c,rUnit){
 const {P,arr}=cropPointMap(c);
 const out=structuredClone(clean(z));
 [out.x,out.y]=P(z.x,z.y);[out.baseX,out.baseY]=P(z.baseX??z.x,z.baseY??z.y);
 out.rx=z.rx/c.w;out.ry=z.ry/c.h;
 if(Number.isFinite(z.pivotX)){[out.pivotX,out.pivotY]=P(z.pivotX,z.pivotY)}
 out.extraPivots=(z.extraPivots||[]).map(arr);out.spine=(z.spine||[]).map(arr);out.branch=(z.branch||[]).map(arr);
 const vector=z.kind==='polygon'||(z.kind==='ellipse'&&Math.abs(z.rot||0)<.01);
 if(z.kind==='polygon')out.polygon=z.polygon.map(arr);
 if(!vector){// 붓·래스터·기울인 타원: 옛 마스크를 새 격자로 다시 찍는다
  const old=rawMaskCanvas(z).getContext('2d').getImageData(0,0,TILE,TILE).data,bits=new Uint8Array(TILE*TILE);
  for(let j=0;j<TILE;j++)for(let i=0;i<TILE;i++){
   const u=c.x+(i+.5)/TILE*c.w,v=c.y+(j+.5)/TILE*c.h;
   if(u<0||u>=1||v<0||v>=1)continue;
   const oi=Math.floor(u*TILE),oj=Math.floor(v*TILE);
   if(old[(oj*TILE+oi)*4+3]>100)bits[j*TILE+i]=1;
  }
  Object.assign(out,{kind:'raster',runs:bitsToRuns(bits),strokes:[],polygon:[],rot:0,scale:1});
 }
 return out;
}
function zoneInsideCrop(z){// 틀 안에 조금이라도 남는가(옮긴 뒤 좌표로)
 if(z.kind==='raster')return z.runs.length>0;
 if(z.kind==='polygon')return z.polygon.some(([x,y])=>x>0&&x<1&&y>0&&y<1)||(z.x>0&&z.x<1&&z.y>0&&z.y<1);
 return z.x+z.rx>0&&z.x-z.rx<1&&z.y+z.ry>0&&z.y-z.ry<1;
}
function cropExtra(extra,c,rUnit){
 const {pt}=cropPointMap(c);
 const e=structuredClone(extra);
 for(const eye of e.blink?.eyes||[]){
  if(!eye)continue;
  eye.points=eye.points.map(pt);
  for(const s of eye.protection||[]){s.points=(s.points||[]).map(pt);if(Number.isFinite(s.radius))s.radius*=rUnit}
 }
 for(const f of e.faces?.list||[]){
  if(f.mouth)f.mouth={l:pt(f.mouth.l),r:pt(f.mouth.r),c:pt(f.mouth.c)};
  f.brows=(f.brows||[]).map(l=>l.map(pt));f.ears=(f.ears||[]).map(l=>l.map(pt));
 }
 if(e.materials)e.materials=cropMaterials(e.materials,c);// 12-10 재질 칠도 같은 틀로
 for(const l of e.layers||[]){l.x=(l.x-c.x)/c.w;l.y=(l.y-c.y)/c.h;l.w/=c.w;l.h/=c.h}
 return e;
}
async function applyCrop(c){
 c={x:clamp(c.x,0,1),y:clamp(c.y,0,1),w:clamp(c.w,.01,1),h:clamp(c.h,.01,1)};
 const px={x:Math.round(c.x*sourceSize.w),y:Math.round(c.y*sourceSize.h),w:Math.max(1,Math.round(c.w*sourceSize.w)),h:Math.max(1,Math.round(c.h*sourceSize.h))};
 if(px.w===sourceSize.w&&px.h===sourceSize.h){setStatus('남길 부분이 그림 전체와 같습니다.');return false}
 const rUnit=Math.min(sourceSize.w,sourceSize.h)/Math.min(px.w,px.h);// 붓 굵기는 짧은 변 기준이라 짧은 변이 줄면 굵기 비율이 커진다
 const moved=zones.map(z=>cropZone(z,c,rUnit));// 범위로 자르기(sanitize) 전에 틀 밖인지 본다
 const gone=moved.filter(z=>!zoneInsideCrop(z)).map(z=>z.name);
 // 되돌리기로 돌아갈 수 있으므로 확인창은 영역이 지워질 때만
 if(gone.length&&!await askConfirm({title:'그림 자르기',message:`잘라 낼 곳에 있는 영역 ${gone.length}개(${gone.join(', ')})는 지워집니다. 되돌리기를 누르면 그림과 함께 되살아납니다.`,ok:'자르기'}))return false;
 const src=await sourceImage(),cv=document.createElement('canvas');cv.width=px.w;cv.height=px.h;
 cv.getContext('2d').drawImage(src,px.x,px.y,px.w,px.h,0,0,px.w,px.h);
 const blob=await new Promise(r=>cv.toBlob(r,blobType(),.95));
 const note=await commitImage(blob,()=>moved.filter(zoneInsideCrop).map((z,i)=>{const o=sanitize(z,i);if(o.kind==='raster'){recalcRaster(o);o.baseX=o.x;o.baseY=o.y}return o}),extra=>cropExtra(extra,c,rUnit));
 setStatus(`그림을 잘랐습니다 · ${px.w}×${px.h}`+(gone.length?` · 지운 영역 ${gone.length}개`:'')+' · 되돌리기로 돌아갈 수 있습니다'+note);
 return true;
}

// ── 창 ──
// sz.box: 잘라내기에서 남길 부분(그림 기준 0~1), sz.nw·nh: 크기 바꾸기의 새 픽셀, sz.ratio: 잘라내기에서 지킬 가로/세로(화소, 없으면 자유), sz.anchor: 기준 칸 [0~2,0~2](끌어 옮기면 없음)
let sz=null;
const SIZE_HINT={resize:'그림 전체를 그대로 두고 크기만 줄이거나 키웁니다(200%까지). 영역은 그대로 따라갑니다.',crop:'남길 부분을 상자로 고릅니다. 상자를 끌어 옮기고 모서리로 크기를 바꾸거나, 숫자와 화살표(기준)로 정하세요. 회색 부분이 잘려 나갑니다.'};
function sizeMode(){return document.querySelector('input[name="sizeMode"]:checked').value}
function sizeReset(){
 const W=sourceSize.w,H=sourceSize.h;
 sz={W,H,nw:W,nh:H,box:{x:0,y:0,w:1,h:1},ratio:W/H,anchor:[1,1]};
 $('sizeKeepRatio').checked=true;
}
function openSizeDialog(){
 if(!ready){showNotice('그림 크기·자르기','먼저 그림을 열어 주세요.');return}
 sizeReset();paintSize();$('sizeDialog').showModal();
}
// 잘라내기 상자 크기(픽셀)를 정하고 기준 칸(없으면 지금 가운데)에 맞춰 놓는다
function setCropPx(w,h,keep){
 const {W,H}=sz,min=Math.min(MIN_SIDE,W,H);
 w=clamp(w,min,W);h=clamp(h,min,H);
 if(sz.ratio){if(keep==='h'){w=h*sz.ratio;if(w>W){w=W;h=w/sz.ratio}}else{h=w/sz.ratio;if(h>H){h=H;w=h*sz.ratio}}}
 const b=sz.box,cx=b.x+b.w/2,cy=b.y+b.h/2,nw=w/W,nh=h/H;
 if(sz.anchor)sz.box={x:sz.anchor[0]/2*(1-nw),y:sz.anchor[1]/2*(1-nh),w:nw,h:nh};
 else sz.box={x:clamp(cx-nw/2,0,1-nw),y:clamp(cy-nh/2,0,1-nh),w:nw,h:nh};
}
function setResizePx(w,h,keep){
 const {W,H}=sz,maxW=Math.min(W*RESIZE_MAX,RESIZE_SIDE),maxH=Math.min(H*RESIZE_MAX,RESIZE_SIDE);
 if($('sizeKeepRatio').checked){const k=keep==='h'?clamp(h,MIN_SIDE,maxH)/H:clamp(w,MIN_SIDE,maxW)/W,kk=clamp(k,Math.max(MIN_SIDE/W,MIN_SIDE/H),Math.min(maxW/W,maxH/H));w=W*kk;h=H*kk}
 sz.nw=Math.round(clamp(w,MIN_SIDE,maxW));sz.nh=Math.round(clamp(h,MIN_SIDE,maxH));
}
function sizeNow(){const m=sizeMode();return m==='resize'?[sz.nw,sz.nh]:[Math.round(sz.box.w*sz.W),Math.round(sz.box.h*sz.H)]}
function paintSize(){
 if(!sz)return;
 const m=sizeMode(),crop=m==='crop',pct=$('sizeUnit').value==='pct',[w,h]=sizeNow();
 $('sizeModeHint').textContent=SIZE_HINT[m];
 $('sizeAnchor').hidden=$('sizeShapes').hidden=!crop;
 for(const b of $('sizeAnchor').children)b.classList.toggle('on',!!sz.anchor&&b.dataset.a===sz.anchor.join(','));
 for(const b of $('sizeShapes').children)b.classList.toggle('active',crop&&!!sz.ratio&&Math.abs(Number(b.dataset.r)-sz.ratio)<1e-6);
 const show=(id,v,base)=>{if(document.activeElement!==$(id))$(id).value=pct?String(Math.round(v/base*1000)/10):String(v)};
 show('sizeW',w,sz.W);show('sizeH',h,sz.H);
 // 미리보기: 크기 바꾸기는 새 크기 그림 + 지금 크기 점선, 잘라내기는 지금 그림 + 남길 상자(바깥 회색)
 const fw=crop?sz.W:Math.max(w,sz.W),fh=crop?sz.H:Math.max(h,sz.H),k=Math.min(200/fw,180/fh),pv=$('sizePreview'),cv=$('sizeThumb'),box=$('sizeBox');
 pv.style.width=Math.round(fw*k)+'px';pv.style.height=Math.round(fh*k)+'px';
 const iw=crop?sz.W:w,ih=crop?sz.H:h;
 cv.style.position='absolute';cv.style.width=Math.round(iw*k)+'px';cv.style.height=Math.round(ih*k)+'px';cv.style.left=Math.round((fw-iw)*k/2)+'px';cv.style.top=Math.round((fh-ih)*k/2)+'px';
 const dpr=Math.min(2,devicePixelRatio||1);cv.width=Math.max(1,Math.round(iw*k*dpr));cv.height=Math.max(1,Math.round(ih*k*dpr));
 const g=cv.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(bitmap,0,0,cv.width,cv.height);
 box.classList.toggle('resize',!crop);
 const B=crop?{x:sz.box.x*sz.W,y:sz.box.y*sz.H,w:sz.box.w*sz.W,h:sz.box.h*sz.H}:{x:(fw-sz.W)/2,y:(fh-sz.H)/2,w:sz.W,h:sz.H};
 Object.assign(box.style,{left:B.x*k+'px',top:B.y*k+'px',width:B.w*k+'px',height:B.h*k+'px'});
 box.hidden=!crop&&w===sz.W&&h===sz.H;
 const pc=v=>Math.round(v*100)+'%';
 $('sizeResult').innerHTML=crop?`남길 부분 <b>${w}×${h}</b> · 지금 ${sz.W}×${sz.H}`:`<b>${sz.W}×${sz.H} → ${w}×${h}</b> (${pc(w/sz.W)}${w/sz.W!==h/sz.H?' × '+pc(h/sz.H):''})`;
 $('sizeApply').disabled=crop?(w===sz.W&&h===sz.H):(w===sz.W&&h===sz.H);
 $('sizeApply').textContent=crop?'자르기':'크기 바꾸기';
}
for(const r of document.querySelectorAll('input[name="sizeMode"]'))r.onchange=()=>{sizeReset();paintSize()};
$('sizeUnit').onchange=()=>paintSize();
for(const [id,keep] of [['sizeW','w'],['sizeH','h']])$(id).addEventListener('input',e=>{
 if(!sz)return;const v=Number(e.target.value);if(!(v>0))return;
 const px=$('sizeUnit').value==='pct'?v/100*(keep==='w'?sz.W:sz.H):v,[w,h]=sizeNow();
 if(sizeMode()==='crop')setCropPx(keep==='w'?px:w,keep==='h'?px:h,keep);else setResizePx(keep==='w'?px:w,keep==='h'?px:h,keep);
 paintSize();
});
for(const id of ['sizeW','sizeH'])$(id).addEventListener('change',()=>{$(id).blur();paintSize()});
$('sizeKeepRatio').onchange=e=>{
 if(sizeMode()==='crop'){sz.ratio=e.target.checked?(sz.box.w*sz.W)/(sz.box.h*sz.H):null}
 else if(e.target.checked)setResizePx(sz.nw,sz.nh,'w');
 paintSize();
};
for(const b of $('sizeShapes').children)b.onclick=()=>{
 sz.ratio=Number(b.dataset.r);$('sizeKeepRatio').checked=true;
 const fit=cropFit(sz.ratio);if(!sz.anchor)sz.anchor=[1,1];setCropPx(fit.w*sz.W,fit.h*sz.H,'w');paintSize();
};
for(const b of $('sizeAnchor').children)b.onclick=()=>{sz.anchor=b.dataset.a.split(',').map(Number);const [w,h]=sizeNow();setCropPx(w,h,'w');paintSize()};
function cropFit(ratio){// 비율(화소 가로/세로)에 맞는 가장 큰 틀(0~1)
 const imgR=sz.W/sz.H;
 if(ratio>imgR)return {w:1,h:imgR/ratio};
 return {w:ratio/imgR,h:1};
}
{// 상자 끌기: 가운데 = 옮기기(기준 칸 풀림), 모서리 = 크기(비율 유지면 비율대로)
 let drag=null;const box=$('sizeBox');
 box.addEventListener('pointerdown',e=>{
  if(!sz||sizeMode()!=='crop')return;
  e.preventDefault();const r=$('sizePreview').getBoundingClientRect();
  drag={id:e.pointerId,handle:e.target.dataset.h||'move',sx:e.clientX,sy:e.clientY,start:{...sz.box},W:r.width,H:r.height};
  box.setPointerCapture(e.pointerId);
 });
 box.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=(e.clientX-drag.sx)/drag.W,dy=(e.clientY-drag.sy)/drag.H,s=drag.start,min=Math.min(.5,MIN_SIDE/Math.min(sz.W,sz.H));
  if(drag.handle==='move'){sz.anchor=null;sz.box={...s,x:clamp(s.x+dx,0,1-s.w),y:clamp(s.y+dy,0,1-s.h)};paintSize();return}
  const left=drag.handle.includes('w'),top=drag.handle.includes('n');
  let x1=left?clamp(s.x+dx,0,s.x+s.w-min):s.x,x2=left?s.x+s.w:clamp(s.x+s.w+dx,s.x+min,1);
  let y1=top?clamp(s.y+dy,0,s.y+s.h-min):s.y,y2=top?s.y+s.h:clamp(s.y+s.h+dy,s.y+min,1);
  let w=x2-x1,h=y2-y1;
  if(sz.ratio){const k=sz.ratio*sz.H/sz.W;let nh=w/k;const room=top?y2:1-y1;if(nh>room){nh=room;w=nh*k}h=nh;if(left)x1=x2-w;if(top)y1=y2-h}
  sz.anchor=null;sz.box={x:x1,y:y1,w,h};paintSize();
 });
 for(const t of ['pointerup','pointercancel'])box.addEventListener(t,()=>{drag=null});
}
// 적용해도 창은 열어 둔다(이어서 다른 쪽도 할 수 있게). 새 크기 기준으로 다시 시작.
$('sizeApply').onclick=async()=>{
 if(!sz)return;$('sizeApply').disabled=true;
 try{const ok=sizeMode()==='crop'?await applyCrop({...sz.box}):await applyResize(sz.nw,sz.nh);if(ok){sizeReset();paintSize();$('sizeResult').innerHTML=`<b>적용했습니다</b> · 지금 ${sz.W}×${sz.H} · 되돌리기로 돌아갈 수 있습니다`;return}}
 catch(e){showNotice('그림 크기·자르기','바꾸지 못했습니다.'+why(e))}
 paintSize();
};
$('menuCrop').onclick=()=>{document.querySelectorAll('nav details[open]').forEach(d=>d.open=false);openSizeDialog()};
