function stateSnapshot(){return JSON.stringify({img:imageVersion,zones:zones.map(clean),selected,base:{clip:baseClipEnabled,exclude:baseBackgroundExclude,edge:baseEdge},ambient:{...ambient},mask:{color:$('maskColorInput').value,opacity:$('maskOpacityInput').value},face:faceHistory(),layers:historyLayers(),mat:materialsState()})}
// E5: 표정 창은 창을 연 뒤에 쌓인 기록만 되돌린다. 바닥 = 창을 열 때 기록 깊이(앞에서 밀려난 칸 수를 더한 절대 위치).
let historyShifts=0,exprUndoFloor=Infinity,exprRedoFloor=0;
function exprCanUndo(){return undoStack.length+historyShifts>exprUndoFloor}
function exprCanRedo(){return redoStack.length>exprRedoFloor}
function setExprHistoryFloor(){exprUndoFloor=undoStack.length+historyShifts;exprRedoFloor=redoStack.length}
function pushHistory(snap){
 undoStack.push(snap);
 while(undoStack.length>35||undoStack.reduce((n,v)=>n+v.length,0)>9_000_000){undoStack.shift();historyShifts++}
 redoStack=[];
}
function historyUndo(){if(historyBusy||!undoStack.length)return false;redoStack.push(stateSnapshot());historyApply(undoStack.pop(),'실행 취소했습니다');return true}
function historyRedo(){if(historyBusy||!redoStack.length)return false;undoStack.push(stateSnapshot());historyApply(redoStack.pop(),'다시 실행했습니다');return true}
function refreshHistory(){
 $('undoBtn').disabled=!undoStack.length&&!(mode==='lasso'&&lassoSegments.length);$('redoBtn').disabled=!redoStack.length;
 exprRedoFloor=Math.min(exprRedoFloor,redoStack.length);
 $('exprUndo').disabled=!exprCanUndo();$('exprRedo').disabled=!exprCanRedo();
}
function remember(){pendingHistory=null;const snap=stateSnapshot();if(snap===lastHistoryJSON||undoStack[undoStack.length-1]===snap)return;if(!lastHistoryJSON)lastHistoryJSON=snap;pushHistory(snap);refreshHistory();lastHistoryJSON=''}
// E4: 막대·고르는 칸은 누르거나 초점이 갈 때 그때 모습을 들고만 있다가, 값이 실제로 바뀐 첫 순간에 기록에 넣는다.
// (만지기만 하고 값을 안 바꾸면 되돌리기 칸이 생기지 않는다)
let pendingHistory=null;
function rememberOnChange(el){
 pendingHistory={snap:stateSnapshot(),el};
}
function commitPendingHistory(){
 if(!pendingHistory)return;
 const {snap}=pendingHistory;
 pendingHistory=null;
 if(undoStack[undoStack.length-1]===snap)return;
 pushHistory(snap);
 lastHistoryJSON='';
 refreshHistory();
}
document.addEventListener('input',commitPendingHistory,true);
document.addEventListener('change',commitPendingHistory,true);
document.addEventListener('focusout',e=>{if(pendingHistory?.el===e.target)pendingHistory=null},true);
// 판이 다르면 먼저 그림을 바꿔 끼운 뒤(비동기) 나머지를 적용한다. 그동안 되돌리기는 잠근다.
function historyApply(snap,label){const d=JSON.parse(snap);
 if(d.img!=null&&d.img!==imageVersion&&imageVersions.has(d.img)){historyBusy=true;if(d.layers)applyLayerHistory(d.layers);replaceImage(imageVersions.get(d.img),d.img).then(()=>{historyApplyState(d);if(label)setStatus(`${label} · 그림 ${sourceSize.w}×${sourceSize.h}`)}).catch(e=>showNotice('되돌리기','그림을 되돌리지 못했습니다.'+why(e))).finally(()=>{historyBusy=false;refreshHistory()});return}
 historyApplyState(d)}
