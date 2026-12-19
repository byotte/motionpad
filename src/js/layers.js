// 착장 레이어(게임 연동 스펙 단계 A, docs/design/game-player-spec.md).
// 베이스 그림(옷 아래까지 그린 원화) 위에, 같은 캔버스·같은 위치로 그린 투명 PNG를 최대 16장 겹친다(tw-game MOTIONPAD.md 2.4, 2026-12-14 8→16).
// 보이는 레이어는 그림을 열 때(useBlob) 베이스 위에 얹혀 하나의 그림(bitmap)이 된다. 그래서 움직임·선택·빈자리 채우기·눈 깜빡임·영상이 모두 합친 그림을 쓴다.
// 레이어마다: 보이기(지금 편집 화면), 처음 표시(게임 시작 때 보일지), ID(게임과 약속한 이름).
// 위치·크기는 베이스 원본 기준 0~1 비율(불러올 때 투명한 바깥을 잘라 낸 상자). 그래서 그림 크기를 바꿔도 그대로, 잘라 내면 crop.js가 옮긴다.
const LAYER_MAX=16;
const GAME_LONG_SIDE=2048;// 게임판·게임 장면의 그림 긴 변(사용자 결정 2026-12-10). 공개용 게임에서 저사양을 챙길 때 이 값만 낮춘다
let outfitLayers=[];// 아래 → 위 순서. {key,id,x,y,w,h,initial,visible}
const layerBlobs=new Map(),layerImages=new Map(),layerLoaded=new Map();// key → 그림 파일 · 푼 그림(되돌리기로 지운 레이어를 살리려고 세션 동안 들고 있는다)
let layerKeyCount=0,layersPreset=false,layerBase=null;// layerBase: 레이어를 얹기 전 베이스(편집용 크기). 레이어가 있을 때만 들고 있다(빠른 다시 합치기용)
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
  layerLoaded.set(l.key,im);// 눈 깜빡임이 바로(기다리지 않고) 얹으려고(blink.js blinkLayerCover)
  g.drawImage(im,l.x*W,l.y*H,l.w*W,l.h*H);
  noteLayerAlpha(l,im);// 손가락 아래 레이어 찾기용(materials.js)
 }
}
function layerMeta(l){return {key:l.key,id:l.id,x:l.x,y:l.y,w:l.w,h:l.h,initial:l.initial,visible:l.visible,material:l.material||0}}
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
  out.push({key:layerKeyFor(e.blob),id:layerId(e.id,`layer${out.length+1}`),x:clamp(n(e.x,0),-64,64),y:clamp(n(e.y,0),-64,64),w,h,initial:e.initial!==false,visible:e.visible!==false,material:Math.round(Number(e.material))||0});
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
 $('layerCount').textContent=n?`${n} / ${LAYER_MAX}장`:'';
 $('layerAdd').disabled=n>=LAYER_MAX;
 $('layerEmpty').hidden=n>0;
 // 목록 위가 맨 앞(포토샵처럼). 배열은 아래 → 위.
 box.replaceChildren(...outfitLayers.map((l,i)=>i).reverse().map(i=>{
  const l=outfitLayers[i],row=document.createElement('li');row.className='layerRow';
  // 12-12: 오른쪽 '4. 착장 레이어' 칸(12-19 전 5번). 윗줄 = 눈(편집 화면에 보이기)·미리보기·ID·앞/뒤, 아랫줄 = 시작 때 보임·재질·삭제
  row.classList.add('outfitRow');
  const vis=document.createElement('label');vis.className='lockToggle layerEye';vis.title='지금 편집 화면에 보이기';
  const vc=document.createElement('input');vc.type='checkbox';vc.checked=l.visible;vc.setAttribute('aria-label',`${l.id} 편집 화면에 보이기`);
  vc.onchange=()=>{
   const kind=$('layerTransition').value;
   if(kind==='none'||!gl){layerEdit(()=>{l.visible=vc.checked});return}
   // 전환 미리보기: 게임에서 보일 모습 그대로(가벼운 길). 되돌리기 지점은 먼저 남긴다.
   remember();transitionLayers([{id:l.id,visible:vc.checked}],kind).then(()=>{scheduleSave();paintLayers()});
  };vis.append(vc);vis.insertAdjacentHTML('beforeend','<svg class="ic" aria-hidden="true"><use href="#i-eye"/></svg>');
  const th=document.createElement('canvas');th.className='layerThumb';paintLayerThumb(th,l);
  const id=document.createElement('input');id.type='text';id.className='layerId';id.value=l.id;id.spellcheck=false;id.setAttribute('aria-label','레이어 ID(게임과 약속한 이름)');id.title='게임과 약속한 이름(영문·숫자·_)';
  id.onchange=()=>{const v=uniqueLayerId(layerId(id.value,l.id),l);if(v===l.id){id.value=v;return}const owned=zones.filter(z=>z.layer===l.id);layerEdit(()=>{l.id=v;for(const z of owned)z.layer=v},false);if(owned.length)updateUI()};// 소속 영역도 새 ID로
  const init=document.createElement('label');init.className='toggle layerInit';init.title='게임을 시작할 때 이 레이어가 보이는지';
  const ic=document.createElement('input');ic.type='checkbox';ic.checked=l.initial;ic.onchange=()=>layerEdit(()=>{l.initial=ic.checked},false);
  init.append(ic,'시작 때 보임');
  const btn=(text,label,fn,off)=>{const b=document.createElement('button');b.type='button';b.className='btn layerBtn';b.textContent=text;b.title=b.ariaLabel=label;b.disabled=!!off;b.onclick=fn;return b};
  const up=btn('▲','앞으로',()=>layerEdit(()=>{outfitLayers.splice(i,1);outfitLayers.splice(i+1,0,l)}),i===n-1);
  const down=btn('▼','뒤로',()=>layerEdit(()=>{outfitLayers.splice(i,1);outfitLayers.splice(i-1,0,l)}),i===0);
  const del=btn('삭제','레이어 삭제',async()=>{
   const owned=zones.filter(z=>z.layer===l.id);// 12-16: 이 레이어 소속 영역은 본체 소속으로 돌아간다
   const more=owned.length?` 이 레이어 소속 영역 ${owned.map(z=>`‘${z.name}’`).join(', ')}은(는) 본체 소속으로 돌아가 늘 움직이고 터치됩니다.`:'';
   if(!await askConfirm({title:'레이어 삭제',message:`‘${l.id}’ 레이어를 뺄까요?${more} 되돌리기로 다시 살릴 수 있습니다.`,ok:'삭제'}))return;
   layerEdit(()=>{outfitLayers=outfitLayers.filter(o=>o!==l);for(const z of owned)z.layer=''});if(owned.length)updateUI();
  });
  const btns=document.createElement('span');btns.className='layerBtns';btns.append(up,down);
  // 12-10: 레이어 재질(이 옷을 만지면 나는 소리). 재질은 '1. 영역 ▸ 재질 · 터치 소리'에서 만든다.
  const mat=document.createElement('select');mat.className='layerMat';mat.setAttribute('aria-label',`${l.id} 재질`);mat.title='이 레이어를 만질 때 쓸 재질(소리). skin으로 시작하는 재질이면 맞은 자리 빨개짐이 이 레이어에도 생김';
  for(const [v,t] of [[0,'재질 없음'],...materials.map(m=>[m.slot,'재질: '+m.name])]){const o=document.createElement('option');o.value=v;o.textContent=t;mat.append(o)}
  mat.value=String(matInfo(l.material)?l.material:0);mat.onchange=()=>layerEdit(()=>{l.material=Number(mat.value)},false);
  const sub=document.createElement('div');sub.className='layerSub';sub.append(init,mat,del);
  row.append(vis,th,id,btns,sub);return row;
 }));
 paintZoneLayerRow(getSelected());// '1. 영역'의 소속 칸도 레이어 목록에 맞춘다
}
// 파일 메뉴 '착장 레이어' = 오른쪽 '4. 착장 레이어' 칸(12-19 전 5번)을 펼쳐 보여 준다(12-12, 팝업이던 것을 칸으로 옮김)
function openLayerPanel(){
 if(!ready){showNotice('착장 레이어','먼저 그림을 열어 주세요.');return}
 const p=$('layerPanel');paintLayers();p.open=true;p.scrollIntoView({block:'start',behavior:'smooth'});
}
$('menuLayers').onclick=()=>{document.querySelectorAll('nav details[open]').forEach(d=>d.open=false);openLayerPanel()};
$('layerAdd').onclick=()=>$('layerFile').click();
$('layerFile').onchange=async e=>{const files=[...e.target.files||[]];e.target.value='';if(files.length)await addLayerFiles(files)};

