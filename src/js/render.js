/* Rendering adapter. Physics emits UV-displacements independently of GLSL or Canvas. */
let meshVBO=null,meshIBO=null,meshIndexCount=0;
function rebuildMesh(){
  if(!gl||!program)return;
  const [cols,rows]=meshSegments,vertices=[],indices=[];
  for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
    const u=x/cols,v=y/rows;vertices.push(u*2-1,1-v*2,u,v);
  }
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const a=y*(cols+1)+x,b=a+1,c=a+cols+1,d=c+1;
    indices.push(a,c,b,b,c,d);
  }
  meshIndexCount=indices.length;
  if(!meshVBO)meshVBO=gl.createBuffer();if(!meshIBO)meshIBO=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,meshVBO);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,meshIBO);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  for(const [name,ofs] of [['a_pos',0],['a_uv',2]]){
    const idx=gl.getAttribLocation(program,name);if(idx<0)continue;
    gl.enableVertexAttribArray(idx);gl.vertexAttribPointer(idx,2,gl.FLOAT,false,16,ofs*4);
  }
}
// E2: 얼굴판 + 얹는 그림(빈자리 채우기)에도 표정을 주는 판. 둘을 함께 쓸 때만 처음 쓰는 순간 만든다(다른 그림은 느려지지 않게).
let programFaceTail=null,uniFaceTail=null,faceTailFailed=false,glLinkLocate=null;
function faceTailProgram(){
 if(programFaceTail||faceTailFailed||!glLinkLocate)return programFaceTail;
 try{const r=glLinkLocate('#define FACE\n#define FACE_TAIL\n'+FRAG);programFaceTail=r.pr;uniFaceTail=r.u}
 catch(e){console.warn('얹는 그림 얼굴판 셰이더 실패: 빈자리 채우기 영역에는 표정을 빼고 그린다',e);faceTailFailed=true}
 return programFaceTail;
}
function isFaceProgram(){return !!program&&(program===programFace||program===programFaceTail)}
function setupGL(){
  try{
    gl=view.getContext('webgl',{alpha:transparentOut,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true,powerPreference:'default'});
    if(!gl)throw Error('WebGL을 사용할 수 없습니다.');
    view.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!gl)return;gl=null;program=null;meshVBO=meshIBO=null;const fresh=document.createElement('canvas');fresh.id='view';view.replaceWith(fresh);view=fresh;draw2d=view.getContext('2d');fit();setStatus('그래픽 연결이 끊겨 기본 렌더링으로 전환했습니다.');},{once:true});
    // 셰이더 두 벌: 기본판(얼굴·맞은 자리 없음)과 얼굴판(FACE). 얼굴판은 쓰는 동안만 쓴다. 얼굴판만 실패하면 그 기능만 빠진다(faceSupported=false).
    const vs=compile(gl,gl.VERTEX_SHADER,VERT);
    const link=src=>{const fs=compile(gl,gl.FRAGMENT_SHADER,src),pr=gl.createProgram();gl.attachShader(pr,vs);gl.attachShader(pr,fs);gl.bindAttribLocation(pr,0,'a_pos');gl.bindAttribLocation(pr,1,'a_uv');gl.linkProgram(pr);
     if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error('Shader link: '+gl.getProgramInfoLog(pr));return pr};
    const locate=pr=>{const L=n=>gl.getUniformLocation(pr,n);gl.useProgram(pr);
     const u={ambT:L('u_ambT'),aspect:L('u_aspect'),pull:L('u_pull[0]'),zone:L('u_zone[0]'),motion:L('u_motion[0]'),fx:L('u_fx[0]'),tap:L('u_tap[0]'),pivot:L('u_pivot[0]'),flow:L('u_flow[0]'),spine:L('u_spine[0]'),spinemotion:L('u_spinemotion[0]'),chainMid:L('u_chainMid[0]'),branchLine:L('u_branchLine[0]'),branchMotion:L('u_branchMotion[0]'),pivotExtra:L('u_pivotExtra[0]'),baseExclude:L('u_baseExclude'),tailCutout:L('u_tailCutout'),time:L('u_time'),count:L('u_count'),ambient:L('u_ambient'),bodyCenter:L('u_bodyCenter'),
      faceRect:L('u_faceRect[0]'),faceStyle:L('u_faceStyle[0]'),hitMark:L('u_hitMark[0]'),imgSize:L('u_imgSize'),hitCount:L('u_hitCount'),faceCount:L('u_faceCount')};
     gl.uniform1f(L('u_premul'),transparentOut?1:0);for(const [n,unit] of [['u_tex',0],['u_mask',1],['u_baseMask',2],['u_background',3],['u_tailOriginal',4],['u_tailMask',5],['u_dist',6],['u_face',7]])gl.uniform1i(L(n),unit);
     return u};
    programBase=link(FRAG);uniBase=locate(programBase);
    programFaceTail=uniFaceTail=null;faceTailFailed=false;glLinkLocate=src=>{const pr=link(src);return {pr,u:locate(pr)}};
    try{programFace=link('#define FACE\n'+FRAG);uniFace=locate(programFace);faceSupported=true}
    catch(e){console.warn('얼굴판 셰이더 실패: 얼굴 표정·홍조·빨개짐을 끈다',e);programFace=uniFace=null;faceSupported=false}
    program=programBase;uni=uniBase;gl.useProgram(program);
    rebuildMesh();
    function newTexture(unit){const tex=gl.createTexture();gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return tex}
    imageTex=newTexture(gl.TEXTURE0);maskTex=newTexture(gl.TEXTURE1);baseMaskTex=newTexture(gl.TEXTURE2);backgroundTex=newTexture(gl.TEXTURE3);
    tailOriginalTex=newTexture(gl.TEXTURE4);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,emptyBaseMask);
    tailMaskTex=newTexture(gl.TEXTURE5);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,emptyBaseMask);
    distTex=newTexture(gl.TEXTURE6);lastDistLayout='';
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,emptyBaseMask);
    faceTex=newTexture(gl.TEXTURE7);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,0,255]));faceChanged(false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    return true;
  }catch(e){
    console.warn('WebGL 실행 실패; Canvas 2D로 전환:',e);
    gl=null;program=null;meshVBO=meshIBO=null;
    const fresh=document.createElement('canvas');fresh.id='view';view.replaceWith(fresh);view=fresh;
    draw2d=view.getContext('2d');fit();return false;
  }
}

