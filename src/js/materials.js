/* 소리 상자·재질 지도 (12-10, 사용자 결정)
   소리 상자: 직접 불러온 소리 파일을 여러 개(SOUND_MAX) 두고 이름을 붙인다. 소리를 고르는 칸마다 내장 소리와 함께 뜬다.
   재질 지도: 그림 위에 보이지 않는 칠을 한 겹 둔다(TILE×TILE, 칸 값 = 재질 번호 slot, 0 = 없음). 재질마다 소리 하나.
     터치하면 손가락 아래 재질의 소리가 난다(움직임 영역과 따로). 칠하지 않은 곳은 영역 소리 → 전체 소리 순으로 따른다.
     칠은 '재질' 칸을 펼쳐 칠할 때만 보이고, 감상 화면·터치 파일·게임에서는 보이지 않는다.
   착장 레이어에 재질을 통째로 줄 수 있다: 손가락 아래 맨 위에 보이는 레이어에 재질이 있으면 그것이 먼저다.
   소리 고르는 순서: 손가락 아래 (레이어 재질 → 칠한 재질) → 영역 효과음 → 전체 효과음. */
const SOUND_MAX=8,MAT_MAX=8;
let mySounds=[];// {id:'my-xxxx',name,blob}
const mySoundBuffers=new Map();// blob → AudioBuffer | null(푸는 중)
let materials=[];// {slot:1~8,name(영문 ID),sfx(''=영역·전체 소리를 따름)}
let matMap=null,matSel=0,matCanvas=null,matDirty=true,touchPick=null;
const MAT_NAMES=['skin','cloth','hair','metal','leather','glass','wood','other'];

