function compile(g,t,code){const s=g.createShader(t);g.shaderSource(s,code);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));return s}
function uploadImage(){if(gl&&bitmap){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,imageTex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,transparentOut);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);}if(!gl&&!draw2d)draw2d=view.getContext('2d')}
let fallbacks=[];let rawMasks=[];let baseForegroundCache=null;
function sampleCanvas(){const c=document.createElement('canvas');c.width=860;c.height=1050;const g=c.getContext('2d');const b=g.createLinearGradient(0,0,c.width,c.height);b.addColorStop(0,'#12374a');b.addColorStop(1,'#214755');g.fillStyle=b;g.fillRect(0,0,c.width,c.height);g.fillStyle='#e6fff9';g.font='bold 56px system-ui';g.textAlign='left';g.fillText('TOP ↑',52,100);g.font='bold 25px system-ui';g.fillText('LEFT ←',54,162);g.textAlign='right';g.fillText('RIGHT →',806,162);g.textAlign='center';g.fillText('상하·좌우 방향 확인',430,235);
function circle(x,y,r,color){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
g.fillStyle='#6ea9a4';g.beginPath();g.roundRect(92,320,475,565,105);g.fill();g.fillStyle='#c6fcdd';g.beginPath();g.roundRect(127,355,405,380,95);g.fill();g.fillStyle='#203b45';g.beginPath();g.roundRect(154,386,355,295,80);g.fill();circle(258,495,50,'#9cffce');circle(404,495,50,'#9cffce');g.strokeStyle='#9cffce';g.lineWidth=15;g.beginPath();g.arc(331,545,55,0,Math.PI);g.stroke();g.fillStyle='#d9c083';g.beginPath();g.ellipse(331,792,103,78,0,0,Math.PI*2);g.fill();circle(331,792,42,'#fff2c3');
const jiggle=g.createLinearGradient(560,540,840,750);jiggle.addColorStop(0,'#a4d8ff');jiggle.addColorStop(1,'#8e8edb');g.fillStyle=jiggle;g.beginPath();g.ellipse(686,674,146,156,0,0,Math.PI*2);g.fill();circle(648,640,14,'#273c6f');circle(741,640,14,'#273c6f');g.strokeStyle='#303e6b';g.lineWidth=11;g.beginPath();g.arc(693,687,40,.1,Math.PI-.1);g.stroke();for(let i=0;i<3;i++){g.strokeStyle='#a4baff';g.lineWidth=19;g.beginPath();g.moveTo(610+i*60,785);g.quadraticCurveTo(560+i*87,860,575+i*68,932);g.stroke()}g.textAlign='center';g.fillStyle='#d5ece7';g.font='25px system-ui';g.fillText('BOTTOM ↓',430,1008);return c}
async function canvasBlob(c,type='image/webp',quality=.92){return new Promise(ok=>c.toBlob(ok,type,quality))}
async function loadImage(blob){const url=URL.createObjectURL(blob);try{const im=new Image();await new Promise((ok,fail)=>{im.onload=ok;im.onerror=fail;im.src=url});if(!im.naturalWidth||!im.naturalHeight)throw Error('손상된 이미지');return im}finally{URL.revokeObjectURL(url)}}
async function useBlob(blob,reset=true){const source=await loadImage(blob);sourceSize={w:source.naturalWidth,h:source.naturalHeight};const factor=Math.min(1,(gamePlayer?GAME_LONG_SIDE:1900)/Math.max(source.naturalWidth,source.naturalHeight));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(source.naturalWidth*factor));c.height=Math.max(1,Math.round(source.naturalHeight*factor));if(reset&&imageSwap==null&&!layersPreset)outfitLayers=[];layersPreset=false;{const g=c.getContext('2d');g.drawImage(source,0,0,c.width,c.height);layerBase=null;if(outfitLayers.length){layerBase=document.createElement('canvas');layerBase.width=c.width;layerBase.height=c.height;layerBase.getContext('2d').drawImage(c,0,0)}await drawOutfitLayers(g,c.width,c.height)}imgBlob=blob;if(imageSwap!=null)imageVersion=imageSwap;else{imageVersions.clear();imageVersion=++imageVersionCount}imageVersions.set(imageVersion,blob);projectFileHandle=null;/* 원본 파일을 그대로 보관한다(크기를 줄여 저장하지 않는다) */bitmap=c;renderWidth=c.width;renderHeight=c.height;clearSelectionDrafts();restoreBlink(null);restoreFaces(null);lastBaseSignature='';baseMaskCanvas=null;backgroundPlate=null;computeEdge();if(reset){zones=[];selected=null;allPicked=true}ready=true;$('welcome').hidden=true;document.querySelector('.workspace').hidden=false;document.querySelector('.header').classList.remove('starting');if(!gl&&!draw2d)setupGL();uploadImage();markMask();fit();updateUI();paintLayers();scheduleSave();markProjectSaved();setStatus(`${c.width}×${c.height} · ${gl?'WebGL':'Canvas'} 모드`)}
$('imageBtn').onclick=()=>$('imageFile').click();$('imageFile').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(!f.type.startsWith('image/'))throw Error('이미지 파일을 선택한다');await useBlob(f,true);resetSettingsForNewImage();projectName=f.name.replace(/\.[^.]+$/,'').slice(0,70)||'내 프로젝트';undoStack=[];redoStack=[];refreshHistory();setMode('play');setStatus('그림을 불러왔습니다.')}catch(err){showNotice('그림 열기 실패','그림을 열지 못했습니다. 다른 그림 파일(png·jpg 등)로 다시 시도해 주세요.'+why(err))}e.target.value=''};
async function sample(){const c=sampleCanvas(),blob=await canvasBlob(c);await useBlob(blob,true);zones=[sanitize({name:'로봇',x:.39,y:.60,rx:.20,ry:.24,kind:'ellipse',axis:'y',strength:22},0),sanitize({name:'생명체',kind:'brush',strokes:[{r:.15,points:[[.8,.62],[.8,.68],[.81,.72]]}],axis:'diag',strength:30,auto:true},1)];selected=zones[0].id;markMask();updateUI();scheduleSave();setStatus('샘플 · TOP과 BOTTOM 방향을 확인한다')}
$('sampleBtn').onclick=async()=>{if(storedLayoutProject&&!await askConfirm({title:'샘플 그림으로 체험하기',message:'자동 저장된 이전 작업이 있습니다. 샘플을 열면 이전 작업은 이어할 수 없게 됩니다. 계속할까요?',ok:'샘플 열기'}))return;sample().then(()=>setMode('play'))};
// 플레이 화면 아이콘(돌아가기·녹화·접힌 음악 플레이어)의 색을 아이콘 뒤 그림 색에 맞춘다.
// 바탕은 뒤 색에서 살짝만 어둡게/밝게(감상을 덜 가리게), 글자는 바탕과 반대 밝기(안 보이지 않게).
const VIEWER_BACKDROP=[16,17,20];
function tintViewerIcons(){
 if(!viewerOpen||!bitmap)return;
 const s=surface.getBoundingClientRect(),probe=document.createElement('canvas');probe.width=probe.height=1;
 const g=probe.getContext('2d',{willReadFrequently:true});
 for(const el of [$('exitViewer'),$('recViewer'),$('viewerAudio')]){
  const r=el.getBoundingClientRect();if(!r.width||!s.width)continue;
  // 아이콘과 그림이 겹치는 부분의 평균색. 겹치지 않으면 플레이 화면 바탕색.
  const x0=Math.max(r.left,s.left),y0=Math.max(r.top,s.top),x1=Math.min(r.right,s.right),y1=Math.min(r.bottom,s.bottom);
  let c=VIEWER_BACKDROP;
  if(x1-x0>2&&y1-y0>2){
   const kx=bitmap.width/s.width,ky=bitmap.height/s.height;
   try{g.clearRect(0,0,1,1);g.drawImage(bitmap,(x0-s.left)*kx,(y0-s.top)*ky,Math.max(1,(x1-x0)*kx),Math.max(1,(y1-y0)*ky),0,0,1,1);const d=g.getImageData(0,0,1,1).data;
    const cover=(x1-x0)*(y1-y0)/(r.width*r.height);c=[0,1,2].map(i=>d[i]*cover+VIEWER_BACKDROP[i]*(1-cover))}catch(_){}
  }
  const lum=(.2126*c[0]+.7152*c[1]+.0722*c[2])/255,light=lum>.55,to=light?0:255,mix=light?.22:.14;
  const bg=c.map(v=>Math.round(v+(to-v)*mix));
  el.style.setProperty('--vbg',`rgba(${bg.join(',')},.82)`);
  el.style.setProperty('--vfg',light?'#17181d':'#ffffff');
  el.style.setProperty('--vline',light?'rgba(0,0,0,.28)':'rgba(255,255,255,.3)');
 }
}
window.addEventListener('resize',()=>{if(viewerOpen)setTimeout(tintViewerIcons,60)});
async function enterViewer(){if(!ready)return;viewerOpen=true;previousMode=mode;gesture=null;pointers.clear();$('viewer').hidden=false;applyPlayerVisibility();$('viewerStage').appendChild(surface);setMode('play');fit();$('viewerHint').classList.remove('dim');setTimeout(()=>$('viewerHint').classList.add('dim'),3000);stopMusic();if(!touchData&&!gamePlayer&&$('viewer').requestFullscreen)try{await $('viewer').requestFullscreen({navigationUI:'hide'})}catch(e){}fit();tintViewerIcons();setTimeout(tintViewerIcons,300)}
async function exitViewer(){if(!viewerOpen||touchData||gamePlayer)return;if(liveRecording)stopLiveRecording();viewerOpen=false;if(document.fullscreenElement)try{await document.exitFullscreen()}catch(e){}stage.appendChild(surface);$('viewer').hidden=true;clearTouchFx();stopMusic();setMode(previousMode);gesture=null;pointers.clear();fit()}
$('viewerBtn').onclick=enterViewer;$('exitViewer').onclick=exitViewer;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&viewerOpen)exitViewer()});document.addEventListener('fullscreenchange',()=>{if(viewerOpen&&!document.fullscreenElement&&document.fullscreenEnabled)exitViewer()});