// ── 단계 C: 레이어 전환(none·fade·sparkle) ──
// 전환은 '전 그림'과 '뒤 그림'을 같은 변형(같은 uv)으로 두 번 그려 섞는다: 1번 = 전 그림 텍스처, 2번 = 지금 텍스처를 고정 알파로 겹침(GL 블렌딩).
// 셰이더 텍스처 칸(8개)은 늘리지 않는다. 같은 칸에 꽂는 텍스처 묶음만 바꿔 끼운다. 그래서 인물은 1픽셀도 어긋나지 않고, 호흡·흔들림·터치가 끊기지 않는다.
// 전 그림으로 들고 있는 것: 그림(0번 칸), 빈자리 배경(3번), 얹는 그림 원본(4번). 영역 마스크·거리 지도·얼굴 지도는 그림과 상관없어 그대로.
const LAYER_FADE_MS=600;
let layerFade=null,layerFadeQueue=Promise.resolve();
// 그림만 다시 합친다(그림 판·되돌리기·영역·얼굴 설정을 건드리지 않는 가벼운 길). 게임 명령·전환 미리보기가 쓴다.
async function composeLayersFast(){
 if(!layerBase||!ready)return replaceImage(imgBlob,imageVersion);
 const c=document.createElement('canvas');c.width=layerBase.width;c.height=layerBase.height;
 const g=c.getContext('2d');g.drawImage(layerBase,0,0);await drawOutfitLayers(g,c.width,c.height);
 bitmap=c;lastBaseSignature='';baseMaskCanvas=null;backgroundPlate=null;baseForegroundSource=null;computeEdge();
 restoreBlink({eyes:blinkEyesForSave(),speed:blinkSpeed,interval:blinkInterval});
 uploadImage();markMask();
}
function snapTexture(src){
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);
 for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,transparentOut);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 return t;
}
function snapLayerScene(){
 const s={img:snapTexture(blinkScene||tailPlate||bitmap),bg:snapTexture(tailBasePlate||backgroundPlate||bitmap),tail:tailPlate?snapTexture(blinkOriginal||bitmap):null};
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,imageTex);
 return s;
}
function bindSceneUnits(img,bg,tail){
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,img);
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,bg);
 gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,tail);
}
function endLayerFade(){
 const f=layerFade;if(!f)return;layerFade=null;clearTimeout(f.timer);
 if(gl){for(const t of [f.prev.img,f.prev.bg,f.prev.tail])if(t)gl.deleteTexture(t)}
 f.done();
}
// render()가 셰이더 값을 다 넣은 뒤 부른다
function drawWithLayerFade(){
 const f=layerFade,draw=()=>gl.drawElements(gl.TRIANGLES,meshIndexCount,gl.UNSIGNED_SHORT,0);
 if(!f){draw();return}
 const t=clamp((performance.now()-f.start)/f.dur,0,1);
 if(t>=1){draw();endLayerFade();return}
 const k=t*t*(3-2*t);
 bindSceneUnits(f.prev.img,f.prev.bg,f.prev.tail||tailOriginalTex);draw();
 bindSceneUnits(imageTex,backgroundTex,tailOriginalTex);
 gl.enable(gl.BLEND);gl.blendColor(0,0,0,k);gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA);draw();gl.disable(gl.BLEND);
}
// 반짝: 바뀌는 레이어의 테두리(작게 줄인 알파에서 바깥과 닿은 점)에 반짝이를 전환 시간에 걸쳐 흩뿌린다(touchfx.js 반짝임 모양).
async function layerSparkles(l,dur){
 let im;try{im=await layerImage(l.key)}catch(_){return}
 const s=Math.min(1,96/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(2,Math.round(im.naturalWidth*s)),h=Math.max(2,Math.round(im.naturalHeight*s));
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,w,h);
 const d=g.getImageData(0,0,w,h).data,A=(x,y)=>x<0||y<0||x>=w||y>=h?0:d[(y*w+x)*4+3],edge=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(A(x,y)>40&&(A(x-1,y)<=40||A(x+1,y)<=40||A(x,y-1)<=40||A(x,y+1)<=40))edge.push([x,y]);
 if(!edge.length)return;
 const now=performance.now()/1000,n=Math.min(28,Math.max(8,Math.round(edge.length/6)));
 for(let i=0;i<n;i++){
  const [x,y]=edge[Math.floor(Math.random()*edge.length)];
  sparkles.push({kind:'sparkle',x:l.x+(x+.5)/w*l.w,y:l.y+(y+.5)/h*l.h,t0:now+Math.random()*dur/1000*.8,life:.55+Math.random()*.3,a:Math.random()*Math.PI*2,d:.3+Math.random()*.5,s:.7+Math.random()*.6});
 }
 if(sparkles.length>120)sparkles.splice(0,sparkles.length-120);
}
// 레이어 여러 장을 한 번에 바꾼다(한 번의 전환). 앞 전환이 끝난 뒤 차례로 한다. 끝나면 바뀐 레이어 목록으로 풀린다.
function transitionLayers(changes,kind='fade',dur=LAYER_FADE_MS){
 const run=async()=>{
  const list=changes.map(c=>({l:outfitLayers.find(o=>o.id===c.id),v:!!c.visible})).filter(c=>c.l&&c.l.visible!==c.v);
  if(!list.length)return [];
  const animate=!!gl&&kind!=='none'&&dur>0;
  const prev=animate?snapLayerScene():null;
  for(const c of list)c.l.visible=c.v;
  await composeLayersFast();
  if(animate){
   if(kind==='sparkle')for(const c of list)layerSparkles(c.l,dur);
   await new Promise(done=>{layerFade={prev,start:performance.now(),dur,done,timer:setTimeout(endLayerFade,dur+1500)}});
  }
  return list.map(c=>({id:c.l.id,visible:c.v}));
 };
 return layerFadeQueue=layerFadeQueue.then(run,run);
}