// ── 소리 상자 ──
function mySound(id){return mySounds.find(s=>s.id===id)||null}
function isSoundId(id){return id==='off'||Object.hasOwn(builtinSfx64,id||'')||!!mySound(id)}
function soundLabel(id){return mySound(id)?.name||SFX_LIST.find(t=>t.id===id)?.name||id}
function newSoundId(){const used=new Set(mySounds.map(s=>s.id));let id;do{id='my-'+Array.from({length:4},()=>String.fromCharCode(97+Math.floor(Math.random()*26))).join('')}while(used.has(id));return id}
function soundsForSave(){return mySounds.map(s=>({id:s.id,name:s.name,blob:s.blob}))}
// 저장 파일(JSON)용: 소리 파일을 data URL로
function soundsAsData(list=soundsForSave()){return Promise.all(list.map(async s=>({...s,blob:await toDataURL(s.blob)})))}
function restoreSounds(list){
 const out=[];
 for(const s of Array.isArray(list)?list:[]){
  if(out.length>=SOUND_MAX)break;
  let blob=s?.blob;if(typeof blob==='string')blob=audioFromDataURL(blob);
  if(!(blob instanceof Blob))continue;
  const id=typeof s.id==='string'&&/^my-[a-z]{1,20}$/.test(s.id)&&!out.some(o=>o.id===s.id)?s.id:null;
  out.push({id:id||'my-'+String.fromCharCode(97+out.length)+'z',name:String(s.name||'내 소리').slice(0,40),blob});
 }
 mySounds=out;paintSoundBox();warmMySounds();
}
// 예전 '불러온 효과음' 한 칸(sfxBlob)은 소리 상자로 옮긴다. 옮긴 소리의 id를 돌려준다.
function adoptLegacySfx(){
 if(!sfxBlob)return null;
 let s=mySounds.find(v=>v.blob===sfxBlob);
 if(!s&&mySounds.length<SOUND_MAX){s={id:newSoundId(),name:sfxName||'불러온 효과음',blob:sfxBlob};mySounds.push(s)}
 sfxBlob=null;sfxName='';sfxBuffer=null;paintSoundBox();warmMySounds();
 return s?.id||null;
}
function warmMySounds(){
 if(!audioCtx)return;
 for(const s of mySounds){
  if(mySoundBuffers.has(s.blob))continue;
  mySoundBuffers.set(s.blob,null);
  s.blob.arrayBuffer().then(b=>audioCtx.decodeAudioData(b)).then(buf=>mySoundBuffers.set(s.blob,buf)).catch(e=>{mySoundBuffers.delete(s.blob);console.warn('내 소리',s.name,e)});
 }
}
function playMySound(id,power){
 const s=mySound(id);if(!s||!audioCtx)return;
 const buf=mySoundBuffers.get(s.blob);if(!buf){warmMySounds();return}
 const src=audioCtx.createBufferSource(),gain=audioCtx.createGain();src.buffer=buf;
 gain.gain.value=Math.min(1,Number($('sfxVolume').value)/100*clamp(power,.3,1.7));
 src.connect(gain);gain.connect(audioMaster);src.start(0,0,Math.min(buf.duration,4));
}
function playSoundId(id,power=1){
 if(!id||id==='off')return;
 try{ensureAudio();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});if(mySound(id))playMySound(id,power);else playBuiltinSfx(id,power)}catch(e){console.warn('효과음 오류',e)}
}
// 소리 고르는 칸 채우기: first = 맨 앞 칸들([값,글]), 그 뒤 내장 소리 묶음, 내 소리 묶음
function fillSoundSelect(s,first){
 const v=s.value;s.replaceChildren();
 for(const [val,text] of first){const o=document.createElement('option');o.value=val;o.textContent=text;s.append(o)}
 const groups=new Map();
 for(const t of SFX_LIST){if(!Object.hasOwn(builtinSfx64,t.id))continue;if(!groups.has(t.group)){const g=document.createElement('optgroup');g.label=t.group;groups.set(t.group,g);s.append(g)}const o=document.createElement('option');o.value=t.id;o.textContent=t.name;groups.get(t.group).append(o)}
 if(mySounds.length){const g=document.createElement('optgroup');g.label='내 소리';for(const m of mySounds){const o=document.createElement('option');o.value=m.id;o.textContent=m.name;g.append(o)}s.append(g)}
 s.value=v;if(s.value!==v&&s.options.length)s.value=first[0]?.[0]??s.options[0].value;
}
function paintSoundSelects(){
 for(const id of ['sfxTypeInput','viewerEffects']){const s=$(id);fillSoundSelect(s,[['off','끄기']]);s.value=isSoundId(sfxType)?sfxType:SFX_DEFAULT}
 const z=$('zoneSfxInput');fillSoundSelect(z,[['','전체 설정을 따름']]);const sel=getSelected();if(sel)z.value=sel.sfx&&isSoundId(sel.sfx)?sel.sfx:'';
 paintMaterials();
}
function paintSoundBox(){
 const box=$('soundList');if(!box)return;
 $('soundCount').textContent=`${mySounds.length} / ${SOUND_MAX}개`;$('soundEmpty').hidden=mySounds.length>0;$('sfxFileBtn').disabled=mySounds.length>=SOUND_MAX;
 box.replaceChildren(...mySounds.map(s=>{
  const row=document.createElement('li');row.className='layerRow';
  const name=document.createElement('input');name.type='text';name.className='layerId';name.value=s.name;name.maxLength=40;name.setAttribute('aria-label','소리 이름');
  name.onchange=()=>{s.name=name.value.trim().slice(0,40)||s.name;name.value=s.name;paintSoundSelects();scheduleSave()};
  const play=document.createElement('button');play.type='button';play.className='btn layerBtn';play.textContent='▶';play.title=play.ariaLabel=`‘${s.name}’ 들어 보기`;play.onclick=()=>{try{ensureAudio();warmMySounds();setTimeout(()=>playMySound(s.id,1),mySoundBuffers.get(s.blob)?0:250)}catch(_){}};
  const del=document.createElement('button');del.type='button';del.className='btn layerBtn';del.textContent='삭제';del.title=del.ariaLabel=`‘${s.name}’ 빼기`;
  del.onclick=async()=>{
   const users=zones.filter(z=>z.sfx===s.id).length+materials.filter(m=>m.sfx===s.id).length+(sfxType===s.id?1:0);
   if(!await askConfirm({title:'내 소리 빼기',message:`‘${s.name}’ 소리를 뺄까요?`+(users?` 이 소리를 쓰는 곳 ${users}곳은 기본 소리로 돌아갑니다.`:'')+' 되돌리기로 살릴 수 없습니다.',ok:'빼기'}))return;
   mySounds=mySounds.filter(v=>v!==s);
   for(const z of zones)if(z.sfx===s.id)z.sfx='';for(const m of materials)if(m.sfx===s.id)m.sfx='';
   if(sfxType===s.id)sfxType=SFX_DEFAULT;
   paintSoundBox();paintSoundSelects();scheduleSave();
  };
  const btns=document.createElement('span');btns.className='layerBtns';btns.append(play,del);
  row.append(name,btns);return row;
 }));
}
function addSoundFiles(files){
 const errors=[];let added=null;
 for(const f of files){
  if(!f.type.startsWith('audio/')&&!/\.(mp3|m4a|wav|ogg|webm)$/i.test(f.name)){errors.push(`‘${f.name}’은(는) 오디오 파일이 아닙니다.`);continue}
  if(f.size>2*1024*1024){errors.push(`‘${f.name}’은(는) 2MB가 넘습니다. 짧은 소리만 쓸 수 있습니다.`);continue}
  if(mySounds.length>=SOUND_MAX){errors.push(`내 소리는 ${SOUND_MAX}개까지입니다.`);break}
  const s={id:newSoundId(),name:f.name.replace(/\.[^.]+$/,'').slice(0,40)||'내 소리',blob:f};mySounds.push(s);added=s;
 }
 if(added){
  try{ensureAudio()}catch(_){}warmMySounds();paintSoundBox();paintSoundSelects();
  // 처음 불러온 소리면 전체 효과음으로 바로 쓴다(3-M: 고르면 바로 반영)
  if(mySounds.length===1){sfxType=added.id;$('sfxTypeInput').value=$('viewerEffects').value=sfxType}
  scheduleSave();setStatus(`내 소리를 불러왔습니다: ${added.name}`+(mySounds.length>1?' · 소리 고르는 칸의 ‘내 소리’에서 고를 수 있습니다':''));
 }
 if(errors.length)showNotice('내 소리',errors.join('\n'));
}