function historyApplyState(d){pendingHistory=null;if(d.face)applyFaceHistory(d.face);if(d.mat)restoreMaterials(d.mat);zones=d.zones.slice(0,LIMIT).map(sanitize);normalizeBaseOrder();baseClipEnabled=!!d.base?.clip;baseBackgroundExclude=d.base?.exclude!==false;baseEdge=clamp(d.base?.edge??1,0,8);lastBaseSignature='';selected=d.selected;if(!getSelected())selected=zones[0]?.id||null;if(d.ambient){Object.assign(ambient,d.ambient);$('ambientOn').checked=ambient.enabled;for(const [k,id] of [['breath','ambientBreath'],['sway','ambientSway'],['light','ambientLight']])$(id).value=ambient[k];updateAmbientLabels();paintFaceOptions()}if(d.mask){$('maskColorInput').value=d.mask.color;$('maskOpacityInput').value=d.mask.opacity;$('maskOpacityValue').textContent=d.mask.opacity+'%'}markMask();updateUI();refreshBaseUI();scheduleSave();refreshHistory();leaveFacePlaceMode();if(d.layers&&layersDiffer(d.layers)){applyLayerHistory(d.layers);recomposeLayers().then(paintLayers)}}
$('undoBtn').onclick=()=>{if(mode==='lasso'&&lassoSegments.length){$('lassoUndo').click();return}clearSelectionDrafts();if(historyUndo())setStatus('실행 취소했습니다.')};
$('redoBtn').onclick=()=>{clearSelectionDrafts();if(historyRedo())setStatus('다시 실행했습니다.')};
function recalcPolygon(z){let x0=1,y0=1,x1=0,y1=0;for(const p of z.polygon){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])}z.x=(x0+x1)/2;z.y=(y0+y1)/2;z.rx=Math.max(.009,(x1-x0)/2);z.ry=Math.max(.009,(y1-y0)/2)}
function getBase(){return zones.find(z=>z.isBase)||null}
function normalizeBaseOrder(){let seen=false;for(const z of zones){if(z.isBase){if(seen)z.isBase=false;else seen=true}}zones.sort((a,b)=>Number(!!b.isBase)-Number(!!a.isBase));}
function getSelected(){return zones.find(z=>z.id===selected)||null}
function radiusXY(r){const m=Math.min(renderWidth,renderHeight);return [r*m/renderWidth,r*m/renderHeight]}
function recalcBounds(z){if(z.kind!=='brush'||!z.strokes.length)return;let x0=1,y0=1,x1=0,y1=0;for(const st of z.strokes){const [rx,ry]=radiusXY(st.r);for(const p of st.points){x0=Math.min(x0,p[0]-rx);y0=Math.min(y0,p[1]-ry);x1=Math.max(x1,p[0]+rx);y1=Math.max(y1,p[1]+ry)}}z.x=(x0+x1)/2;z.y=(y0+y1)/2;z.rx=Math.max(.009,(x1-x0)/2);z.ry=Math.max(.009,(y1-y0)/2)}
function markMask(){maskDirty=true}
// 3-I: 몸체 지정은 '완장'(1. 영역의 버튼), 움직일 대상(이미지 전체/몸체)은 '3. 움직이기 ▸ 전체 움직임'에서 고른다. 대상 = 기존 '배경 제외' 값.
function refreshBaseUI(){
 const z=getBase(),sel=getSelected(),bodyOn=!!z&&baseBackgroundExclude,on=$('ambientOn').checked;
 $('markBaseBtn').textContent=sel?.isBase?'몸체 지정 해제':'이 영역을 몸체로 지정';
 $('baseHint').textContent=sel?.isBase?'':z?`지금 몸체: ${z.name}`:'몸체가 없습니다(그림 전체가 움직입니다).';
 $('baseClipRow').hidden=!sel?.isBase;$('baseClipInput').checked=baseClipEnabled;
 for(const r of document.querySelectorAll('input[name="bodyTarget"]')){r.checked=(r.value==='body')===bodyOn;if(r.value==='body'){r.disabled=!z;r.parentElement.classList.toggle('dimOff',!z)}}
 $('bodyTargetHint').hidden=!!z;$('baseEdgeRow').hidden=!bodyOn;
 for(const id of ['bodyTarget','baseEdgeRow','ambientFx'])$(id).classList.toggle('dimOff',!on);
 $('baseEdgeInput').value=baseEdge;$('baseEdgeVal').textContent=String(baseEdge);
 $('bodyState').textContent=!on?'꺼짐':bodyOn?`몸체: ${z.name}`:'그림 전체';
}
$('markBaseBtn').onclick=()=>{
 const z=getSelected();if(!z)return;remember();
 if(z.isBase){z.isBase=false;baseClipEnabled=false;}else{
   for(const v of zones)v.isBase=false;
   z.isBase=true;baseBackgroundExclude=true;// 완장을 채우면 움직일 대상도 몸체로. 0-2: 경계 부드러움·바깥 확장 값을 덮어쓰지 않는다
 }
 normalizeBaseOrder();lastBaseSignature='';markMask();updateUI();scheduleSave();
 setStatus(z.isBase?'몸체로 지정했습니다. 이제 몸체만 움직이고 배경은 고정됩니다.':'몸체 지정을 해제했습니다.');
};
$('baseClipInput').onchange=e=>{remember();baseClipEnabled=e.target.checked;markMask();scheduleSave();setStatus(baseClipEnabled?'자동 크롭을 적용했습니다. 원본 마스크는 유지됩니다.':'자동 크롭을 해제해 원본 영역을 복원했습니다.')};
for(const r of document.querySelectorAll('input[name="bodyTarget"]'))r.onchange=()=>{if(!r.checked)return;remember();baseBackgroundExclude=r.value==='body';markMask();scheduleSave();refreshBaseUI();setStatus(baseBackgroundExclude?'몸체만 움직이고 배경은 고정됩니다.':'배경까지 그림 전체가 움직입니다.')};
$('baseEdgeInput').oninput=e=>{baseEdge=Number(e.target.value);$('baseEdgeVal').textContent=String(baseEdge);markMask();scheduleSave()};
function updateValues(){const z=getSelected();if(!z)return;$('zoneList').replaceChildren(...zones.map(zoneItem));for(const {key,ui} of ZONE_UI)if(ui.output)$(ui.output).textContent=(ui.fmt||String)(z[key]);updateQuickMotion(z);paintFaceRows(z);for(const d of document.querySelectorAll('.dirDial'))d.paint?.();refreshChangedMarks()}
// 2-F: 영역 목록. PC는 세로 목록(이름 + 켜진 효과 이름표 + 잠금), 폰은 가로 이름표(CSS). 몸체는 늘 맨 앞.
function zoneTags(z){const t=[],pc=v=>`${Math.round(v)}%`;
 if(z.isBase)t.push(['몸체','움직일 몸체']);
 if(z.layer)t.push([z.layer,`소속 레이어 ‘${z.layer}’: 이 레이어가 보일 때만 움직이고 터치됩니다`+(zoneOff(z)&&!z.hidden?' · 지금은 가려지거나 꺼져 쉬는 중':'')]);
 if(z.tailCutout)t.push(['채움','빈자리 채우기']);
 if(z.auto)t.push(['자동',`자동으로 움직이기 · 속도 ${Number(z.autoSpeed).toFixed(1)}`]);
 if(z.windStrength>0)t.push(['바람',`바람 강도 ${pc(z.windStrength)}`]);
 if(z.flow>0)t.push(['흐름',`흐름 ${z.flow}`]);
 if(z.breath>8||z.preset==='breathing')t.push(['호흡',`호흡 ${z.breath}`]);// 기본값(8) 이하의 약한 호흡은 모든 영역에 있어 표시하지 않는다
 if(z.wave>0)t.push(['물결',`물결 ${z.wave}`]);
 if(z.twist>0)t.push(['비틀림',`비틀림 ${z.twist}`]);
 if(z.ripple>0)t.push(['파동',`터치 파동 ${z.ripple}`]);
 if(!z.isBase&&z.strength>0&&z.pull>0&&z.pull!==50)t.push(['당김',`잡아당김 ${pc(z.pull)} · 반응 세기 ${z.strength}`]);
 return t}