function distSegment(px,py,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((px-a[0])*dx+(py-a[1])*dy)/Math.max(.000001,dx*dx+dy*dy),0,1);
 return [Math.hypot(px-a[0]-t*dx,py-a[1]-t*dy),t];
}
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
// 그림 전체 숨쉬기·흔들림(mp:ambient)이 그림 점 (x,y)를 옮기는 양 [dx,dy](그림 비율 단위). 셰이더 VERT·FRAG의 ambient 식과 같다.
// 그림 위에 따로 그리는 얼굴 이펙트(눈물·땀 등)가 그림과 함께 움직이게 쓴다(mp #34).
function ambientBodyCenter(){const b=getBase();return [b?b.x:.5,b?clamp(b.y-b.ry*.25,.1,.9):.45]}
function ambientDeformation(x,y){
 if(!ambient.enabled)return [0,0];
 const B=ambient.breath/100*motionCalm,S=ambient.sway/100*motionCalm;if(!B&&!S)return [0,0];
 const T=gamePlayer?ambientClock:elapsed;
 if(!gl){// Canvas 2D: 아래 가운데를 기준으로 살짝 키우고(호흡) 옆으로 민다(흔들림)
  const sc=MotionPhysics.wave(elapsed*1.40,-.30)*B*.0073,sx=MotionPhysics.wave(elapsed*.98)*S*.0036;
  return [(x-.5)*sc+sx,(y-1)*sc];
 }
 const [cx,cy]=ambientBodyCenter(),tw=Math.pow(clamp(1-y,0,1),1.5);
 const inhale=.76*Math.sin(T*1.40-.30)+.24*Math.sin(T*.72+.34),drift=.80*Math.sin(T*.98)+.20*Math.sin(T*1.51+1.7);
 const lift=Math.pow(clamp((cy+.12-y)/(cy+.12),0,1),1.3),widen=1-.65*smoothstep(cy,1,y);
 let dx=.013*S*drift*tw+.030*(x-cx)*widen*B*inhale,dy=-.014*lift*B*inhale;
 if(baseBackgroundExclude&&backgroundPlate){// 몸체만 따로 움직일 때는 그림 테두리 가까이에서 잦아든다(FRAG edgePin)
  const pin=smoothstep(0,.045,Math.min(x,1-x,y,1-y));dx=clamp(dx*pin,-.08,.08);dy=clamp(dy*pin,-.08,.08);
 }
 return [dx,dy];
}
function cpuDeformation(z,x,y){
 const relX=x-z.x,relY=y-z.y,radius=Math.max(.028,Math.hypot(z.rx,z.ry)*1.15,z.pivotEnabled?Math.hypot(Math.abs((z.pivotX??z.x)-z.x)+z.rx,Math.abs((z.pivotY??z.y)-z.y)+z.ry):0);
 let near=Math.hypot(x-(z.pivotX??z.x),y-(z.pivotY??z.y));
 for(const p of (z.extraPivots||[]))near=Math.min(near,Math.hypot(x-p[0],y-p[1]));
 const pin=smoothstep(.018,radius,near),pivotWeight=z.pivotEnabled?1+(pin-1)*clamp((z.pivotStrength??60)/100*1.65,0,1):1;
 const pull=(z.pull??50)/100,reach=Math.max(.02,Math.hypot(z.rx,z.ry)*(1.1+(.42-1.1)*pull));
 const grab=Math.exp(-((x-(z.grabX??z.x))**2+(y-(z.grabY??z.y))**2)/(reach*reach)),D=[z.physX||0,z.physY||0];
 let px=D[0]*grab*(1+6*pull),py=D[1]*grab*(1+6*pull);const soft=1+Math.hypot(px,py)/.06;px/=soft;py/=soft;
 let dx=((z.motionX||0)-D[0]+D[0]+(px-D[0])*pull)*pivotWeight+relX*(z.motionScale||0)*pivotWeight;
 let dy=((z.motionY||0)-D[1]+D[1]+(py-D[1])*pull)*pivotWeight+relY*(z.motionScale||0)*pivotWeight;
 const t=elapsed*(z.breathSpeed??1),phase=z.phase;
 const inhale=.76*Math.sin(t*1.4+phase*.12-.3)+.24*Math.sin(t*.72+phase*.08+.34);
 const rd=Math.hypot(relX/Math.max(z.rx,.03),relY/Math.max(z.ry,.03));
 const inner=smoothstep(0,.44,rd)*(1-smoothstep(.88,2.2,rd));
 const l=Math.hypot(relX+.0001,relY+.0001);
 const pulse=(z.breath||0)*(z.autoEnv??1)/40*.0105*inhale*inner*pivotWeight;
 dx+=(relX+.0001)/l*pulse;dy+=(relY+.0001)/l*pulse;
 dx+=Math.sin(relY*42+elapsed*1.9+z.phase)*(z.wave||0)*(z.autoEnv??1)/40*.0036*pivotWeight;
 dy+=Math.sin(relX*38+elapsed*1.5+z.phase)*(z.wave||0)*(z.autoEnv??1)/40*.0022*pivotWeight;
 dx-=relY*Math.sin(elapsed*1.25+z.phase)*(z.twist||0)*(z.autoEnv??1)/35*.023*pivotWeight;
 dy+=relX*Math.sin(elapsed*1.25+z.phase)*(z.twist||0)*(z.autoEnv??1)/35*.023*pivotWeight;
 if(z.spine?.length>=2){
   const [dist,t]=distSegment(x,y,z.spine[0],z.spine[z.spine.length-1]);
   const influence=(1-smoothstep(.035,.21,dist))*pivotWeight;
   const mid=Math.sin(Math.PI*t),tip=smoothstep(.4,.99,t);
   dx+=(z.spineMid?.[0]||0)*mid*influence+(z.spineTip?.[0]||0)*tip*influence;
   dy+=(z.spineMid?.[1]||0)*mid*influence+(z.spineTip?.[1]||0)*tip*influence;
 }
 if(z.branch?.length>=2){
   const [dist,t]=distSegment(x,y,z.branch[0],z.branch[z.branch.length-1]);
   const infl=(1-smoothstep(.026,.13,dist))*t*t*pivotWeight;
   dx+=(z.branchTip?.[0]||0)*infl;dy+=(z.branchTip?.[1]||0)*infl;
 }
 if((z.ripple||0)&&elapsed-z.hitAt>=0&&elapsed-z.hitAt<1.6){
   const age=elapsed-z.hitAt,rad=Math.hypot(x-z.hitX,y-z.hitY);
   const pulse=Math.sin(rad*75-age*23)*Math.exp(-age*3)*(1-smoothstep(0,1.6,age))*(z.ripple/40)*.0036*z.hitPower*pivotWeight;
   dx+=(relX+.0001)/l*pulse;dy+=(relY+.0001)/l*pulse;
 }
 if((z.flow||0)>0){const flow=(z.flow||0)*(z.autoEnv??1)/40*.008,theta=(z.flowAngle||0)*Math.PI/180;dx+=Math.cos(theta)*flow*Math.sin(elapsed*.7);dy+=Math.sin(theta)*flow*Math.sin(elapsed*.7)}
 return [clamp(dx,-.065,.065),clamp(dy,-.065,.065)];
}
function canvasWarpRegion(g,z,w,h,source=bitmap){
 const x0=clamp(z.x-z.rx-.10,0,1),y0=clamp(z.y-z.ry-.10,0,1),x1=clamp(z.x+z.rx+.10,0,1),y1=clamp(z.y+z.ry+.10,0,1);
 if(x1-x0<.001||y1-y0<.001)return;
 const nx=qualityScale<.8?7:11,ny=qualityScale<.8?8:13;
 const dx=(x1-x0)*w/nx,dy=(y1-y0)*h/ny;
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const X=x0*w+i*dx,Y=y0*h+j*dy,sw=Math.max(.5,dx+.75),sh=Math.max(.5,dy+.75);
   const u=(X+dx*.5)/w,v=(Y+dy*.5)/h,[mx,my]=cpuDeformation(z,u,v);
   const xs=clamp((X-mx*w)*renderWidth/w,0,Math.max(0,renderWidth-sw*renderWidth/w));
   const ys=clamp((Y-my*h)*renderHeight/h,0,Math.max(0,renderHeight-sh*renderHeight/h));
   g.drawImage(source,xs,ys,Math.min(renderWidth-xs,sw*renderWidth/w),Math.min(renderHeight-ys,sh*renderHeight/h),X,Y,sw,sh);
 }
}