// ── 재질 지도 ──
function matInfo(slot){return materials.find(m=>m.slot===slot)||null}
function encodeRuns(map){
 const out=[];let v=map[0],n=0;
 for(let i=0;i<map.length;i++){if(map[i]===v)n++;else{out.push(v,n);v=map[i];n=1}}
 out.push(v,n);return out;
}
function decodeRuns(runs,ok=()=>true){
 const map=new Uint8Array(TILE*TILE);let p=0;
 for(let i=0;i+1<runs.length&&p<map.length;i+=2){const v=runs[i],n=Math.max(0,Math.min(map.length-p,Math.round(runs[i+1])||0));if(v>0&&ok(v))map.fill(v,p,p+n);p+=n}
 return map;
}
function matRuns(){return matMap?encodeRuns(matMap):[]}
function materialsState(){return {list:materials.map(m=>({...m})),runs:materials.length?matRuns():[]}}
function restoreMaterials(d){
 const list=[];
 for(const m of Array.isArray(d?.list)?d.list:[]){
  const slot=Math.round(Number(m?.slot));if(!(slot>=1&&slot<=MAT_MAX)||list.some(o=>o.slot===slot))continue;
  list.push({slot,name:layerId(m.name,'mat'+slot),sfx:typeof m.sfx==='string'&&/^[a-z-]{1,24}$/.test(m.sfx)?m.sfx:''});
  if(list.length>=MAT_MAX)break;
 }
 materials=list;matMap=null;
 bakedCover=Array.isArray(d?.cover)&&d.cover.length?runsToBits(d.cover):null;// 터치 파일: 옷이 덮었던 칸
 const runs=Array.isArray(d?.runs)?d.runs:[];
 if(runs.length&&list.length)matMap=decodeRuns(runs,v=>list.some(m=>m.slot===v));
 if(!matInfo(matSel))matSel=materials[0]?.slot||0;
 matDirty=true;paintMaterials();paintLayers();// 레이어 줄의 재질 칸도 새 목록으로(열기·이어하기 뒤 '재질 없음'만 뜨던 문제)
}
// 그림을 잘라 내면 지도도 같은 틀로 옮긴다(crop.js cropExtra)
function cropMaterials(d,c){
 if(!Array.isArray(d?.runs)||!d.runs.length)return d;
 const src=decodeRuns(d.runs),out=new Uint8Array(TILE*TILE);
 for(let j=0;j<TILE;j++){const sy=Math.floor((c.y+(j+.5)/TILE*c.h)*TILE);if(sy<0||sy>=TILE)continue;
  for(let i=0;i<TILE;i++){const sx=Math.floor((c.x+(i+.5)/TILE*c.w)*TILE);if(sx>=0&&sx<TILE)out[j*TILE+i]=src[sy*TILE+sx]}}
 return {list:d.list,runs:encodeRuns(out)};
}
function markMat(){matDirty=true;drawOverlay()}
function matPaintable(){if(!materials.length){setStatus('먼저 ‘재질 추가’로 재질을 만들어 주세요.');return false}if(!matMap)matMap=new Uint8Array(TILE*TILE);return true}
function matTool(){return document.querySelector('input[name="matTool"]:checked')?.value||'paint'}
// 붓 굵기는 영역 붓과 같은 기준(짧은 변의 비율)
function matStamp(x,y,v){
 const W=sourceSize.w||1,H=sourceSize.h||1,r=brushSize/200*Math.min(W,H),rx=Math.max(.6,r/W*TILE),ry=Math.max(.6,r/H*TILE),cx=x*TILE,cy=y*TILE;
 for(let j=Math.max(0,Math.floor(cy-ry));j<=Math.min(TILE-1,Math.ceil(cy+ry));j++)for(let i=Math.max(0,Math.floor(cx-rx));i<=Math.min(TILE-1,Math.ceil(cx+rx));i++){
  const dx=(i+.5-cx)/rx,dy=(j+.5-cy)/ry;if(dx*dx+dy*dy<=1)matMap[j*TILE+i]=v}
}
function matStroke(a,b,v){
 const W=sourceSize.w||1,H=sourceSize.h||1,r=Math.max(.6,brushSize/200*Math.min(W,H)/Math.max(W,H)*TILE);
 const n=Math.max(1,Math.ceil(Math.hypot((b.x-a.x)*TILE,(b.y-a.y)*TILE)/Math.max(.5,r*.4)));
 for(let k=1;k<=n;k++)matStamp(a.x+(b.x-a.x)*k/n,a.y+(b.y-a.y)*k/n,v);
}
// 색으로 채우기: 누른 곳과 비슷한 색으로 이어진 곳을 한 번에(투명한 곳은 넘지 않는다)
function matFill(p){
 if(!imagePixels)computeEdge();if(!imagePixels)return 0;
 const sx=Math.min(TILE-1,Math.floor(p.x*TILE)),sy=Math.min(TILE-1,Math.floor(p.y*TILE)),s=(sy*TILE+sx)*4,P=imagePixels;
 if(P[s+3]<16){setStatus('비어 있는(투명한) 곳입니다. 그림 위를 눌러 주세요.');return 0}
 const tol=Number($('matTolerance').value),r=P[s],g=P[s+1],b=P[s+2],seen=new Uint8Array(TILE*TILE),stack=[sy*TILE+sx];seen[stack[0]]=1;let n=0;
 while(stack.length){const i=stack.pop(),k=i*4;matMap[i]=matSel;n++;const x=i%TILE,y=(i-x)/TILE;
  for(const j of [x>0?i-1:-1,x<TILE-1?i+1:-1,y>0?i-TILE:-1,y<TILE-1?i+TILE:-1]){if(j<0||seen[j])continue;seen[j]=1;const q=j*4;
   if(P[q+3]>=16&&Math.max(Math.abs(P[q]-r),Math.abs(P[q+1]-g),Math.abs(P[q+2]-b))<=tol)stack.push(j)}}
 return n;
}
// pointer.js가 부른다(재질 도구)
function matPointerDown(p){
 if(!matPaintable())return null;
 const tool=matTool();
 if(tool==='fill'){remember();const n=matFill(p);if(n){markMat();scheduleSave();setStatus(`‘${matInfo(matSel)?.name}’ 재질로 채웠습니다. 넓거나 좁으면 ‘채우기 범위’를 바꿔 다시 누르세요.`)}return null}
 remember();const v=tool==='erase'?0:matSel;matStamp(p.x,p.y,v);markMat();
 return {type:'matPaint',v,last:p};
}
function matPointerMove(g,p){matStroke(g.last,p,g.v);g.last=p;markMat()}
// 편집 화면 위에 칠 보이기(재질 도구일 때만)
function drawMaterialOverlay(ctx,w,h){
 if(mode!=='material'||!matMap)return;
 if(!CV.matRGB)matDirty=true;
 if(matDirty||!matCanvas){
  matCanvas=matCanvas||document.createElement('canvas');matCanvas.width=matCanvas.height=TILE;
  const g=matCanvas.getContext('2d'),im=g.createImageData(TILE,TILE),cols=matColors();
  for(let i=0;i<matMap.length;i++){const v=matMap[i];if(!v)continue;const c=cols[(v-1)%cols.length],k=i*4;im.data[k]=c[0];im.data[k+1]=c[1];im.data[k+2]=c[2];im.data[k+3]=120}
  g.putImageData(im,0,0);matDirty=false;
 }
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(matCanvas,0,0,w,h);ctx.restore();
}
function matColors(){
 if(!CV.matRGB){const c=document.createElement('canvas').getContext('2d');CV.matRGB=(CV.mat||'#f77').split(',').map(s=>{c.fillStyle=s.trim();c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data]})}
 return CV.matRGB;
}
function matCss(slot){const c=matColors()[(slot-1)%matColors().length];return `rgb(${c[0]},${c[1]},${c[2]})`}