function zoneItem(item){const b=document.createElement('button');b.type='button';b.className='chip zoneItem'+(item.id===selected?' active':'')+(item.isBase?' baseChip':'')+(item.hidden?' zoneHidden':zoneOff(item)?' zoneResting':'');b.setAttribute('role','option');b.setAttribute('aria-selected',String(item.id===selected));
 const name=document.createElement('span');name.className='zoneName';name.textContent=item.name;if(item.isBase){const star=document.createElement('span');star.className='baseMark';star.textContent='★ ';star.setAttribute('aria-label','몸체');name.prepend(star)}
 const tags=document.createElement('span');tags.className='zoneTags';const list=zoneTags(item);for(const [label,tip] of list){const s=document.createElement('span');s.className='zoneTag';s.textContent=label;s.title=tip;tags.append(s)}
 b.title=[item.name,...list.map(t=>t[1]),...(item.locked?['잠금']:[])].join('\n');
 b.append(name,tags);if(!item.isBase){const eye=document.createElement('span');eye.className='zoneEye';eye.setAttribute('role','button');eye.title=item.hidden?'보이기':'숨기기';eye.setAttribute('aria-label',`${item.name} ${eye.title}`);eye.textContent=item.hidden?'◌':'●';eye.onclick=e=>{e.stopPropagation();toggleZoneHidden(item)};eye.onpointerdown=e=>e.stopPropagation();b.append(eye)}if(item.locked){const lock=document.createElementNS('http://www.w3.org/2000/svg','svg');lock.setAttribute('class','ic zoneLock');lock.setAttribute('aria-label','잠금');const u=document.createElementNS('http://www.w3.org/2000/svg','use');u.setAttribute('href','#i-lock');lock.append(u);b.append(lock)}
 b.onclick=()=>{clearSelectionDrafts();selected=item.id;updateUI()};b.oncontextmenu=e=>{e.preventDefault();clearTimeout(pressTimer);selected=item.id;updateUI();showZoneMenu(item)};let pressTimer=null;b.addEventListener('pointerdown',()=>{clearTimeout(pressTimer);pressTimer=setTimeout(()=>{selected=item.id;updateUI();showZoneMenu(item)},620)});for(const ev of ['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,()=>clearTimeout(pressTimer));return b}
// 메뉴 개편 ①(12-19): 예전 '3. 몸체 움직이기'는 '1. 영역' 맨 위 '전체 움직임' 칸이 됐다. 영역을 고르지 않고 이 칸을 고르면
// '3. 움직이기'에 전체 움직임(숨쉬기·흔들림·대상) 설정이 보인다. 계산(셰이더 ambient)과 저장 값은 그대로다.
let allPicked=true,lastZoneId=null;
function pickAll(){clearSelectionDrafts();if(selected)lastZoneId=selected;selected=null;allPicked=true;updateUI()}
$('allZoneItem').onclick=pickAll;
for(const r of document.querySelectorAll('input[name="motionTarget"]'))r.onchange=()=>{if(!r.checked)return;if(r.value==='all'){pickAll();return}const z=zones.find(v=>v.id===lastZoneId)||zones[0];if(z){clearSelectionDrafts();selected=z.id}updateUI()};
function paintMotionTarget(z,all){
 $('allZoneItem').classList.toggle('active',all);$('allZoneItem').setAttribute('aria-pressed',String(all));
 const last=z||zones.find(v=>v.id===lastZoneId)||zones[0];$('motionTargetZone').textContent=last?last.name:'영역';
 for(const r of document.querySelectorAll('input[name="motionTarget"]')){r.checked=r.value==='all'?all:!!z;if(r.value==='zone'){r.disabled=!zones.length;r.parentElement.classList.toggle('dimOff',!zones.length)}}
}
function updateUI(){const z=getSelected(),base=getBase();if(z){allPicked=false;lastZoneId=z.id}const all=!z&&allPicked;$('zoneCount').textContent=`${zones.length}개`;$('zoneList').replaceChildren(...zones.map(zoneItem));$('zoneList').hidden=!zones.length;
 refreshBaseUI();paintMotionTarget(z,all);$('partsName').textContent=z?z.name:all?'전체 움직임':'';$('ambientPanel').hidden=!all;
 $('noZone').hidden=!!z||all&&zones.length>0;$('editFields').hidden=$('zoneDetail').hidden=$('motionFields').hidden=!z;$('noZoneMotion').hidden=!!z||all;refreshBaseUI();if(!z)return;paintZoneLayerRow(z);for(const {key,ui} of ZONE_UI){const node=$(ui.input),val=ui.toInput?ui.toInput(z[key]):z[key];if(ui.check)node.checked=val;else node.value=val}updateValues()}
// 0-2: prompt() 대신 앱 자체 메뉴
let zoneMenuTarget=null;
function showZoneMenu(z){if(!z||$('zoneMenuDialog').open)return;zoneMenuTarget=z.id;$('zoneMenuTitle').textContent=`‘${z.name}’ 영역`;$('zoneMenuLock').textContent=z.locked?'잠금 해제':'잠금';$('zoneMenuPaste').disabled=!motionClip();paintZoneMenuOrder(z);$('zoneMenuDialog').showModal()}
function zoneMenuAction(action){const z=zones.find(a=>a.id===zoneMenuTarget);$('zoneMenuDialog').close();zoneMenuTarget=null;if(!z)return;selected=z.id;if(action==='duplicate')duplicateZone();else if(action==='delete')deleteZone();else if(action==='lock'){remember();z.locked=!z.locked;updateUI();scheduleSave()}}
$('zoneMenuDuplicate').onclick=()=>zoneMenuAction('duplicate');$('zoneMenuDelete').onclick=()=>zoneMenuAction('delete');$('zoneMenuLock').onclick=()=>zoneMenuAction('lock');
$('effects').open=false;
$('clearExtraPivotsBtn').onclick=async()=>{const z=getSelected();if(!z||z.locked||!z.extraPivots?.length)return;if(!await askConfirm({title:'추가 축 삭제',message:`‘${z.name}’ 영역에 놓은 추가 축 ${z.extraPivots.length}개를 모두 지울까요?`,ok:'추가 축 삭제'}))return;remember();z.extraPivots=[];updateUI();scheduleSave();setStatus('추가 축을 삭제했습니다.')};


// 3-M: 축·가이드 선은 화면을 바꾸지 않고 그 자리에서 지정한다. 같은 버튼을 다시 누르면 하던 도구로 돌아간다.
for(const [id,m] of [['pivotMode','pivot'],['extraPivotMode','extraPivot'],['spineMode','spine']])$(id).onclick=()=>setMode(mode===m&&!touchPreview?placeReturn:m);
$('panMode').onclick=()=>setMode('pan');
$('brushMode').onclick=()=>setMode('brush');$('eraseMode').onclick=()=>setMode('erase');$('wandMode').onclick=()=>setMode('wand');$('lassoMode').onclick=()=>setMode('lasso');$('ellipseMode').onclick=()=>setMode('ellipse');$('editMode').onclick=()=>setMode('edit');$('showZones').onchange=()=>{};
$('brushInput').oninput=e=>{brushSize=Number(e.target.value);$('brushValue').textContent=brushSize+'%'};$('toleranceInput').oninput=e=>$('toleranceValue').textContent=e.target.value;$('magnetInput').oninput=e=>$('magnetValue').textContent=e.target.value+'%';
for(const {key,ui} of ZONE_UI){const id=ui.input,conv=ui.fromInput||(ui.check?x=>x:Number);$(id).addEventListener(ui.event||'input',e=>{const z=getSelected();if(!z)return;const value=conv(ui.check?e.target.checked:e.target.value);if(z[key]===value)return;z[key]=value;if(ui.mask)markMask();if(key==='name')updateUI();else updateValues();scheduleSave();if(!ui.noPreview)previewMotion()})}
// 축을 켰는데 축 자리가 영역 밖이면(옛 파일·샘플의 붓·올가미 영역은 그림 한가운데였다) 영역 안 가운데로 옮긴다
$('pivotEnabledInput').addEventListener('input',e=>{const z=getSelected();if(!z||!e.target.checked)return;const b=zoneBits(z),i=clamp(Math.floor(z.pivotY*TILE),0,TILE-1)*TILE+clamp(Math.floor(z.pivotX*TILE),0,TILE-1);if(b[i])return;const c=bitsCentroid(b);if(!c)return;[z.pivotX,z.pivotY]=nearestInBits(b,c[0],c[1]);scheduleSave()});
for(const {ui} of ZONE_UI){const e=$(ui.input);e.addEventListener('pointerdown',ev=>{if(getSelected())rememberOnChange(ev.currentTarget)},{passive:true});e.addEventListener('focus',ev=>{if(getSelected())rememberOnChange(ev.currentTarget)})}
async function deleteZone(){const z=getSelected();if(!z)return;if(!await askConfirm({title:'영역 삭제',message:`‘${z.name}’ 영역과 그 움직임 설정을 지울까요? 실행 취소로 되돌릴 수 있습니다.`,ok:'영역 삭제'}))return;if(!zones.includes(z))return;remember();zones=zones.filter(a=>a.id!==z.id);if(z.isBase){baseClipEnabled=false;lastBaseSignature=''}selected=zones[0]?.id||null;updateUI();markMask();scheduleSave()}
$('toolDeleteBtn').onclick=()=>{if(!getSelected()){setStatus('지울 영역을 먼저 선택해 주세요.');return}deleteZone()};$('toolDuplicateBtn').onclick=()=>{if(!getSelected()){setStatus('복제할 영역을 먼저 선택해 주세요.');return}duplicateZone()};function duplicateZone(){const z=getSelected();if(!z)return;if(zones.length>=LIMIT){setStatus('영역 개수 제한입니다.');return}remember();const copy=structuredClone(clean(z));copy.tailCutout=false;copy.isBase=false;copy.id=newId();copy.name=z.name+' 복사';copy.x=clamp(copy.x+.03,0,1);copy.y=clamp(copy.y+.03,0,1);if(copy.pivotX!=null)copy.pivotX=clamp(copy.pivotX+.03,0,1);if(copy.pivotY!=null)copy.pivotY=clamp(copy.pivotY+.03,0,1);if(Array.isArray(copy.spine))copy.spine.forEach(p=>{p[0]=clamp(p[0]+.03,0,1);p[1]=clamp(p[1]+.03,0,1)});if(Array.isArray(copy.extraPivots))copy.extraPivots.forEach(p=>{p[0]=clamp(p[0]+.03,0,1);p[1]=clamp(p[1]+.03,0,1)});if(copy.kind==='brush')copy.strokes.forEach(st=>st.points.forEach(p=>{p[0]=clamp(p[0]+.03,0,1);p[1]=clamp(p[1]+.03,0,1)}));if(copy.kind==='polygon')copy.polygon.forEach(p=>{p[0]=clamp(p[0]+.03,0,1);p[1]=clamp(p[1]+.03,0,1)});const zz=sanitize(copy,zones.length);if(zz.kind==='raster'){rasterize(zz);recalcRaster(zz)}zones.push(zz);selected=zz.id;markMask();updateUI();scheduleSave();setMode('edit')}
// 선택 방식(1-A): 교체(값 new) = 선택한 영역의 모양을 바꿈(움직임 설정은 유지), 더하기, 빼기. 선택한 영역이 없으면 새 영역.
// 3-M: 새 영역 이름은 도구와 상관없이 '영역 N'(겹치지 않는 번호)
function nextZoneName(){const names=new Set(zones.map(z=>z.name));let n=zones.length+1;while(names.has(`영역 ${n}`))n++;return `영역 ${n}`}
function selectOp(){return document.querySelector('input[name="selectOp"]:checked')?.value||'new'}
function setSelectOp(op){const r=document.querySelector(`input[name="selectOp"][value="${op}"]`);if(r)r.checked=true}
function editableSelected(){const z=getSelected();return z&&!z.locked?z:null}
// 도형 추가(타원·사각형). shape = {kind:'ellipse',x,y,rx,ry} 또는 {kind:'polygon',polygon:[[x,y],...]}(사각형은 꼭짓점 4개)
function addShape(shape){
 const z=editableSelected(),op=selectOp();
 if(z&&op==='new'){// 모양만 바꾸고 움직임 설정은 유지. 도형 모양 그대로 둬서 나중에 손잡이로 다듬을 수 있게 한다
  remember();
  if(shape.kind==='ellipse')Object.assign(z,{kind:'ellipse',x:shape.x,y:shape.y,rx:shape.rx,ry:shape.ry,rot:0,scale:1,baseX:shape.x,baseY:shape.y,runs:[],strokes:[],polygon:[]});
  else{Object.assign(z,{kind:'polygon',polygon:shape.polygon.map(p=>p.slice()),rot:0,scale:1,runs:[],strokes:[]});recalcPolygon(z);z.baseX=z.x;z.baseY=z.y}
  markMask();updateUI();scheduleSave();return true}
 if(z||op==='subtract'){const temp=sanitize(shape,zones.length);return applySelectionBits(rasterize(temp))}
 if(zones.length>=LIMIT){setStatus(`영역 최대 ${LIMIT}개`);return false}
 remember();const n=sanitize({...newZoneDefaults(),id:newId(),name:nextZoneName(),...shape},zones.length);zones.push(n);selected=n.id;noteNewZone(n);markMask();updateUI();scheduleSave();return true}
function addEllipse(x,y,rx=.12,ry=.12){return addShape({kind:'ellipse',x,y,rx,ry})}
function bitsToRuns(bits){const runs=[];let i=0;while(i<bits.length){if(!bits[i]){i++;continue}let st=i;while(i<bits.length&&bits[i])i++;runs.push([st,i-st])}return runs}
function runsToBits(runs){const bits=new Uint8Array(TILE*TILE);for(const [st,len] of runs||[])bits.fill(1,clamp(st,0,bits.length),clamp(st+len,0,bits.length));return bits}
function rawMaskCanvas(z){const c=document.createElement('canvas');c.width=c.height=TILE;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='white';g.strokeStyle='white';if(z.kind==='ellipse'){g.beginPath();g.ellipse(z.x*TILE,z.y*TILE,Math.max(1,z.rx*TILE),Math.max(1,z.ry*TILE),z.rot||0,0,2*Math.PI);g.fill()}else if(z.kind==='brush'){for(const st of z.strokes)strokePath(g,st,TILE,TILE)}else if(z.kind==='polygon'){if(z.polygon.length){g.beginPath();g.moveTo(z.polygon[0][0]*TILE,z.polygon[0][1]*TILE);for(const p of z.polygon.slice(1))g.lineTo(p[0]*TILE,p[1]*TILE);g.closePath();g.fill()}}else if(z.kind==='raster'){const a=g.createImageData(TILE,TILE);const bits=runsToBits(z.runs);for(let i=0;i<bits.length;i++)if(bits[i]){let j=i*4;a.data[j]=a.data[j+1]=a.data[j+2]=a.data[j+3]=255}const raw=document.createElement('canvas');raw.width=raw.height=TILE;raw.getContext('2d').putImageData(a,0,0);g.save();g.translate(z.x*TILE,z.y*TILE);g.rotate(z.rot||0);g.scale(z.scale||1,z.scale||1);g.translate(-(z.baseX??z.x)*TILE,-(z.baseY??z.y)*TILE);g.drawImage(raw,0,0);g.restore() }return c}
function rasterize(z){if(z.kind==='raster'){if(Math.abs((z.x||0)-(z.baseX??z.x))>1e-7||Math.abs((z.y||0)-(z.baseY??z.y))>1e-7||Math.abs((z.scale||1)-1)>1e-7||Math.abs(z.rot||0)>1e-7){const c=rawMaskCanvas(z),a=c.getContext('2d').getImageData(0,0,TILE,TILE).data,bits=new Uint8Array(TILE*TILE);for(let i=0;i<bits.length;i++)bits[i]=a[i*4+3]>100?1:0;z.runs=bitsToRuns(bits);z.baseX=z.x;z.baseY=z.y;z.scale=1;z.rot=0;recalcRaster(z)}return runsToBits(z.runs)}const c=rawMaskCanvas(z),a=c.getContext('2d').getImageData(0,0,TILE,TILE).data,bits=new Uint8Array(TILE*TILE);for(let i=0;i<bits.length;i++)bits[i]=a[i*4+3]>100?1:0;z.kind='raster';z.runs=bitsToRuns(bits);z.strokes=[];z.polygon=[];z.baseX=z.x;z.baseY=z.y;z.scale=1;z.rot=0;return bits}
function paintBits(bits,points,r,subtract){const c=document.createElement('canvas');c.width=c.height=TILE;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='white';g.strokeStyle='white';strokePath(g,{points,r},TILE,TILE);const a=g.getImageData(0,0,TILE,TILE).data;for(let i=0;i<bits.length;i++)if(a[i*4+3]>75)bits[i]=subtract?0:1}
function recalcRaster(z){const bits=runsToBits(z.runs);let minX=TILE,minY=TILE,maxX=0,maxY=0,hit=false;for(let i=0;i<bits.length;i++)if(bits[i]){const x=i%TILE,y=(i/TILE)|0;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);hit=true}if(hit){z.x=(minX+maxX)/(2*TILE);z.y=(minY+maxY)/(2*TILE);z.rx=Math.max(.009,(maxX-minX)/(2*TILE));z.ry=Math.max(.009,(maxY-minY)/(2*TILE));z.baseX=z.x;z.baseY=z.y;z.rot=0;z.scale=1}}
function addBrush(points,r){const sel=getSelected(),append=sel&&!sel.locked;// 붓은 선택 방식과 무관하게 선택한 영역에 더한다(빼기는 지우개)
if(!append&&zones.length>=LIMIT){setStatus(`영역은 최대 ${LIMIT}개까지입니다.`);return}remember();if(append){{const bits=rasterize(sel);paintBits(bits,points,r,false);sel.runs=bitsToRuns(bits);recalcRaster(sel)}}else{const z=sanitize({...newZoneDefaults(),id:newId(),name:nextZoneName(),kind:'brush',strokes:[{points,r}]},zones.length);zones.push(z);selected=z.id;noteNewZone(z)}markMask();updateUI();scheduleSave()}
function eraseBrush(points,r){const z=getSelected();if(!z){setStatus('먼저 지울 영역을 선택해 주세요.');return}if(z.locked){setStatus('잠긴 영역은 편집할 수 없습니다.');return}remember();const bits=rasterize(z);paintBits(bits,points,r,true);z.runs=bitsToRuns(bits);recalcRaster(z);markMask();updateUI();scheduleSave()}
function applySelectionBits(bits){const name=nextZoneName();
 const z=editableSelected(),op=selectOp();
 if(z){
  let result;
  if(op==='new')result=bits;
  else{result=rasterize(z);for(let i=0;i<bits.length;i++)if(bits[i])result[i]=op==='subtract'?0:1;}
  if(!result.some(Boolean)){setStatus(op==='subtract'?'모두 빼면 영역이 비게 됩니다. 영역을 지우려면 영역 메뉴의 삭제를 쓰세요.':'선택된 부분이 없습니다.');return false}
  remember();
  Object.assign(z,{kind:'raster',runs:bitsToRuns(result),strokes:[],polygon:[]});recalcRaster(z);
 }else{
  if(op==='subtract'){setStatus('뺄 영역을 먼저 선택해 주세요.');return false}
  if(zones.length>=LIMIT){setStatus('영역 개수 제한입니다.');return false}
  remember();const n=sanitize({...newZoneDefaults(),id:newId(),kind:'raster',name,x:.5,y:.5,rx:.25,ry:.25,runs:bitsToRuns(bits)},zones.length);recalcRaster(n);zones.push(n);selected=n.id;noteNewZone(n);
 }
 markMask();updateUI();scheduleSave();return true}
// A-8: 숫자는 평소 항목 글자색, 기준값과 다를 때만 강조색(내가 뭘 바꿨는지 보이게). 기준값은 여기 한 곳에서 정한다.
// 영역 값 = 그 영역의 프리셋 값(직접 설정이면 속성표 기본값), 몸체 = 기본값, 그 밖의 막대 = HTML에 적힌 처음 값. 표정 창은 face-dialog.js(그 표정의 프리셋 값).
let zoneDefaultsCache=null;
function zoneBaseline(z,key){
 zoneDefaultsCache??=sanitize({},0);
 const t={...zoneDefaultsCache};
 if(Object.hasOwn(MOTION_PRESETS,z.preset))applyMotionPreset(t,z.preset);
 return t[key];
}
function valueBaseline(input){
 const link=QUICK_LINKS.find(([id])=>id===input.id);
 if(link)return valueBaseline($(link[1]));
 const f=ZONE_UI.find(f=>f.ui.input===input.id);
 if(f){
  const z=getSelected();
  if(!z)return null;
  const b=zoneBaseline(z,f.key);
  return f.ui.toInput?f.ui.toInput(b):b;
 }
 const amb={ambientBreath:'breath',ambientSway:'sway',ambientLight:'light',ambientFaceAmt:'faceAmt'}[input.id];
 if(amb)return AMBIENT_DEFAULT[amb];
 return input.defaultValue;
}
function sameNumber(a,b){return Math.abs(Number(a)-Number(b))<1e-6}
function markOutput(out){
 if(out.closest('.exprSlider'))return;
 const input=out.closest('.field')?.querySelector('input[type=range]');
 if(!input)return;
 const base=valueBaseline(input);
 out.classList.toggle('changed',base!=null&&!sameNumber(input.value,base));
}
function refreshChangedMarks(){for(const o of document.querySelectorAll('output'))markOutput(o)}
document.addEventListener('input',e=>{const o=e.target.closest?.('.field')?.querySelector('output');if(o)markOutput(o)});
// H-1: 움직임 설정 복사·붙여넣기(영역 메뉴). 모양·위치·이름·몸체 여부·잠금·빈자리 채우기·축 위치·가이드 선·소속 레이어를 뺀 움직임 값 전부(부위·크기 단계 포함).
// 프로젝트를 넘어 붙일 수 있게 브라우저에 둔다. 붙여넣기는 되돌리기 지점 하나.
const MOTION_COPY_SKIP=new Set(['id','name','kind','x','y','rx','ry','rot','scale','baseX','baseY','strokes','polygon','runs','isBase','locked','tailCutout','pivotX','pivotY','extraPivots','spine','layer','layerOpen']);
function motionClip(){try{return JSON.parse(localStorage.getItem('motionpad-motion-clip')||'null')}catch(_){return null}}
$('zoneMenuCopy').onclick=()=>{
 const z=zones.find(a=>a.id===zoneMenuTarget);$('zoneMenuDialog').close();if(!z)return;
 const c=Object.fromEntries(Object.entries(clean(z)).filter(([k])=>!MOTION_COPY_SKIP.has(k)));
 try{localStorage.setItem('motionpad-motion-clip',JSON.stringify(c));setStatus(`‘${z.name}’의 움직임을 복사했습니다. 다른 영역의 메뉴에서 ‘움직임 붙여넣기’.`)}catch(_){setStatus('이 브라우저에서는 복사해 둘 수 없습니다.')}
};
$('zoneMenuPaste').onclick=()=>{
 const z=zones.find(a=>a.id===zoneMenuTarget),c=motionClip();$('zoneMenuDialog').close();if(!z||!c)return;
 remember();
 const fixed=sanitize({...clean(z),...c},zones.indexOf(z));
 for(const k of Object.keys(c))if(!MOTION_COPY_SKIP.has(k))z[k]=fixed[k];
 selected=z.id;markMask();updateUI();scheduleSave();previewMotion();
 setStatus(`‘${z.name}’에 움직임을 붙여 넣었습니다.`);
};
// H-2: 조절 막대 숫자를 누르면 그 자리에서 입력 칸(Enter·바깥 누르기 = 확정, Esc = 취소, 범위를 넘으면 끝 값으로).
// 두 번 누르면(더블 클릭·더블 탭) 기준값으로(A-8 valueBaseline). 값은 그 막대의 input 이벤트로 넣어 지금 길(되돌리기·자동 저장)을 그대로 탄다.
// 숫자는 화면에 보이는 단위로 받는다(예: 바람 세기는 %), 표시 함수로 배율을 재서 막대 값으로 바꾼다.
function outputRange(out){return out.closest('.field')?.querySelector('input[type=range]')||null}
function displayScale(input){
 const f=ZONE_UI.find(f=>f.ui.input===input.id)?.ui.fmt;
 if(!f)return 1;
 const k=parseFloat(String(f(10000)).replace(/[^0-9.\-]/g,''))/10000;
 return Number.isFinite(k)&&k>0?k:1;
}
function setRangeValue(input,raw){
 const min=Number(input.min||0),max=Number(input.max||100),step=Number(input.step)||1;
 const v=clamp(Math.round(raw/step)*step,min,max);
 rememberOnChange(input);
 input.value=String(+v.toFixed(4));
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.dispatchEvent(new Event('change',{bubbles:true}));
}
function editOutput(out){
 const input=outputRange(out);
 if(!input||input.disabled||out.dataset.editing)return;
 const k=displayScale(input),shown=parseFloat(out.textContent.replace(/[^0-9.\-]/g,''));
 const box=document.createElement('input');
 box.type='text';box.inputMode='decimal';box.className='numEdit';box.setAttribute('aria-label',(out.closest('.field')?.querySelector('label')?.textContent||'값')+' 직접 입력');
 box.value=Number.isFinite(shown)?String(shown):String(Number(input.value)*k);
 out.dataset.editing='1';out.hidden=true;out.after(box);box.focus();box.select();
 let done=false;
 const finish=ok=>{
  if(done)return;done=true;
  const n=parseFloat(box.value.replace(',','.'));
  box.remove();out.hidden=false;delete out.dataset.editing;
  if(ok&&Number.isFinite(n))setRangeValue(input,n/k);
 };
 box.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();finish(true)}else if(e.key==='Escape'){e.preventDefault();finish(false)}};
 box.onblur=()=>finish(true);
}
{let lastOut=null,lastAt=0,timer=0;
 document.addEventListener('click',e=>{
  const out=e.target.closest?.('.field output');
  if(!out||!outputRange(out))return;
  const now=performance.now();
  if(out===lastOut&&now-lastAt<350){// 두 번 누름 → 기준값
   clearTimeout(timer);lastOut=null;
   const input=outputRange(out),base=valueBaseline(input);
   if(base!=null&&base!==''&&!input.disabled){setRangeValue(input,Number(base));setStatus('기준값으로 돌렸습니다.')}
   return;
  }
  lastOut=out;lastAt=now;clearTimeout(timer);
  timer=setTimeout(()=>editOutput(out),260);
 });
}
// H-3: 숨기기·순서. 순서의 뜻: 뒤가 위(겹친 곳에서 뒤 영역이 터치를 먼저 받고, 빈자리 채우기 영역은 뒤가 위에 그려진다). 몸체는 늘 맨 앞이라 못 옮긴다.
// 순서를 바꾸면 영역 번호로 넘기던 것(맞은 자리 빨개짐 u_hitMark)이 어긋나므로 떠 있던 자국을 지우고 마스크를 다시 만든다.
function toggleZoneHidden(z){
 if(!z||z.isBase)return;
 remember();z.hidden=!z.hidden;z.motionX=z.motionY=z.motionScale=0;
 markMask();updateUI();scheduleSave();
 setStatus(z.hidden?`‘${z.name}’을(를) 숨겼습니다. 움직이지 않고 터치에도 안 잡힙니다.`:`‘${z.name}’을(를) 다시 보이게 했습니다.`);
}
function moveZone(z,step){
 const i=zones.indexOf(z),j=i+step;
 if(!z||z.isBase||j<0||j>=zones.length||zones[j].isBase)return;
 remember();
 [zones[i],zones[j]]=[zones[j],zones[i]];
 hitSpots=[];hitCracks=[];
 markMask();updateUI();scheduleSave();
 setStatus(step>0?`‘${z.name}’을(를) 위로 올렸습니다(뒤가 위).`:`‘${z.name}’을(를) 아래로 내렸습니다.`);
}
function paintZoneMenuOrder(z){
 const i=zones.indexOf(z);
 $('zoneMenuHide').textContent=z.hidden?'보이기':'숨기기';$('zoneMenuHide').disabled=!!z.isBase;
 $('zoneMenuUp').disabled=z.isBase||i>=zones.length-1;
 $('zoneMenuDown').disabled=z.isBase||i<=0||zones[i-1].isBase;
}
for(const [id,fn] of [['zoneMenuHide',z=>toggleZoneHidden(z)],['zoneMenuUp',z=>moveZone(z,1)],['zoneMenuDown',z=>moveZone(z,-1)]])$(id).onclick=()=>{const z=zones.find(a=>a.id===zoneMenuTarget);$('zoneMenuDialog').close();if(z)fn(z)};
// 새 영역은 '빈자리 채우기'를 켠 채로 만든다(한 그림에 4개까지라 넘치면 끈 채로). 크게 움직이거나 돌 때 뒤 빈자리가 자연스럽다.
function newZoneDefaults(){return {tailCutout:tailCutoutZones().length<TAIL_MAX}}
// 새 영역을 만든 직후 한 번: ① 그림 절반 넘게 덮거나 다른 영역을 품는 큰 영역은 빈자리 채우기를 켜지 않는다(4칸을 아끼고, 위에 쌓을 작은 영역이 쓰게).
// ② 다른 영역을 통째로 품으면 그 영역들 아래로 넣는다(뒤가 위: 작은 영역이 계속 터치를 받는다). ③ 4칸이 다 차서 꺼진 채 만들었으면 알린다.
// 반환: 안내줄에 띄울 말(없으면 '')
function zoneBits(z){const d=rawMaskCanvas(z).getContext('2d').getImageData(0,0,TILE,TILE).data,b=new Uint8Array(TILE*TILE);for(let i=0;i<b.length;i++)b[i]=d[i*4+3]>100?1:0;return b}
function bitsCentroid(b){let n=0,x=0,y=0;for(let i=0;i<b.length;i++)if(b[i]){n++;x+=i%TILE;y+=(i/TILE)|0}return n?[(x/n+.5)/TILE,(y/n+.5)/TILE]:null}
function nearestInBits(b,tx,ty){let best=Infinity,bi=-1;const X=tx*TILE,Y=ty*TILE;for(let i=0;i<b.length;i++)if(b[i]){const dx=i%TILE+.5-X,dy=((i/TILE)|0)+.5-Y,d=dx*dx+dy*dy;if(d<best){best=d;bi=i}}return bi<0?[tx,ty]:[(bi%TILE+.5)/TILE,(((bi/TILE)|0)+.5)/TILE]}
// 축을 쓰는 프리셋(꼬리·긴 머리·목도리·귀): 붙은 쪽이 고정돼야 하므로, 사용자가 축을 켠 적이 없으면 영역에서 몸체(없으면 그림 가운데)에 가장 가까운 점에 축을 둔다.
function placePresetPivot(z){
 const mine=zoneBits(z),base=getBase();let t=[.5,.5];
 if(base&&base!==z){const c=bitsCentroid(zoneBits(base));if(c)t=c}
 const p=nearestInBits(mine,t[0],t[1]);z.pivotX=p[0];z.pivotY=p[1];z.chainNodes=null;
}
function settleNewZone(z){
 const bitsOf=zoneBits,mine=bitsOf(z);let area=0;for(const v of mine)area+=v;
 // 축 기본 자리: 영역 안에서 무게중심에 가장 가까운 점(전에는 붓·올가미·마술봉 영역이 그림 한가운데 = 영역 밖이 되기도 했다)
 const c=bitsCentroid(mine);if(c){const p=nearestInBits(mine,c[0],c[1]);z.pivotX=p[0];z.pivotY=p[1]}
 const inside=[];
 for(const o of zones){if(o===z||o.isBase||o.hidden)continue;const b=bitsOf(o);let n=0,k=0;for(let i=0;i<b.length;i++)if(b[i]){n++;if(mine[i])k++}if(n&&k>=n*.9)inside.push(o)}
 const notes=[];
 if(z.tailCutout&&(area>=mine.length*.5||inside.length)){z.tailCutout=false}
 else if(!z.tailCutout&&tailCutoutZones().length>=TAIL_MAX)notes.push(`빈자리 채우기는 ${TAIL_MAX}개까지라 이 영역은 꺼 두었습니다`);
 if(inside.length){
  const first=Math.min(...inside.map(o=>zones.indexOf(o))),at=zones.indexOf(z);
  if(first<at){zones.splice(at,1);zones.splice(first,0,z);hitSpots=[];hitCracks=[];notes.push(`안에 든 영역(${inside.map(o=>`‘${o.name}’`).join(', ')})이 계속 터치를 받도록 그 아래에 두었습니다`)}
 }
 return notes.length?`‘${z.name}’: ${notes.join('. ')}.`:'';
}
function noteNewZone(z){const m=settleNewZone(z);if(m)setTimeout(()=>setStatus(m),0)}
