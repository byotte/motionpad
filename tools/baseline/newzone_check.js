#!/usr/bin/env node
// 12-12 버그 재현: 몸체·영역 여럿이 있을 때 '새 영역'으로 간략 범위지정·마술봉을 한 뒤 선택 범위 막대를 움직이면
// 새 영역이 사라지고 몸체 모양이 바뀌던 문제. 정상이면 몸체 넓이 그대로, 새 영역이 남는다.
//   node tools/baseline/newzone_check.js [motionpad.html]
'use strict';
const path=__dirname+'/';const os=require('os');
const { chromium } = require('playwright');const fs=require('fs');
const TARGET=require('path').resolve(process.argv[2]||__dirname+'/../../motionpad.html');const TMP=require('path').join(os.tmpdir(),'newzone.motionpad.json');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1200,height:900}});const page=await ctx.newPage();const errs=[];page.on('pageerror',e=>errs.push(String(e)));
await page.goto('file://'+TARGET);
const img='data:image/png;base64,'+fs.readFileSync(path+'fixtures/character.png').toString('base64');
const Z=(id,name,x,y,extra)=>Object.assign({id,name,kind:'ellipse',x,y,rx:.08,ry:.08},extra||{});
const proj={format:'motionpad-project',version:2,image:img,audio:null,zones:[Z('b','몸체',.5,.5,{isBase:true,rx:.4,ry:.45}),Z('a1','영역 1',.3,.3),Z('a2','영역 2',.7,.3),Z('a3','영역 3',.3,.7)],extra:{}};
fs.writeFileSync(TMP,JSON.stringify(proj));
await page.setInputFiles('#backupFile',TMP);await page.waitForSelector('.workspace:not([hidden])');await page.waitForTimeout(800);
const stats=()=>page.evaluate(()=>MotionPadDebug.maskStats());const fails=[];const check=async(label,want)=>{const z=await stats(),base=z.find(v=>v.name==='몸체');const ok=base&&base.count===83388&&z.length===want;console.log(ok?'OK  ':'FAIL',label,z.map(v=>v.name+':'+v.count).join(' '));if(!ok)fails.push(label)};const zs=()=>page.evaluate(()=>MotionPadDebug.maskStats().map(z=>`${z.name}:${z.count}`).join(' '));
console.log('처음',await zs());
await page.click('#newRegionBtn');await page.waitForTimeout(300);
await page.evaluate(()=>{const e=document.getElementById('encloseInput');if(!e.checked){e.checked=true;e.dispatchEvent(new Event('change'))}});
const r=await page.locator('#overlay').boundingBox();
const P=(x,y)=>[r.x+r.width*x,r.y+r.height*y];
await page.mouse.move(...P(.6,.6));await page.mouse.down();
for(const [x,y] of [[.8,.6],[.8,.8],[.6,.8],[.6,.62]])await page.mouse.move(...P(x,y),{steps:8});
await page.mouse.up();
await page.waitForFunction(()=>document.getElementById('outlineControls').dataset.ready==='1',null,{timeout:15000});await page.waitForTimeout(200);
console.log('그린 뒤',await zs());
for(const v of [30,60]){await page.evaluate(v=>{const e=document.getElementById('outlineRange');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},v);await page.waitForTimeout(400);await check('간략 범위지정 막대 '+v,5);}
// wand
await page.click('#newRegionBtn');await page.click('#wandMode');await page.waitForTimeout(300);
await page.mouse.click(...P(.75,.2));await page.waitForFunction(()=>document.getElementById('wandbar').dataset.ready==='1',null,{timeout:15000});
console.log('마술봉',await zs());
await page.evaluate(()=>{const e=document.getElementById('toleranceInput');e.value=Number(e.value)+10;e.dispatchEvent(new Event('input',{bubbles:true}))});await page.waitForTimeout(400);
await check('마술봉 막대',6);
await page.click('#wandCancel');await page.waitForTimeout(200);await check('마술봉 취소',5);
console.log('오류',errs.length,errs);await b.close();process.exit(fails.length||errs.length?1:0)})();