// ── 손가락 아래 무엇이 있나: 맨 위에 보이는 레이어, 재질 ──
const layerAlpha=new Map();// 레이어 key → {sig,data(TILE×TILE 불투명 여부)}
function noteLayerAlpha(l,im){
 const sig=[l.x,l.y,l.w,l.h].join();if(layerAlpha.get(l.key)?.sig===sig)return;
 const c=document.createElement('canvas');c.width=c.height=TILE;const g=c.getContext('2d',{willReadFrequently:true});
 g.drawImage(im,l.x*TILE,l.y*TILE,l.w*TILE,l.h*TILE);
 const d=g.getImageData(0,0,TILE,TILE).data,a=new Uint8Array(TILE*TILE);for(let i=0;i<a.length;i++)a[i]=d[i*4+3]>40?1:0;
 layerAlpha.set(l.key,{sig,data:a});
}
function pickAt(x,y){
 const i=Math.min(TILE-1,Math.max(0,Math.floor(y*TILE)))*TILE+Math.min(TILE-1,Math.max(0,Math.floor(x*TILE)));
 let layer=null;
 for(let k=outfitLayers.length-1;k>=0;k--){const l=outfitLayers[k];if(!l.visible)continue;const a=layerAlpha.get(l.key);if(a?.sig===[l.x,l.y,l.w,l.h].join()&&a.data[i]){layer=l;break}}
 let mat=layer?.material?matInfo(layer.material):null;
 if(!mat&&matMap&&matMap[i])mat=matInfo(matMap[i]);
 return {layer,mat};
}
// 이 터치에 낼 소리
function soundFor(z){
 const m=z?.id?touchPick?.mat:null;
 if(m?.sfx&&isSoundId(m.sfx))return m.sfx;
 if(z?.sfx&&isSoundId(z.sfx))return z.sfx;
 return sfxType;
}
// 터치 파일(레이어를 합친 그림)용: 보이는 레이어의 재질을 칠에 구워 넣는다
function bakedMaterials(){
 const d=materialsState(),cov=outfitCover();
 const out=cov?{...d,cover:bitsToRuns(cov.data)}:d;// 옷 위 빨개짐·갈라짐 빼기용(아래 outfitCover)
 const withMat=outfitLayers.filter(l=>l.visible&&l.material&&matInfo(l.material)&&layerAlpha.get(l.key)?.data);
 if(!withMat.length)return out;
 const save=matMap;matMap=new Uint8Array(TILE*TILE);if(save)matMap.set(save);
 for(const l of withMat){const a=layerAlpha.get(l.key).data;for(let i=0;i<a.length;i++)if(a[i])matMap[i]=l.material}
 const runs=matRuns();matMap=save;return {...out,list:d.list,runs};
}
// ── 옷이 덮은 곳(12-14 사용자 결정): 맞은 자리 빨개짐·갈라짐은 보이는 옷 레이어 위에는 안 생긴다(옷을 끄면 다시 맨살에, skin 재질 레이어는 맨살) ──
// {sig,data(TILE×TILE, 1=덮임),canvas(덮인 곳만 불투명)} 또는 null. 터치 파일은 레이어를 그림에 합치므로 구워 둔 칸(bakedCover)을 쓴다.
let bakedCover=null,coverCache=null,appliedCoverSig='';
// 12-16 skin 재질(이름이 skin, skin_face처럼 skin으로 시작)을 고른 레이어는 맨살: 붉어짐·갈라짐을 막지 않는다.
// 아래에서 위로 겹쳐 맨 위에 보이는 레이어가 정한다(옷 위에 얹은 헤드는 다시 열린다).
function isSkinLayer(l){const m=l.material?matInfo(l.material):null;return !!m&&/^skin($|[_-])/i.test(m.name)}
function coverLayers(){return outfitLayers.filter(l=>l.visible&&layerAlpha.get(l.key)?.sig===[l.x,l.y,l.w,l.h].join())}
function coverSig(vis=coverLayers()){
 if(vis.length)return vis.some(l=>!isSkinLayer(l))?vis.map(l=>l.key+':'+layerAlpha.get(l.key).sig+(isSkinLayer(l)?':s':'')).join('|'):'';
 return bakedCover?'baked':'';
}
function outfitCover(){
 const vis=coverLayers(),sig=coverSig(vis);
 if(!sig)return null;
 if(coverCache?.sig===sig&&(vis.length||coverCache.src===bakedCover))return coverCache;
 let data=bakedCover;
 if(vis.length){data=new Uint8Array(TILE*TILE);for(const l of vis){const a=layerAlpha.get(l.key).data,v=isSkinLayer(l)?0:1;for(let i=0;i<a.length;i++)if(a[i])data[i]=v}}
 const canvas=document.createElement('canvas');canvas.width=canvas.height=TILE;const g=canvas.getContext('2d'),im=g.createImageData(TILE,TILE);
 for(let i=0;i<data.length;i++)if(data[i])im.data[i*4+3]=255;
 g.putImageData(im,0,0);
 coverCache={sig,data,canvas,src:bakedCover};return coverCache;
}
// 마스크 모음(u_mask)의 R 칸에 덮인 곳을 0으로 적는다. 셰이더 빨개짐은 min(A,R)을 쓰므로 옷이 없으면 전과 같다(마스크는 흰색).
function applyOutfitCover(atlas,count){
 const cov=outfitCover();appliedCoverSig=cov?.sig||'';if(!cov)return;
 for(let i=0;i<count;i++){
  const x=(i%COLS)*TILE,y=Math.floor(i/COLS)*TILE,im=atlas.getImageData(x,y,TILE,TILE),p=im.data;
  for(let k=0;k<cov.data.length;k++)if(cov.data[k])p[k*4]=0;
  atlas.putImageData(im,x,y);
 }
}

