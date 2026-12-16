// AI 명령 창구(window.motionpadAI). 사람이 버튼으로 하는 일을 글자 명령으로 한다. 화면 모양이 바뀌어도 안 깨지게
// 버튼을 누르는 대신 앱 함수를 바로 부른다. 쓰는 쪽: tools/ai/mp.js(명령 도구), 브라우저 개발자 도구 콘솔.
// 좌표는 모두 그림 기준 0~1(왼쪽 위 0,0). 영역은 id·이름·순번(0부터) 중 아무거나로 가리킨다.
// 명령은 모두 Promise를 돌려준다. 실패하면 이유를 담은 Error를 던진다.
const aiApi=(()=>{
 const need=()=>{if(!ready)throw Error('먼저 그림을 열어야 합니다(openImage).')};
 const zoneOf=ref=>{
  const z=typeof ref==='number'?zones[ref]:zones.find(a=>a.id===ref)||zones.find(a=>a.name===ref);
  if(!z)throw Error(`영역 '${ref}'을(를) 찾지 못했습니다.`);return z;
 };
 const frame=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
 const r3=v=>Math.round(v*1000)/1000;
 function zoneInfo(z){
  const b=zoneBits(z);let n=0,x0=TILE,y0=TILE,x1=-1,y1=-1;
  for(let i=0;i<b.length;i++)if(b[i]){n++;const x=i%TILE,y=(i/TILE)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  return {id:z.id,name:z.name,kind:z.kind,isBase:!!z.isBase,hidden:!!z.hidden,preset:z.preset,
   area:r3(n/b.length),box:n?[r3(x0/TILE),r3(y0/TILE),r3((x1+1)/TILE),r3((y1+1)/TILE)]:null,
   strength:z.strength,auto:!!z.auto,autoStrength:z.autoStrength,autoAxis:z.autoAxis,autoSpeed:z.autoSpeed,
   pivot:z.pivotEnabled?[r3(z.pivotX),r3(z.pivotY)]:null,windStrength:z.windStrength,breath:z.breath,tailCutout:!!z.tailCutout};
 }
 // 새 영역 만들기(op 'new'), 또는 있는 영역(zone)에 더하기·빼기. 만든·바꾼 영역을 돌려준다.
 function withTarget(zone,op,fn){
  const before=new Set(zones.map(z=>z.id)),keepSel=selected,keepOp=selectOp();
  if(op==='add'||op==='subtract'){if(zone==null)throw Error(`${op}에는 대상 영역(zone)이 필요합니다.`);selected=zoneOf(zone).id}
  else selected=null;
  setSelectOp(op==='add'||op==='subtract'?op:'new');
  let ok;try{ok=fn()}finally{setSelectOp(keepOp)}
  if(ok===false){selected=keepSel;throw Error($('status').textContent||'영역을 만들지 못했습니다.')}
  const made=zones.find(z=>!before.has(z.id))||getSelected();
  updateUI();return made;
 }
 // 테두리선 포함: 잡힌 곳에서 바깥으로 steps칸(384 격자)까지, 선화(가는 어두운 선)인 칸만 넓힌다. 바탕으로는 번지지 않는다.
 function growToLines(bits,steps){
  const S=selectionSource,lines=S.lines??=lineArtMask(S.raw,S.width,S.height);
  const src=i=>Math.min(S.height-1,Math.floor(((i/TILE|0)+.5)*S.height/TILE))*S.width+Math.min(S.width-1,Math.floor((i%TILE+.5)*S.width/TILE));
  const isLine=i=>{const k=src(i),r=S.raw;return lines[k]||(.3*r[k*4]+.59*r[k*4+1]+.11*r[k*4+2])<90};
  let edge=[];for(let i=0;i<bits.length;i++)if(bits[i])edge.push(i);
  for(let s=0;s<steps&&edge.length;s++){const next=[];
   for(const i of edge){const x=i%TILE;for(const j of [x>0?i-1:-1,x<TILE-1?i+1:-1,i-TILE,i+TILE])if(j>=0&&j<bits.length&&!bits[j]&&isLine(j)){bits[j]=1;next.push(j)}}
   edge=next}
  return bits;
 }
 function nameZone(z,name){if(name){z.name=String(name).slice(0,26);updateUI();scheduleSave()}}
 const api={
  version:1,
  // 지금 상태 요약(그림 크기, 영역, 전체 움직임, 눈, 레이어)
  async info(){
   return {ready,image:ready?{w:sourceSize.w,h:sourceSize.h,renderW:renderWidth,renderH:renderHeight}:null,
    zones:zones.map(zoneInfo),ambient:{...ambient},
    blink:{eyes:blinkEyesForSave().filter(Boolean).length,speed:blinkSpeed,interval:blinkInterval},
    layers:outfitLayers.map(l=>({id:l.id,x:l.x,y:l.y,w:l.w,h:l.h,visible:l.visible})),presets:Object.keys(MOTION_PRESETS)};
  },
  // 그림 열기(dataURL). 새 그림처럼 설정을 처음으로 돌린다.
  async openImage(dataURL,name='AI 작업'){
   const blob=await (await fetch(dataURL)).blob();
   await useBlob(blob,true);resetSettingsForNewImage();projectName=String(name).slice(0,70);
   undoStack=[];redoStack=[];refreshHistory();setMode('play');await frame();return api.info();
  },
  async ellipse({x,y,rx=.1,ry=rx,rot=0,name,op='new',zone}={}){
   need();const z=withTarget(zone,op,()=>addShape({kind:'ellipse',x,y,rx,ry}));
   if(op==='new'&&rot){z.rot=rot;markMask()}nameZone(z,name);return zoneInfo(z);
  },
  // points: [[x,y],...] 3개 이상
  async polygon({points,name,op='new',zone}={}){
   need();if(!Array.isArray(points)||points.length<3)throw Error('다각형은 점이 3개 이상 필요합니다.');
   const z=withTarget(zone,op,()=>addShape({kind:'polygon',polygon:points.map(p=>[clamp(+p[0],0,1),clamp(+p[1],0,1)])}));
   nameZone(z,name);return zoneInfo(z);
  },
  // 마술봉: (x,y)를 찍어 비슷한 색·선화 안쪽을 잡는다. range(0~255)를 안 주면 앱이 고르는 값.
  // outline: true면 둘레 테두리선까지 포함(움직이는 부위: 꼬리·귀·머리카락 — 선이 따라 움직여야 한다), 숫자면 넓힐 칸 수(기본 5).
  //   터치만 받는 부위(볼 등)는 안쪽만 잡아도 된다.
  async wand({x,y,range,name,op='new',zone,outline=false}={}){
   need();if(!selectionSource)prepareSelection();
   const map=await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('마술봉 계산이 너무 오래 걸립니다.')),20000);
    requestSelection('wand',{seed:selectionIndex(clamp(x,0,1),clamp(y,0,1))},m=>{clearTimeout(t);ok(m)})});
   const used=range==null?initialWandRange(map,wandPreferredRange):clamp(Math.round(range),1,255);
   const preview=selectionPreview(map,c=>c<=wandLimit(used));
   if(!preview.count)throw Error('잡힌 곳이 없습니다. range를 넓혀 보세요.');
   if(outline)growToLines(preview.bits,outline===true?5:clamp(Math.round(outline),1,20));
   const z=withTarget(zone,op,()=>applySelectionBits(preview.bits));nameZone(z,name);
   return {...zoneInfo(z),range:used,picked:r3(preview.count/preview.bits.length)};
  },
  // 영역 설정 바꾸기. preset을 주면 먼저 적용(축이 필요한 프리셋은 붙은 쪽에 축을 둔다), 그다음 나머지 값.
  // pivot:[x,y]로 축 자리, name, 그리고 속성표(ZONE_FIELDS)의 숫자·켜기 값(strength, auto, autoStrength, autoAxis, windStrength ...)
  async set(ref,props={}){
   need();const z=zoneOf(ref);remember();
   const {preset,pivot,name,...rest}=props;
   if(preset){const had=z.pivotEnabled;if(!applyMotionPreset(z,preset))throw Error(`프리셋 '${preset}'이 없습니다. (${Object.keys(MOTION_PRESETS).join(', ')})`);if(!had&&z.pivotEnabled&&!pivot)placePresetPivot(z)}
   const known=new Set(ZONE_FIELDS.map(f=>f.key)),skip=['id','kind','runs','strokes','polygon','x','y','rx','ry','baseX','baseY','isBase'];
   const bad=Object.keys(rest).filter(k=>!known.has(k)||skip.includes(k));
   if(bad.length)throw Error(`바꿀 수 없는 값: ${bad.join(', ')}`);
   Object.assign(z,rest);
   if(pivot){z.pivotEnabled=true;z.pivotX=clamp(+pivot[0],0,1);z.pivotY=clamp(+pivot[1],0,1);z.chainNodes=null}
   if(name)z.name=String(name).slice(0,26);
   const i=zones.indexOf(z),clean_=sanitize(z,i);Object.assign(z,clean_);
   markMask();updateUI();scheduleSave();return zoneInfo(z);
  },
  // 영역 고르기(편집 화면에서 그 영역 윤곽·이름표가 보이고, 패널이 그 영역 값을 보여 준다)
  async select(ref){need();selected=zoneOf(ref).id;updateUI();await frame();return zoneInfo(getSelected())},
  async remove(ref){need();const z=zoneOf(ref);remember();zones.splice(zones.indexOf(z),1);if(selected===z.id)selected=zones.at(-1)?.id??null;markMask();updateUI();scheduleSave();return {removed:z.name}},
  // 몸체(전체가 같이 숨 쉬는 바탕 영역) 지정·해제
  async base(ref,on=true){need();const z=zoneOf(ref);remember();for(const o of zones)if(on&&o!==z)o.isBase=false;z.isBase=!!on;normalizeBaseOrder();markMask();updateUI();refreshBaseUI();scheduleSave();return zoneInfo(z)},
  // 전체 움직임: enabled, breath(숨, 0~100), sway(흔들림, 0~100)
  async ambient(v={}){
   need();for(const k of ['breath','sway'])if(v[k]!=null)ambient[k]=clamp(Math.round(+v[k]),0,100);
   if(v.enabled!=null)ambient.enabled=!!v.enabled;
   $('ambientOn').checked=ambient.enabled;for(const [k,id] of [['breath','ambientBreath'],['sway','ambientSway']])$(id).value=ambient[k];
   updateAmbientLabels();refreshBaseUI();scheduleSave();return {...ambient};
  },
  // 눈 깜빡임. eyes: [{left:[x,y], right:[x,y], top:[x,y], bottom:[x,y], cover?}] (눈꼬리 둘, 윗·아랫눈꺼풀 가운데)
  async blink({eyes,speed,interval}={}){
   need();const P=p=>({x:clamp(+p[0],0,1),y:clamp(+p[1],0,1)});
   const list=(eyes??blinkEyesForSave().filter(Boolean)).map(e=>e.points?e:{points:[P(e.left),P(e.right),P(e.top),P(e.bottom)],protection:[],cover:e.cover??24,curve:e.curve??0});
   remember();restoreBlink({eyes:list,speed:speed??blinkSpeed,interval:interval??blinkInterval});scheduleSave();
   return {eyes:list.length,speed:blinkSpeed,interval:blinkInterval};
  },
  // 착장 레이어 덧대기. 아무 크기 그림이든 받아 중심을 그림의 (x,y)에 두고, scale(그림 폭 대비 레이어 폭, 기본 원래 크기),
  // rotate(도)로 맞춰 그림 크기 투명 판에 얹은 뒤 넣는다. x·y를 안 주면 그림과 같은 크기 판으로 보고 그대로 넣는다.
  async layer(dataURL,{name='layer',x,y,scale,rotate=0}={}){
   need();let blob=await (await fetch(dataURL)).blob();
   if(x!=null||y!=null||scale!=null||rotate){
    const im=await loadImage(blob),W=sourceSize.w,H=sourceSize.h,c=document.createElement('canvas');c.width=W;c.height=H;
    const g=c.getContext('2d'),w=scale!=null?scale*W:im.naturalWidth,h=w*im.naturalHeight/im.naturalWidth;
    g.translate((x??.5)*W,(y??.5)*H);g.rotate((+rotate||0)*Math.PI/180);g.drawImage(im,-w/2,-h/2,w,h);
    blob=await canvasBlob(c,'image/png');
   }
   const before=outfitLayers.length;
   await addLayerFiles([new File([blob],String(name).replace(/[^\w가-힣-]/g,'_')+'.png',{type:'image/png'})]);
   if(outfitLayers.length===before)throw Error('레이어를 넣지 못했습니다.');await frame();
   const l=outfitLayers.at(-1);return {id:l.id,x:l.x,y:l.y,w:l.w,h:l.h};
  },
  async layerRemove(id){need();const i=outfitLayers.findIndex(l=>l.id===id);if(i<0)throw Error(`레이어 '${id}'이(가) 없습니다.`);remember();outfitLayers.splice(i,1);await recomposeLayers();paintLayers();scheduleSave();await frame();return {removed:id}},
  // 영역 터치(톡 치기). at:[x,y]를 주면 그 자리, 없으면 영역 가운데.
  async touch(ref,{power=1,at}={}){need();const z=zoneOf(ref);const p=at?{x:at[0],y:at[1]}:{x:z.x,y:z.y};impact(z,power,p);return {touched:z.name}},
  // (x,y) 아래 맨 위 영역
  async hitTest(x,y){need();const z=hit(x,y);return z?zoneInfo(z):null},
  // 화면: 'edit'(영역 표시) / 'play'(플레이 화면)
  async view(kind='edit'){need();if(kind==='play'){if(!viewerOpen)await enterViewer()}else{if(viewerOpen)await exitViewer();setMode('play');$('showZones').checked=kind!=='clean';$('showZones').dispatchEvent(new Event('change'))}await frame();return {view:kind}},
  async undo(){return historyUndo()},
  // 저장 파일 내용(.motionpad.json 그대로)
  async project(name=projectName){need();return projectData(name)}
 };
 return Object.freeze(api);
})();
if(!gamePlayer&&!touchData)window.motionpadAI=aiApi;// 게임판·터치 파일에는 열지 않는다(게임 연동 규격 그대로)