// ── 게임 장면 내보내기(단계 E): 게임판이 mp:loadScene으로 여는 JSON. 프로젝트 파일 형식 그대로, 그림은 긴 변 2048(GAME_LONG_SIDE)까지 줄이고 음악은 뺀다. 내 소리·재질은 담는다. ──
// 영역 이름 = 게임의 zone ID, 레이어 ID = 게임의 layer ID. 영문·숫자·_- 가 아닌 영역 이름은 알려 준다(내보내기는 그대로 한다).
async function scaleBlob(blob,s,type){
 const im=await loadImage(blob);
 if(s>=1&&blob.type===type)return blob;
 const w=Math.max(1,Math.round(im.naturalWidth*s)),h=Math.max(1,Math.round(im.naturalHeight*s)),c=drawScaled(im,w,h);
 return new Promise(ok=>c.toBlob(ok,type,.92));
}
async function exportGameScene(){
 if(!ready||!imgBlob){showNotice('게임 장면으로 내보내기','먼저 그림을 열어 주세요.');return}
 const btn=$('menuGameScene');btn.disabled=true;
 try{
  const s=Math.min(1,GAME_LONG_SIDE/Math.max(sourceSize.w,sourceSize.h)),type=/jpeg/.test(imgBlob.type)?'image/jpeg':'image/png';
  const snapshot=JSON.parse(JSON.stringify({extra:{...extraState(),projectName},zones:zones.map(clean)}));
  const layers=layersForSave();
  const data={format:'motionpad-project',version:layers.length?3:2,editorVersion:'1.0.0',sceneId:layerId(projectName,'scene'),savedAt:new Date().toISOString(),
   zones:snapshot.zones,extra:{...snapshot.extra,track:'dream',layers:[]},audio:null,audioName:'',sfxName:''};
  // 내 소리(소리 상자, 타격음 등)도 담는다. 내장 효과음은 게임판이 sfx/ 폴더에서 받는다.
  data.extra.sounds=await soundsAsData();
  data.image=await toDataURL(await scaleBlob(imgBlob,s,type));
  data.extra.layers=await Promise.all(layers.map(async l=>({...l,key:undefined,blob:await toDataURL(await scaleBlob(l.blob,s,'image/png'))})));
  const name=(safeProjectFilename(projectName).replace(/\.motionpad\.json$/,''))+'.scene.json';
  downloadProject(new Blob([JSON.stringify(data)],{type:'application/json'}),name);
  const bad=zones.map(z=>z.name).filter(n=>!/^[A-Za-z0-9_-]+$/.test(n));
  setStatus(`게임 장면을 저장했습니다 · ${name}`+(s<1?` · 그림 긴 변 ${GAME_LONG_SIDE}px로 줄임`:''));
  if(bad.length)showNotice('게임 장면으로 내보내기',`저장했습니다. 다만 영역 이름 ${bad.map(n=>`‘${n}’`).join(', ')}은(는) 게임과 약속한 ID(영문·숫자·_ 예: chest_l)가 아닙니다. 게임이 이 이름으로 부르므로 영역 이름을 ID로 바꿔 두는 것이 좋습니다.`);
 }catch(e){showNotice('게임 장면으로 내보내기','저장하지 못했습니다.'+why(e))}
 finally{btn.disabled=false}
}
$('menuGameScene').onclick=()=>{document.querySelectorAll('nav details[open]').forEach(d=>d.open=false);exportGameScene()};