function render(){
 if(!ready||!bitmap)return;
 const blinkChanged=updateBlinkScene();
 if(gl&&blinkChanged&&hiResActive)uploadHiResBlink();
 else if(gl&&blinkChanged){
  uploadBlinkTexture(gl.TEXTURE0,imageTex,blinkScene||tailPlate||bitmap);
  if(tailPlate)uploadBlinkTexture(gl.TEXTURE4,tailOriginalTex,blinkOriginal||bitmap);
 }
 if(gl){
   const zp=new Float32Array(LIMIT*4),mo=new Float32Array(LIMIT*4),fx=new Float32Array(LIMIT*4),tp=new Float32Array(LIMIT*4),pv=new Float32Array(LIMIT*4),fl=new Float32Array(LIMIT*4),sp=new Float32Array(LIMIT*4),sm=new Float32Array(LIMIT*4),cm=new Float32Array(LIMIT*4),bl=new Float32Array(LIMIT*4),bm=new Float32Array(LIMIT*4),pe=new Float32Array(LIMIT*4);
   const pu=new Float32Array(LIMIT*4);
   for(let i=0;i<zones.length;i++){
     const z=zones[i],dir=z.flowAngle*Math.PI/180;
     if(zoneOff(z))continue;// H-3: 숨긴 영역(12-16 소속 레이어가 안 보여 쉬는 영역도)은 움직임 값 0(없는 것처럼)
     zp.set([z.x,z.y,z.rx,z.ry],i*4);
     mo.set([z.motionX||0,z.motionY||0,z.motionScale||0,z.breathSpeed??1],i*4);
     const env=z.autoEnv??1;
     fx.set([z.breath/40*env,z.wave/40*env,z.twist/35*env,z.ripple/40],i*4);
     tp.set([z.hitX,z.hitY,elapsed-z.hitAt,z.hitPower],i*4);
     const turnC=z.rotAngle&&!z.pivotEnabled?(z.autoAxis==='tilt'?[z.x,z.y+z.ry*.85]:[z.x,z.y]):null;// 축을 안 찍은 회전의 중심
     pv.set([turnC?turnC[0]:z.pivotX??z.x,turnC?turnC[1]:z.pivotY??z.y,z.pivotEnabled?1:0,(z.pivotStrength??60)/100],i*4);
     fl.set([(z.flow||0)/40*.014*env,Math.cos(dir),Math.sin(dir),z.phase],i*4);
     const a=z.spine?.[0]||[z.x,z.y],b=z.spine?.[z.spine.length-1]||[z.x,z.y];
     sp.set([a[0],a[1],b[0],b[1]],i*4);
     // 2-M: 경계 띠가 접히지 않고 버티는 이동량(safe)과, 이 영역이 지금 낼 수 있는 이동량의 상한. 상한이 절반을 넘을 때만 셰이더가 거리 지도를 본다.
     const safe=Math.max(1,Math.round(Math.max(0,z.feather||0)*.63)*2.5)/TILE,reachR=Math.hypot(z.rx,z.ry)+.19;
     const bound=Math.hypot(z.motionX||0,z.motionY||0)+2*Math.hypot(z.physX||0,z.physY||0)+Math.abs(z.motionScale||0)*reachR+(.0105*z.breath/40+.006*z.wave/40+.023*z.twist/35*reachR)*env+.0036*z.ripple/40*(z.hitPower||0)+Math.hypot(z.spineTip?.[0]||0,z.spineTip?.[1]||0)+Math.hypot(z.spineMid?.[0]||0,z.spineMid?.[1]||0)+Math.hypot(z.branchTip?.[0]||0,z.branchTip?.[1]||0);
     sm.set([z.spineTip?.[0]||0,z.spineTip?.[1]||0,z.spine?.length>=2?1:0,bound>.5*safe?safe:0],i*4);
     cm.set([z.spineMid?.[0]||0,z.spineMid?.[1]||0,(z.pull??50)/100,z.rotAngle||0],i*4);
     pu.set([z.grabX??z.x,z.grabY??z.y,z.physX||0,z.physY||0],i*4);
     const ba=z.branch?.[0]||[z.x,z.y],bb=z.branch?.[z.branch.length-1]||[z.x,z.y];
     bl.set([ba[0],ba[1],bb[0],bb[1]],i*4);bm.set([z.branchTip?.[0]||0,z.branchTip?.[1]||0,z.branch?.length>=2?1:0,0],i*4);
     const ep=z.extraPivots||[];pe.set([ep[0]?.[0]??-1,ep[0]?.[1]??-1,ep[1]?.[0]??-1,ep[1]?.[1]??-1],i*4);
   }
   // 얼굴판은 얼굴 표정·홍조·빨개짐이 보일 때만(평소에는 기본판이 더 빠르다)
   const faceN=facePrepare(),hits=hitMarkUniform(),faceWant=faceSupported&&(faceN>0||hitMarkCount>0);
   const tailFace=faceWant&&tailPlate&&tailCutoutZones().length>0?faceTailProgram():null;
   const want=tailFace||(faceWant?programFace:programBase);
   if(program!==want){program=want;uni=want===programFaceTail?uniFaceTail:want===programFace?uniFace:uniBase}
   gl.useProgram(program);
   if(isFaceProgram()){gl.uniform2f(uni.imgSize,renderWidth,renderHeight);gl.uniform4fv(uni.hitMark,hits);gl.uniform1i(uni.hitCount,hitMarkCount)}
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,imageTex);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,maskTex);
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,baseMaskTex);
   gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,backgroundTex);
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,distTex);
   faceUpload();
   for(const [name,data] of [['zone',zp],['motion',mo],['fx',fx],['tap',tp],['pivot',pv],['flow',fl],['spine',sp],['spinemotion',sm],['chainMid',cm],['branchLine',bl],['branchMotion',bm],['pivotExtra',pe],['pull',pu]])if(uni[name])gl.uniform4fv(uni[name],data);
   const tl=tailPlate?tailCutoutZones().map(z=>zones.indexOf(z)):[];
   gl.uniform4f(uni.tailCutout,tl[0]??-1,tl[1]??-1,tl[2]??-1,tl[3]??-1);
   gl.uniform1f(uni.baseExclude,baseBackgroundExclude&&backgroundPlate?1:0);
   gl.uniform2f(uni.bodyCenter,...ambientBodyCenter());// 호흡의 중심 = 몸체의 가슴께(없으면 그림 가운데 조금 위)
   gl.uniform4f(uni.ambient,ambient.enabled?1:0,ambient.enabled?ambient.breath/100*motionCalm:0,ambient.enabled?ambient.sway/100*motionCalm:0,ambient.enabled?ambient.light/100:0);
   if(uni.aspect)gl.uniform1f(uni.aspect,renderWidth/Math.max(1,renderHeight));
   gl.uniform1f(uni.time,elapsed);gl.uniform1f(uni.ambT,gamePlayer?ambientClock:elapsed);gl.uniform1i(uni.count,zones.length);
   drawWithLayerFade();
   return;
 }
 if(!draw2d)return;
 const w=view.width,h=view.height;
 draw2d.clearRect(0,0,w,h);
 const cutouts=tailPlate?tailCutoutZones():[];
 const scene=blinkScene||tailPlate||bitmap;
 const b=ambient.enabled?ambient.breath/100*motionCalm:0,s=ambient.enabled?ambient.sway/100*motionCalm:0;
 const scale=1+MotionPhysics.wave(elapsed*1.40,-.30)*b*.0073;
 const separated=baseBackgroundExclude&&baseMaskCanvas&&backgroundPlate;
 const base=separated?getBase():null;
 if(base){
   draw2d.drawImage(tailBasePlate||backgroundPlate,0,0,w,h);
   if(!baseForegroundSource){
    baseForegroundSource=document.createElement('canvas');
    baseForegroundSource.width=renderWidth;baseForegroundSource.height=renderHeight;
    const source=baseForegroundSource.getContext('2d');
    source.drawImage(scene,0,0,renderWidth,renderHeight);
    source.globalCompositeOperation='destination-in';
    source.drawImage(baseMaskCanvas,0,0,renderWidth,renderHeight);
   }
   const fg=baseForegroundCache||(baseForegroundCache=document.createElement('canvas'));
   if(fg.width!==w||fg.height!==h){fg.width=w;fg.height=h}
   const p=fg.getContext('2d');
   p.clearRect(0,0,w,h);
   p.save();
   p.translate(w/2+MotionPhysics.wave(elapsed*.98)*s*w*.0036,h);
   p.scale(scale,scale);
   p.translate(-w/2,-h);
   if(hasLocalMotion(base))canvasWarpRegion(p,base,w,h,baseForegroundSource);
   else p.drawImage(baseForegroundSource,0,0,w,h);
   p.restore();
   applyCanvasLight(p,w,h,true);
   draw2d.drawImage(fg,0,0);
 }else{
   draw2d.save();draw2d.translate(w/2+MotionPhysics.wave(elapsed*.98)*s*w*.0036,h);draw2d.scale(scale,scale);draw2d.translate(-w/2,-h);
   draw2d.drawImage(scene,0,0,w,h);draw2d.restore();
 }

 for(let i=0;i<zones.length;i++){
   const z=zones[i];
   if(z===base||zoneOff(z)||cutouts.includes(z)||!hasLocalMotion(z))continue;
   let f=fallbacks[i];if(!f||f.width!==w||f.height!==h){f=document.createElement('canvas');f.width=w;f.height=h;fallbacks[i]=f}
   const g=f.getContext('2d');g.clearRect(0,0,w,h);
   canvasWarpRegion(g,z,w,h,scene);
   g.globalCompositeOperation='destination-in';g.drawImage(masks[i],0,0,w,h);
   g.globalCompositeOperation='source-over';draw2d.drawImage(f,0,0);
 }

 for(const cutout of cutouts){
   draw2d.save();
   draw2d.translate(w/2+MotionPhysics.wave(elapsed*.98)*s*w*.0036,h);
   draw2d.scale(scale,scale);
   draw2d.translate(-w/2,-h);
   canvasWarpRegion(draw2d,cutout,w,h,getTailSource(blinkOriginal||bitmap,cutout));
   draw2d.restore();
 }
 if(!base)applyCanvasLight(draw2d,w,h);
}

function hasLocalMotion(z){
 return Math.abs(z.motionX||0)+Math.abs(z.motionY||0)+Math.abs(z.motionScale||0)>=.00002||
  z.breath||z.wave||z.flow||z.twist||z.ripple||z.spine?.length||z.branch?.length;
}

function applyCanvasLight(g,w,h,foregroundOnly=false){
 if(!ambient.enabled||!ambient.light)return;
 const light=(.026*Math.sin(elapsed*.98)+.009*Math.sin(elapsed*.49+1))*ambient.light/100;
 g.save();
 if(foregroundOnly)g.globalCompositeOperation='source-atop';
 g.fillStyle=light<0?'#000':'#fff';
 g.globalAlpha=Math.abs(light);
 g.fillRect(0,0,w,h);
 g.restore();
}