// ── 재질 칸(1. 영역 ▸ 재질 · 터치 소리) ──
function paintMaterials(){
 const box=$('matList');if(!box)return;
 $('materialCount').textContent=materials.length?`${materials.length}개`:'';
 $('matAdd').disabled=materials.length>=MAT_MAX;$('matEmpty').hidden=materials.length>0;
 $('matTolRow').hidden=matTool()!=='fill';
 box.replaceChildren(...materials.map(m=>{
  const row=document.createElement('li');row.className='layerRow matRow';row.setAttribute('aria-selected',String(m.slot===matSel));
  const pick=document.createElement('button');pick.type='button';pick.className='matSwatch';pick.style.background=matCss(m.slot);pick.title=pick.ariaLabel=`‘${m.name}’ 재질로 칠하기`;
  pick.onclick=()=>{matSel=m.slot;if(matTool()==='erase')document.querySelector('input[name="matTool"][value="paint"]').checked=true;enterMaterialMode();paintMaterials()};
  const name=document.createElement('input');name.type='text';name.className='layerId';name.value=m.name;name.spellcheck=false;name.setAttribute('aria-label','재질 ID(영문, 게임에 알려 주는 이름)');
  name.onchange=()=>{const v=layerId(name.value,m.name);if(materials.some(o=>o!==m&&o.name===v)||v===m.name){name.value=m.name;return}remember();m.name=v;scheduleSave();paintMaterials();paintLayers()};
  const snd=document.createElement('select');snd.className='matSfx';snd.setAttribute('aria-label',`‘${m.name}’ 소리`);
  fillSoundSelect(snd,[['','영역 소리를 따름']]);snd.value=m.sfx&&isSoundId(m.sfx)?m.sfx:'';
  snd.onchange=()=>{remember();m.sfx=snd.value;scheduleSave();playSoundId(m.sfx||sfxType)};
  const del=document.createElement('button');del.type='button';del.className='btn layerBtn';del.textContent='×';del.title=del.ariaLabel=`‘${m.name}’ 재질 삭제`;
  del.onclick=async()=>{
   if(!await askConfirm({title:'재질 삭제',message:`‘${m.name}’ 재질과 그 칠을 지울까요? 되돌리기로 살릴 수 있습니다.`,ok:'삭제'}))return;
   remember();materials=materials.filter(o=>o!==m);if(matMap)for(let i=0;i<matMap.length;i++)if(matMap[i]===m.slot)matMap[i]=0;
   for(const l of outfitLayers)if(l.material===m.slot)l.material=0;
   if(matSel===m.slot)matSel=materials[0]?.slot||0;
   markMat();scheduleSave();paintMaterials();paintLayers();
  };
  const btns=document.createElement('span');btns.className='layerBtns';btns.append(del);
  row.append(pick,name,snd,btns);return row;
 }));
}
function enterMaterialMode(){if(ready&&!viewerOpen&&mode!=='material')setMode('material');else drawOverlay()}
$('matAdd').onclick=()=>{
 if(materials.length>=MAT_MAX)return;
 let slot=1;while(materials.some(m=>m.slot===slot))slot++;
 const name=MAT_NAMES.find(n=>!materials.some(m=>m.name===n))||'mat'+slot;
 remember();materials.push({slot,name,sfx:''});matSel=slot;
 document.querySelector('input[name="matTool"][value="paint"]').checked=true;
 scheduleSave();paintMaterials();paintLayers();enterMaterialMode();
 setStatus(`‘${name}’ 재질을 만들었습니다. 이름(영문)과 소리를 고른 뒤 그림에 칠하세요. ‘색으로 채우기’를 쓰면 한 번에 칠할 수 있습니다.`);
};
for(const r of document.querySelectorAll('input[name="matTool"]'))r.onchange=()=>{paintMaterials();enterMaterialMode();
 setStatus({paint:'재질 칠하기: 고른 재질로 그림을 칠하세요. 붓 굵기는 위 막대로 바꿉니다.',fill:'색으로 채우기: 누른 곳과 비슷한 색으로 이어진 곳을 한 번에 칠합니다.',erase:'재질 지우기: 칠을 지울 곳을 문지르세요.'}[matTool()])};