// ── 영역의 소속 레이어(12-16 사용자 결정, BACKLOG 2-1) ──
// 영역마다 '소속'(z.layer = 레이어 ID, ''= 본체)을 하나 둔다. 본체 소속은 지금과 같다. 레이어 소속 영역은 그 레이어가 실제로 보일 때만 산다.
//  · 소속 레이어가 꺼져 있으면 영역은 통째로 쉰다(숨긴 영역처럼 움직이지도 터치를 받지도 않는다. 손가락은 아래 영역이 받는다).
//  · 켜져 있어도 그보다 위에 보이는 레이어(옷)가 덮은 자리는 터치를 받지 않는다(위쪽 영역이 받는다).
//  · 영역이 거의 다 덮이면(보이는 곳이 영역의 3% 이하) 꺼진 것과 똑같이 쉰다. 일부만 덮이면 움직임은 그대로, 보이는 곳만 터치된다.
// 덮임은 레이어마다 들고 있는 불투명 지도(materials.js layerAlpha, 384 격자)로 센다. 터치 파일은 레이어가 그림에 합쳐지므로 내보낼 때 굽는다(touchZone).
const LAYER_REST_OPEN=.03;
let layerRest={sig:'',map:new Map()},layerRestPaint=false;
function layerStackSig(){return outfitLayers.map(l=>l.id+(l.visible?':'+(layerAlpha.get(l.key)?.sig===[l.x,l.y,l.w,l.h].join()?layerAlpha.get(l.key).sig:'?'):'')).join('|')}
// {rest, open(TILE×TILE, 1=터치 받는 자리) 또는 null(전부)} · 소속이 없거나 소속 레이어가 없으면 null
function layerRestState(z){
 if(!z?.layer)return null;
 const L=outfitLayers.find(l=>l.id===z.layer);if(!L)return null;
 const sig=layerStackSig();if(layerRest.sig!==sig)layerRest={sig,map:new Map()};
 const px=rawMaskPixels[zones.indexOf(z)];
 const old=layerRest.map.get(z.id);if(old&&old.px===px&&old.layer===z.layer)return old;
 let rest=!L.visible,open=null;
 if(!rest){
  const above=outfitLayers.slice(outfitLayers.indexOf(L)+1).filter(l=>l.visible&&layerAlpha.get(l.key)?.sig===[l.x,l.y,l.w,l.h].join());
  if(above.length){
   open=new Uint8Array(TILE*TILE).fill(1);for(const l of above){const a=layerAlpha.get(l.key).data;for(let i=0;i<a.length;i++)if(a[i])open[i]=0}
   if(px){let n=0,k=0;for(let i=0;i<open.length;i++)if(px[i*4+3]>=128){n++;if(open[i])k++}rest=n>0&&k<=n*LAYER_REST_OPEN}
  }
 }
 const e={px,layer:z.layer,rest,open};layerRest.map.set(z.id,e);
 if(!old||old.rest!==rest)queueZoneRestPaint();
 return e;
}
// 지금 쉬는 영역인가(숨긴 영역 포함). 움직임·터치·빈자리 채우기·표정 모두 이것을 본다.
function zoneOff(z){return !!z.hidden||!!layerRestState(z)?.rest}
// 이 자리(384 격자 번호)에서 터치를 받는가
const bakedOpenBits=new WeakMap();
function zoneOpenAt(z,i){
 const st=layerRestState(z);if(st)return !st.open||!!st.open[i];
 if(!z.layerOpen)return true;
 let b=bakedOpenBits.get(z.layerOpen);if(!b){b=runsToBits(z.layerOpen);bakedOpenBits.set(z.layerOpen,b)}
 return !!b[i];
}
// 편집 화면: 쉬는 영역은 목록에서 흐리게(자리는 그대로). 상태가 바뀔 때만 한 번 칠한다.
function queueZoneRestPaint(){
 if(layerRestPaint)return;layerRestPaint=true;
 setTimeout(()=>{layerRestPaint=false;const list=document.getElementById('zoneList');if(!list)return;zones.forEach((z,i)=>list.children[i]?.classList.toggle('zoneResting',!z.hidden&&zoneOff(z)))},0);
}
// 터치 파일용 영역: 레이어가 그림에 합쳐져 켜고 끌 수 없으므로 지금 모습을 굽는다(쉬면 숨김, 일부 덮이면 터치 받는 자리)
function touchZone(z){
 const out=clean(z),st=layerRestState(z);out.layer='';
 if(st?.rest)out.hidden=true;else if(st?.open)out.layerOpen=bitsToRuns(st.open);
 return out;
}
// '1. 영역'의 소속 칸: 착장 레이어가 있을 때만, 몸체가 아닌 영역에만 보인다
function paintZoneLayerRow(z){
 const row=document.getElementById('zoneLayerRow'),sel=document.getElementById('zoneLayerInput');if(!row||!sel)return;
 row.hidden=!z||z.isBase||(!outfitLayers.length&&!z.layer);if(row.hidden)return;
 const ids=outfitLayers.map(l=>l.id).reverse();if(z.layer&&!ids.includes(z.layer))ids.push(z.layer);
 sel.replaceChildren(...[['','본체 (늘 반응)'],...ids.map(id=>[id,'레이어: '+id])].map(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o}));
 sel.value=z.layer||'';
}