$('matTolerance').oninput=e=>{$('matTolValue').textContent=e.target.value};
$('matClear').onclick=async()=>{
 if(!matMap||!matMap.some(v=>v))return setStatus('지울 칠이 없습니다.');
 if(!await askConfirm({title:'칠 모두 지우기',message:'재질 칠을 모두 지울까요? 재질 목록은 그대로 둡니다. 되돌리기로 살릴 수 있습니다.',ok:'지우기'}))return;
 remember();matMap=null;markMat();scheduleSave();setStatus('재질 칠을 모두 지웠습니다.');
};
// 재질 칸을 펼치면 재질 도구, 접으면 하던 도구로(3-M)
$('materialPanel').addEventListener('toggle',()=>{
 if(!ready||viewerOpen)return;
 if($('materialPanel').open){paintMaterials();setMode('material');if(!materials.length)setStatus('재질: ‘재질 추가’를 누른 뒤 옷·맨살처럼 소리가 다른 곳을 칠하세요.')}
 else if(mode==='material')setMode(lastEditTool);
});
// 메뉴 개편 ③(12-19): 재질 칸은 '4. 레이어 · 재질' 안에 있다. 바깥 칸을 접으면 재질 칸도 접어 칠하기 도구를 끝낸다.
$('layerPanel').addEventListener('toggle',()=>{if(!$('layerPanel').open&&$('materialPanel').open)$('materialPanel').open=false});
$('sfxFileBtn').onclick=()=>$('sfxFile').click();
$('sfxFile').onchange=e=>{const files=[...e.target.files||[]];e.target.value='';if(files.length)addSoundFiles(files)};
paintSoundBox();
