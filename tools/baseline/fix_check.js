#!/usr/bin/env node
// 검수 오류 재현 시험(작업지시서 0-4). node tools/baseline/fix_check.js [대상.html] [e1 e2 e3 e4 e5 e6 ...]
// 항목을 안 주면 전부. 각 항목은 '정상이면 통과'로 적혀 있다(고치기 전에는 실패해야 한다).
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out/fix');
fs.mkdirSync(OUT, { recursive: true });
const argv = process.argv.slice(2), TARGET = path.resolve(argv.find(a => a.endsWith('.html')) || path.join(ROOT, 'motionpad.html'));
const ONLY = argv.filter(a => !a.endsWith('.html'));
const rafs = (p, n) => p.evaluate(n => new Promise(r => { let k = 0; const f = () => ++k >= n ? r() : requestAnimationFrame(f); requestAnimationFrame(f); }), n);
const dataURL = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const FIXTURE = path.join(__dirname, 'fixtures', 'character.png');
const ZONE = { name: '영역 1', kind: 'ellipse', x: .5, y: .45, rx: .15, ry: .12, strength: 26 };
const QUAD = path.join(OUT, 'quad2600.png');
if (!fs.existsSync(QUAD)) cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
W=2600;im=Image.new("RGB",(W,W))
for (x,y,c) in [(0,0,(220,30,30)),(1,0,(30,200,40)),(0,1,(30,60,220)),(1,1,(240,220,30))]: im.paste(c,(x*W//2,y*W//2,(x+1)*W//2,(y+1)*W//2))
im.save(sys.argv[1])`, QUAD]);
const EYE = (cx, cy) => ({ points: [{ x: cx - .05, y: cy }, { x: cx + .05, y: cy }, { x: cx, y: cy - .02 }, { x: cx, y: cy + .02 }], protection: [], cover: 24, curve: 0 });
function project(image, zones, extra) {
  return { format: 'motionpad-project', version: 2, image, audio: null, zones: zones || [], extra: Object.assign({
    blink: { eyes: [EYE(.62, .2), EYE(.85, .2)], speed: 100, interval: 1 },
    faces: { on: true, list: [{ mouth: { l: { x: .68, y: .32 }, r: { x: .8, y: .32 }, c: { x: .74, y: .34 } }, brows: [[{ x: .57, y: .15 }, { x: .67, y: .15 }], [{ x: .8, y: .15 }, { x: .9, y: .15 }]] }] },
    ambient: { enabled: true, breath: 0, sway: 0, face: '0:shy', faceAmt: 100 } }, extra || {}) };
}
async function openProject(page, proj, name) {
  const f = path.join(OUT, name + '.motionpad.json'); fs.writeFileSync(f, JSON.stringify(proj));
  await page.setInputFiles('#backupFile', f); await page.waitForSelector('.workspace:not([hidden])'); await rafs(page, 6);
  await page.evaluate(() => { for (const d of document.querySelectorAll('aside details:not(#materialPanel)')) d.open = true; }); await rafs(page, 2);
}
async function newPage(browser, vp) {
  const { isMobile, hasTouch, ...size } = vp || { width: 1200, height: 900 };
  const ctx = await browser.newContext({ viewport: size, isMobile: !!isMobile, hasTouch: !!hasTouch, acceptDownloads: true }), page = await ctx.newPage(), errors = [];
  await ctx.addInitScript(() => { try { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined }); } catch (_) {} });
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.goto('file://' + TARGET); page.errors = errors; return page;
}
const results = [];
const report = (id, ok, info) => { results.push({ id, ok }); console.log((ok ? '통과' : '실패'), id, info || ''); };
const tests = {

  // 착장 레이어(게임판 단계 A): 투명 PNG를 넣으면 바깥을 잘라 위치만 기억 · 그림에 합쳐짐 · 숨기기·되돌리기 · 프로젝트 파일 판 3 왕복 · 잘라내기에서 위치 따라감 · 옛 파일은 레이어 없음
  async ly(browser) {
    const LAYER = path.join(OUT, 'layer800.png');
    cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
im=Image.new("RGBA",(800,1000),(0,0,0,0))
im.paste((255,0,255,255),(200,500,400,700))
im.save(sys.argv[1])`, LAYER]);
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { id: 'a' })], {}), 'ly');
    const px = (x, y) => page.evaluate(([x, y]) => window.MotionPadDebug.dev.pixel(x, y), [x, y]);
    const L = () => page.evaluate(() => window.MotionPadDebug.dev.layers());
    const magenta = p => p && p[0] > 240 && p[1] < 15 && p[2] > 240;
    const before = await px(.375, .6);
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', LAYER);
    await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await rafs(page, 4);
    const l0 = (await L())[0], rectOk = Math.abs(l0.x - .25) < .01 && Math.abs(l0.y - .5) < .01 && Math.abs(l0.w - .25) < .01 && Math.abs(l0.h - .2) < .01;
    const on = await px(.375, .6), outside = await px(.1, .1);
    log.push(`상자 ${[l0.x, l0.y, l0.w, l0.h].map(v => v.toFixed(3))} id ${l0.id} 처음 ${l0.initial}`);
    // 숨기기 → 원래 그림, 되돌리기 → 다시 보임
    await page.click('#layerList input[type=checkbox]'); await page.waitForFunction(() => !window.MotionPadDebug.dev.layers()[0].visible); await rafs(page, 6);
    await page.waitForTimeout(300); const hidden = await px(.375, .6);
 await page.click('#undoBtn'); await page.waitForFunction(() => window.MotionPadDebug.dev.layers()[0]?.visible); await page.waitForTimeout(300);
    const back = await px(.375, .6);
    // 프로젝트 파일 저장 → 판 3, 레이어 든 채로 다시 열기
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('backupBtn').click())]);
    const saved = path.join(OUT, 'ly-saved.motionpad.json'); await dl.saveAs(saved);
    const sd = JSON.parse(fs.readFileSync(saved, 'utf8')), fileOk = sd.version === 3 && sd.extra.layers.length === 1 && /^data:image\/png/.test(sd.extra.layers[0].blob);
    await openProject(page, project(dataURL(FIXTURE), [], {}), 'ly-old'); const oldNone = (await L()).length === 0 && !magenta(await px(.375, .6));
    await page.setInputFiles('#backupFile', saved); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(300);
    const reopened = await px(.375, .6);
    // 잘라내기: 왼쪽 위 60%만 남기면 레이어 가운데(.375,.6)는 (.625,1.0)이 아니라 → 새 그림 기준 (.375/.6, .6/.6)=(.625,1) 경계라 위쪽 점(.3,.55)을 본다
    await page.evaluate(() => window.MotionPadDebug.dev.crop(0, 0, .6, .6)); await page.waitForTimeout(800); await rafs(page, 4);
    const cropped = await px(.3 / .6, .55 / .6), l1 = (await L())[0];
    log.push(`자른 뒤 상자 ${[l1.x, l1.y, l1.w, l1.h].map(v => v.toFixed(3))}`);
    const ok = rectOk && magenta(on) && !magenta(outside) && !magenta(hidden) && hidden.join() === before.join() && magenta(back) && fileOk && oldNone && magenta(reopened) && magenta(cropped) && Math.abs(l1.x - .25 / .6) < .01 && !page.errors.length;
    log.push(`보임 ${on} 숨김 ${hidden} 되돌림 ${back} 파일판3 ${fileOk} 옛파일 ${oldNone} 다시열기 ${reopened} 자른뒤 ${cropped}`);
    report('ly', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 허공 터치 무시(게임판 단계 B): 투명 배경 원화 + 바깥으로 나온 옷 레이어. 옷이 보이면 그 자리를 톡 치면 반응, 옷을 숨기면 같은 자리는 반응 없음, 몸 위는 그대로 반응
  async air(browser) {
    const BASE = path.join(OUT, 'air-base.png'), CLOTH = path.join(OUT, 'air-cloth.png');
    cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
b=Image.new("RGBA",(800,1000),(0,0,0,0));b.paste((230,200,180,255),(300,200,500,900));b.save(sys.argv[1])
c=Image.new("RGBA",(800,1000),(0,0,0,0));c.paste((60,90,200,255),(150,500,650,750));c.save(sys.argv[2])`, BASE, CLOTH]);
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(BASE), [Object.assign({}, ZONE, { id: 'a', x: .5, y: .62, rx: .4, ry: .2, strength: 40, auto: false })], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] }, ambient: { enabled: false, breath: 0, sway: 0, face: '', faceAmt: 50 } }), 'air');
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', CLOTH); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(300);

    const tap = async (x, y) => {
      await page.evaluate(() => document.getElementById('viewerBtn').click()); await rafs(page, 6);
      const box = await page.locator('#viewerStage canvas, #view').first().boundingBox();
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y); await rafs(page, 3);
      const z = await page.evaluate(() => window.MotionPadDebug.state().zones[0]);
      await page.keyboard.press('Escape'); await page.evaluate(() => document.getElementById('exitViewer')?.click()); await page.waitForTimeout(1600);
      return Math.hypot(z.mx, z.my);
    };
    const clothOn = await tap(.25, .62), body = await tap(.5, .62);
    await page.evaluate(() => document.getElementById('menuLayers').click()); await page.click('#layerList input[type=checkbox]');
    await page.waitForFunction(() => !window.MotionPadDebug.dev.layers()[0].visible); await page.waitForTimeout(400);
    const clothOff = await tap(.25, .62), body2 = await tap(.5, .62);
    log.push(`옷 위 ${clothOn.toFixed(4)} · 몸 ${body.toFixed(4)} · 옷 숨긴 빈자리 ${clothOff.toFixed(4)} · 몸 ${body2.toFixed(4)}`);
    const ok = clothOn > .001 && body > .001 && clothOff < 1e-6 && body2 > .001 && !page.errors.length;
    report('air', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 레이어 전환(게임판 단계 C): 페이드 중간에는 옷 자리가 전/후 색의 중간, 옷 밖 인물 자리는 그대로, 끝나면 옷이 사라진 그림 · 반짝은 반짝이가 생김 · 전환 뒤 다시 나타나기
  async fade(browser) {
    const LAYER = path.join(OUT, 'layer800.png');
    if (!fs.existsSync(LAYER)) cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
im=Image.new("RGBA",(800,1000),(0,0,0,0))
im.paste((255,0,255,255),(200,500,400,700))
im.save(sys.argv[1])`, LAYER]);
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(FIXTURE), [], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] }, ambient: { enabled: false, breath: 0, sway: 0, face: '', faceAmt: 50 } }), 'fade');
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', LAYER); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(400);
 await rafs(page, 6);
    // 화면 캔버스에서 그림 기준 (x,y) 색
    const view = (x, y) => page.evaluate(([x, y]) => { const v = document.getElementById('view'), r = v.getBoundingClientRect(), s = document.getElementById('surface').getBoundingClientRect();
      const c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.drawImage(v, 0, 0);
      return [...g.getImageData(Math.round(x * (v.width - 1)), Math.round(y * (v.height - 1)), 1, 1).data].slice(0, 3); }, [x, y]);
    const on = await view(.3, .6), body0 = await view(.6, .3);
    const id = (await page.evaluate(() => window.MotionPadDebug.dev.layers()))[0].id;
    await page.evaluate(id => { window.__fade = window.MotionPadDebug.dev.transition([{ id, visible: false }], 'fade', 3000); }, id);
    await page.waitForFunction(() => window.MotionPadDebug.dev.fading()); await page.waitForTimeout(1500);
    const mid = await view(.3, .6), bodyMid = await view(.6, .3);
    await page.evaluate(() => window.__fade); await rafs(page, 4);
    const off = await view(.3, .6), stillFading = await page.evaluate(() => window.MotionPadDebug.dev.fading());
    await page.evaluate(id => { window.__fade = window.MotionPadDebug.dev.transition([{ id, visible: true }], 'sparkle', 600); }, id);
    await page.waitForTimeout(250); const spark = await page.evaluate(() => window.MotionPadDebug.dev.sparkleCount());
    await page.evaluate(() => window.__fade); await rafs(page, 4); const back = await view(.3, .6);
    const between = mid.every((v, i) => v > Math.min(on[i], off[i]) + 5 && v < Math.max(on[i], off[i]) - 5 || Math.abs(on[i] - off[i]) < 30);
    const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);
    log.push(`옷 ${on} · 중간 ${mid} · 끝 ${off} · 인물 ${body0}/${bodyMid} · 반짝이 ${spark} · 다시 ${back}`);
    const ok = on[0] > 240 && on[1] < 15 && between && !(off[0] > 240 && off[1] < 15) && same(body0, bodyMid) && !stillFading && spark > 0 && same(back, on) && !page.errors.length;
    report('fade', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 12-14 안경 레이어: 감긴 눈꺼풀이 안경테를 끌고 내려오지 않는다(눈꺼풀은 맨몸으로, 레이어는 그 위에 그대로)
  async blinkcover(browser) {
    const BASE = path.join(OUT, 'bc-base.png'), GL = path.join(OUT, 'bc-glasses.png');
    cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image, ImageDraw
b=Image.new("RGBA",(400,400),(230,200,180,255));d=ImageDraw.Draw(b)
d.rectangle((160,201,240,214),fill=(250,250,250,255));d.ellipse((188,201,212,214),fill=(60,40,30,255))
d.line((160,200,240,200),fill=(90,60,50,255),width=2);d.line((160,215,240,215),fill=(150,110,100,255),width=1);b.save(sys.argv[1])
g=Image.new("RGBA",(400,400),(0,0,0,0));d=ImageDraw.Draw(g);d.rectangle((140,195,260,225),outline=(20,40,200,255),width=3);g.save(sys.argv[2])`, BASE, GL]);
    const page = await newPage(browser), P = (x, y) => ({ x: x / 400, y: y / 400 });
    await openProject(page, project(dataURL(BASE), [], { blink: { eyes: [{ points: [P(160, 207), P(240, 207), P(200, 200), P(200, 215)], protection: [], cover: 24, curve: 0 }], speed: 100, interval: 4.5 } }), 'blinkcover');
    const closed = () => page.evaluate(() => { const D = window.MotionPadDebug.dev; return [D.blinkClosed(0, .5, 196.5 / 400), D.blinkClosed(0, .5, 207 / 400), D.blinkClosed(0, 141 / 400, 207 / 400)]; });
    const bare = await closed();
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', GL); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(600);
    const worn = await closed();
    const blue = p => p && p[2] > 150 && p[0] < 80, skin = p => p && p[0] > 180 && p[2] < 200 && p[2] > 120;
    const ok = !blue(bare[0]) && skin(bare[1]) && blue(worn[0]) && skin(worn[1]) && blue(worn[2]) && !page.errors.length;
    report('blinkcover', ok, `맨몸 감은 눈 테 자리 ${bare[0]} · 눈 ${bare[1]} → 안경 쓴 뒤 테 ${worn[0]} · 눈 ${worn[1]} · 옆 테 ${worn[2]}` + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 12-14 옷 위 빨개짐·갈라짐 빼기: 맨몸 영역(빨개짐)을 옷 레이어 위·맨살 위 두 곳에서 때린다. 옷 위는 그대로, 맨살은 붉게, 옷을 끄면 그 자리도 붉게.
  async redcover(browser) {
    const BASE = path.join(OUT, 'red-base.png'), CLOTH = path.join(OUT, 'red-cloth.png');
    cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
b=Image.new("RGBA",(800,1000),(0,0,0,0));b.paste((200,200,200,255),(200,100,600,900));b.save(sys.argv[1])
c=Image.new("RGBA",(800,1000),(0,0,0,0));c.paste((150,150,150,255),(200,500,600,900));c.save(sys.argv[2])`, BASE, CLOTH]);
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(BASE), [Object.assign({}, ZONE, { id: 'a', name: 'body', x: .5, y: .5, rx: .25, ry: .4, strength: 0, hitMark: 'red', hitMarkSize: 40 })], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] } }), 'redcover');
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', CLOTH); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(500);
    const px = (x, y) => page.evaluate(([x, y]) => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.drawImage(v, 0, 0); return [...g.getImageData(Math.round(x * (v.width - 1)), Math.round(y * (v.height - 1)), 1, 1).data]; }, [x, y]);
    const redness = p => p[0] - (p[1] + p[2]) / 2;
    const hit = () => page.evaluate(() => { for (let k = 0; k < 3; k++) { window.MotionPadDebug.dev.markHit('body', .5, .3); window.MotionPadDebug.dev.markHit('body', .5, .7); } });
    const skin0 = await px(.5, .3), cloth0 = await px(.5, .7);
    await hit(); await page.waitForTimeout(120);
    const skin1 = await px(.5, .3), cloth1 = await px(.5, .7);
    await page.screenshot({ path: path.join(OUT, 'redcover-on.png') });
    // 옷 끄기 → 같은 자리가 붉어진다
    await page.evaluate(() => { const c = document.querySelector('#layerList .layerEye input'); c.click(); }); await page.waitForFunction(() => !window.MotionPadDebug.dev.layers()[0].visible); await page.waitForTimeout(600);
    await hit(); await page.waitForTimeout(120);
    const clothOff = await px(.5, .7);
    // 갈라짐 가림 판: 옷이 켜져 있을 때 옷 자리는 빠진다
    const crack = await page.evaluate(() => { document.querySelector('#layerList .layerEye input').click(); return new Promise(r => setTimeout(() => { const D = window.MotionPadDebug.dev; r([D.crackAlpha('body', .5, .3), D.crackAlpha('body', .5, .7)]); }, 600)); });
    log.push(`맨살 ${redness(skin0).toFixed(0)}→${redness(skin1).toFixed(0)} · 옷 ${redness(cloth0).toFixed(0)}→${redness(cloth1).toFixed(0)} · 옷 끈 뒤 ${redness(clothOff).toFixed(0)} · 갈라짐 판 맨살/옷 ${crack}`);
    const ok = redness(skin1) > redness(skin0) + 15 && Math.abs(redness(cloth1) - redness(cloth0)) < 4 && redness(clothOff) > redness(cloth0) + 15 && crack[0] > 200 && crack[1] === 0 && !page.errors.length;
    report('redcover', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 12-16 영역의 소속 레이어: 그 레이어가 보일 때만 터치·움직임. 위 레이어가 덮은 자리는 아래 영역이 받고, 다 덮이면 쉰다.
  // 터치 파일에는 지금 모습을 굽고, 레이어 ID를 바꾸면 따라가고, 레이어를 지우면(확인창) 본체 소속으로 돌아간다. 저장 파일에 담긴다.
  async zl(browser) {
    const BASE = path.join(OUT, 'zl-base.png'), MOLE = path.join(OUT, 'zl-mole.png'), CLOTH = path.join(OUT, 'zl-cloth.png'), COAT = path.join(OUT, 'zl-coat.png');
    cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
b=Image.new("RGBA",(800,1000),(0,0,0,0));b.paste((200,200,200,255),(200,100,600,900));b.save(sys.argv[1])
m=Image.new("RGBA",(800,1000),(0,0,0,0));m.paste((60,40,40,255),(370,610,430,690));m.save(sys.argv[2])
c=Image.new("RGBA",(800,1000),(0,0,0,0));c.paste((150,150,150,255),(200,650,600,900));c.save(sys.argv[3])
k=Image.new("RGBA",(800,1000),(0,0,0,0));k.paste((90,90,160,255),(200,500,600,900));k.save(sys.argv[4])`, BASE, MOLE, CLOTH, COAT]);
    const page = await newPage(browser), log = [], D = 'window.MotionPadDebug.dev';
    await openProject(page, project(dataURL(BASE), [Object.assign({}, ZONE, { id: 'a', name: 'body', x: .5, y: .5, rx: .25, ry: .4 }), Object.assign({}, ZONE, { id: 'b', name: 'mole', x: .5, y: .65, rx: .06, ry: .05 })], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] } }), 'zl');
    const ev = (f, a) => page.evaluate(f, a);
    const rowHidden0 = await ev(() => { document.querySelectorAll('#zoneList .zoneItem')[1].click(); return document.getElementById('zoneLayerRow').hidden; });
    await ev(() => document.getElementById('menuLayers').click());
    for (const [f, n] of [[MOLE, 1], [CLOTH, 2]]) { await page.setInputFiles('#layerFile', f); await page.waitForFunction(n => window.MotionPadDebug.dev.layers().length === n, n); await page.waitForTimeout(400); }
    const opts = await ev(() => { const r = document.getElementById('zoneLayerRow'); return r.hidden ? null : [...document.querySelectorAll('#zoneLayerInput option')].map(o => o.value); });
    await ev(() => { const s = document.getElementById('zoneLayerInput'); s.value = 'zl-mole'; s.dispatchEvent(new Event('change')); }); await rafs(page, 4);
    const state = () => ev(() => { const d = window.MotionPadDebug.dev; return { up: d.hitName(.5, .62), down: d.hitName(.5, .68), rest: d.resting().join(), dim: document.querySelectorAll('#zoneList .zoneItem')[1].classList.contains('zoneResting') }; });
    const eye = id => ev(id => document.querySelector(`#layerList .layerEye input[aria-label^="${id} "]`).click(), id);
    const s1 = await state(); log.push('일부 덮임 ' + JSON.stringify(s1));
    await eye('zl-mole'); await page.waitForFunction(() => !window.MotionPadDebug.dev.layers()[0].visible); await page.waitForTimeout(500); await rafs(page, 3);
    const s2 = await state(); log.push('점 끔 ' + JSON.stringify(s2));
    await eye('zl-mole'); await page.waitForFunction(() => window.MotionPadDebug.dev.layers()[0].visible); await page.waitForTimeout(500);
    await page.setInputFiles('#layerFile', COAT); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 3); await page.waitForTimeout(500); await rafs(page, 3);
    const s3 = await state(); log.push('외투로 다 덮임 ' + JSON.stringify(s3));
    const tzCovered = (await ev(() => window.MotionPadDebug.dev.touchZones()))[1];
    await eye('zl-coat'); await page.waitForFunction(() => !window.MotionPadDebug.dev.layers()[2].visible); await page.waitForTimeout(500); await rafs(page, 3);
    const s4 = await state(); log.push('외투 벗음 ' + JSON.stringify(s4));
    const tzPart = (await ev(() => window.MotionPadDebug.dev.touchZones()))[1];
    const [dl] = await Promise.all([page.waitForEvent('download'), ev(() => document.getElementById('backupBtn').click())]);
    const saved = path.join(OUT, 'zl-saved.motionpad.json'); await dl.saveAs(saved);
    const sd = JSON.parse(fs.readFileSync(saved, 'utf8')), fileOk = sd.zones[1].layer === 'zl-mole' && sd.zones[0].layer === '' && !('layerOpen' in sd.zones[1]);
    // 레이어 ID 바꾸기 → 따라감, 지우기 → 확인창에 영역 이름, 본체로
    await ev(() => { const i = document.querySelector('#layerList .layerEye input[aria-label^="zl-mole "]').closest('.layerRow').querySelector('.layerId'); i.value = 'dot'; i.dispatchEvent(new Event('change')); }); await page.waitForTimeout(300);
    const renamed = (await ev(() => window.MotionPadDebug.dev.zoneLayers()))[1];
    await ev(() => document.querySelector('#layerList .layerEye input[aria-label^="dot "]').closest('.layerRow').querySelector('.layerSub .btn').click());
    await page.waitForSelector('#confirmDialog[open]'); const msg = await ev(() => document.getElementById('confirmMessage').textContent);
    await page.click('#confirmOk'); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 2); await page.waitForTimeout(500);
    const afterDel = (await ev(() => window.MotionPadDebug.dev.zoneLayers()))[1], s5 = await state();
    // 터치 파일처럼 구운 영역(레이어 없음)을 열면 덮였던 자리는 여전히 아래 영역이 받는다
    const tz = await ev(() => window.MotionPadDebug.dev.touchZones());
    await openProject(page, project(dataURL(BASE), [tz[0], Object.assign({}, tz[1], { layerOpen: tzPart.layerOpen })], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] } }), 'zl-touch');
    const s6 = await ev(() => { const d = window.MotionPadDebug.dev; return { up: d.hitName(.5, .62), down: d.hitName(.5, .68) }; });
    log.push(`소속 칸 처음 숨김 ${rowHidden0} · 칸 ${opts} · 터치 파일(덮임) hidden ${tzCovered.hidden} layer '${tzCovered.layer}' · 터치 파일(일부) runs ${tzPart.layerOpen?.length} hidden ${tzPart.hidden} · 저장 ${fileOk} · 이름 바꿈 ${renamed} · 삭제 뒤 '${afterDel}' ${JSON.stringify(s5)} · 구운 영역 ${JSON.stringify(s6)}`);
    const ok = rowHidden0 && opts && opts.join() === ',zl-cloth,zl-mole'
      && s1.up === 'mole' && s1.down === 'body' && !s1.rest && !s1.dim
      && s2.up === 'body' && s2.rest === 'mole' && s2.dim
      && s3.up === 'body' && s3.rest === 'mole' && s3.dim
      && s4.up === 'mole' && s4.down === 'body' && !s4.rest && !s4.dim
      && tzCovered.hidden === true && tzCovered.layer === '' && tzPart.hidden === false && tzPart.layerOpen?.length > 0
      && fileOk && renamed === 'dot' && /mole/.test(msg) && /본체/.test(msg) && afterDel === '' && s5.up === 'mole' && s5.down === 'mole' && s6.up === 'mole' && s6.down === 'body' && !page.errors.length;
    report('zl', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 12-16 skin 재질을 고른 레이어는 붉어짐을 막지 않는다(옷 위에 얹어도 맨 위가 정함). 재질 이름을 바꾸면 바로 반영
  async redskin(browser) {
    const BASE = path.join(OUT, 'rs-base.png'), CLOTH = path.join(OUT, 'rs-cloth.png'), HEAD = path.join(OUT, 'rs-head.png');
    cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
b=Image.new("RGBA",(800,1000),(0,0,0,0));b.paste((200,200,200,255),(200,100,600,900));b.save(sys.argv[1])
c=Image.new("RGBA",(800,1000),(0,0,0,0));c.paste((150,150,150,255),(200,500,600,900));c.save(sys.argv[2])
h=Image.new("RGBA",(800,1000),(0,0,0,0));h.paste((210,190,180,255),(300,550,500,700));h.save(sys.argv[3])`, BASE, CLOTH, HEAD]);
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(BASE), [Object.assign({}, ZONE, { id: 'a', name: 'body', x: .5, y: .5, rx: .25, ry: .4, strength: 0, hitMark: 'red', hitMarkSize: 40 })], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] } }), 'redskin');
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', CLOTH); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(400);
    await page.setInputFiles('#layerFile', HEAD); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 2); await page.waitForTimeout(500);
    const setName = name => page.evaluate(n => { const i = document.querySelector('#matList .layerId'); i.value = n; i.dispatchEvent(new Event('change')); }, name);
    await page.evaluate(() => document.getElementById('matAdd').click()); await setName('skin');
    await page.evaluate(() => { const s = document.querySelector('#layerList .layerMat[aria-label^="rs-head"]'); s.value = '1'; s.dispatchEvent(new Event('change')); }); await page.waitForTimeout(300);
    const px = (x, y) => page.evaluate(([x, y]) => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.drawImage(v, 0, 0); return [...g.getImageData(Math.round(x * (v.width - 1)), Math.round(y * (v.height - 1)), 1, 1).data]; }, [x, y]);
    const redness = p => p[0] - (p[1] + p[2]) / 2;
    const hit = () => page.evaluate(() => { for (let k = 0; k < 3; k++) { window.MotionPadDebug.dev.markHit('body', .5, .62); window.MotionPadDebug.dev.markHit('body', .5, .82); } });
    const head0 = await px(.5, .62), cloth0 = await px(.5, .82);
    await hit(); await page.waitForTimeout(120);
    const head1 = await px(.5, .62), cloth1 = await px(.5, .82);
    await page.screenshot({ path: path.join(OUT, 'redskin-on.png') });
    const crack = await page.evaluate(() => { const D = window.MotionPadDebug.dev; return [D.crackAlpha('body', .5, .62), D.crackAlpha('body', .5, .82)]; });
    // 재질 이름을 cloth로 → 헤드도 옷처럼 막힌다
    await setName('cloth'); await page.waitForTimeout(1500);
    const headWait = await px(.5, .62);
    await hit(); await page.waitForTimeout(120);
    const headCloth = await px(.5, .62);
    log.push(`skin 헤드 ${redness(head0).toFixed(0)}→${redness(head1).toFixed(0)} · 옷 ${redness(cloth0).toFixed(0)}→${redness(cloth1).toFixed(0)} · 갈라짐 판 헤드/옷 ${crack} · 이름 cloth 뒤 헤드 ${redness(headWait).toFixed(0)}→${redness(headCloth).toFixed(0)}`);
    const ok = redness(head1) > redness(head0) + 15 && Math.abs(redness(cloth1) - redness(cloth0)) < 4 && crack[0] > 200 && crack[1] === 0 && redness(headCloth) < redness(headWait) + 4 && !page.errors.length;
    report('redskin', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 12-10 재질·소리 상자: 내 소리 2개, 재질 skin(색으로 채우기)·cloth(칠하기), 손가락 아래 재질·레이어, 레이어 재질, 되돌리기, 저장 왕복, 자르기
  async mat(browser) {
    const BASE = path.join(OUT, 'mat-base.png'), CLOTH = path.join(OUT, 'mat-cloth.png'), A = path.join(OUT, 'hit.wav'), B = path.join(OUT, 'rub.wav');
    cp.execFileSync('python3', ['-I', '-c', `
import sys,wave,struct,math
from PIL import Image
b=Image.new("RGBA",(800,1000),(0,0,0,0));b.paste((230,200,180,255),(300,200,500,900));b.save(sys.argv[1])
c=Image.new("RGBA",(800,1000),(0,0,0,0));c.paste((60,90,200,255),(150,500,650,750));c.save(sys.argv[2])
for f,k in ((sys.argv[3],6),(sys.argv[4],11)):
  w=wave.open(f,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(22050);w.writeframes(b''.join(struct.pack('<h',int(8000*math.sin(i/k))) for i in range(2205)));w.close()`, BASE, CLOTH, A, B]);
    const page = await newPage(browser), log = [], D = 'window.MotionPadDebug.dev';
    await openProject(page, project(dataURL(BASE), [Object.assign({}, ZONE, { id: 'a', name: 'body', x: .5, y: .55, rx: .3, ry: .4 })], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] } }), 'mat');
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', CLOTH); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(500);

    await page.setInputFiles('#sfxFile', [A, B]); await page.waitForTimeout(200);
    const snd = await page.evaluate(() => window.MotionPadDebug.dev.sounds());
    await page.evaluate(() => { const s = document.getElementById('sfxTypeInput'); s.value = 'wood'; s.dispatchEvent(new Event('change')); });
    await page.evaluate(() => { const d = document.getElementById('materialPanel'); d.parentElement.closest('details').open = true; d.open = true; }); await page.waitForTimeout(150);
    const mode1 = await page.evaluate(() => window.MotionPadDebug.dev.mode());
    await page.click('#matAdd'); await page.click('#matAdd');
    await page.evaluate(ids => { document.querySelectorAll('#matList .matSfx').forEach((s, i) => { s.value = ids[i]; s.dispatchEvent(new Event('change')); }); }, snd.map(s => s.id));
    const box = await page.locator('#overlay').boundingBox(), at = (x, y) => [box.x + x * box.width, box.y + y * box.height];
    // skin: 색으로 채우기(맨살 위쪽)
    await page.locator('#matList .matSwatch').nth(0).click(); await page.click('label:has(> input[name="matTool"][value="fill"])');
    await page.mouse.click(...at(.5, .3)); await rafs(page, 2);
    // cloth: 칠하기(옷 위를 가로로)
    await page.locator('#matList .matSwatch').nth(1).click(); await page.click('label:has(> input[name="matTool"][value="paint"])');
    await page.mouse.move(...at(.25, .62)); await page.mouse.down(); for (let k = 1; k <= 10; k++) await page.mouse.move(...at(.25 + .5 * k / 10, .62)); await page.mouse.up(); await rafs(page, 2);
    const overlayOn = await page.evaluate(([x, y]) => { const o = document.getElementById('overlay'); return o.getContext('2d').getImageData(Math.round(x * o.width), Math.round(y * o.height), 1, 1).data[3]; }, [.25, .62]);
    await page.screenshot({ path: path.join(OUT, 'mat-panel.png') });
    await page.evaluate(() => document.getElementById('soundDialog').showModal()); await rafs(page, 2); await page.locator('#soundDialog').screenshot({ path: path.join(OUT, 'mat-sounds.png') }); await page.evaluate(() => document.getElementById('soundDialog').close());
    const P = (x, y) => page.evaluate(([x, y]) => window.MotionPadDebug.dev.pick(x, y), [x, y]), S = (x, y) => page.evaluate(([x, y]) => window.MotionPadDebug.dev.soundFor('body', x, y), [x, y]);
    const skin = await P(.5, .3), cloth = await P(.3, .62), bare = await P(.5, .85);
    const sSkin = await S(.5, .3), sCloth = await S(.3, .62), sBare = await S(.5, .85);
    log.push(`모드 ${mode1} · 맨살 ${JSON.stringify(skin)} ${sSkin} · 옷 ${JSON.stringify(cloth)} ${sCloth} · 칠 안 함 ${JSON.stringify(bare)} ${sBare} · 칠 보임 ${overlayOn}`);
    // 레이어 재질 = skin → 옷 위도 skin, 되돌리면 cloth
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.evaluate(() => { const s = document.querySelector('#layerList .layerMat'); s.value = '1'; s.dispatchEvent(new Event('change')); }); await page.waitForTimeout(200);

    const lay = await P(.3, .62);
    await page.evaluate(() => document.getElementById('undoBtn').click()); await page.waitForTimeout(300);
    const undone = await P(.3, .62);
    log.push(`레이어 재질 ${JSON.stringify(lay)} · 되돌림 ${JSON.stringify(undone)}`);
    // 저장 왕복
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('backupBtn').click())]);
    const saved = path.join(OUT, 'mat-saved.motionpad.json'); await dl.saveAs(saved);
    const sd = JSON.parse(fs.readFileSync(saved, 'utf8'));
    const fileOk = sd.extra.sounds.length === 2 && sd.extra.sounds.every(s => /^data:audio\//.test(s.blob)) && sd.extra.materials.list.length === 2 && sd.extra.materials.runs.length > 2;
    await openProject(page, project(dataURL(BASE), [], {}), 'mat-old');
    const cleared = await page.evaluate(() => ({ m: window.MotionPadDebug.dev.materials().list.length, s: window.MotionPadDebug.dev.sounds().length }));
    await page.setInputFiles('#backupFile', saved); await page.waitForFunction(() => window.MotionPadDebug.dev.materials().list.length === 2); await page.waitForTimeout(400);
    const re = await P(.5, .3), reS = await S(.3, .62);
    const reOpts = await page.evaluate(() => document.querySelectorAll('#layerList .layerMat option').length);// 12-16 다시 연 뒤 레이어 재질 칸에 재질 2개 + '재질 없음'
    // 자르기: 위 60%만 → 맨살(.5,.3)은 (.5,.5)로
    await page.evaluate(() => window.MotionPadDebug.dev.crop(0, 0, 1, .6)); await page.waitForTimeout(800);
    const cr = await P(.5, .3 / .6);
    log.push(`파일 ${fileOk} · 옛 파일 비움 ${JSON.stringify(cleared)} · 다시 열기 ${JSON.stringify(re)} ${reS} 레이어 재질 칸 ${reOpts} · 자른 뒤 ${JSON.stringify(cr)}`);
    // 터치 파일: 레이어는 그림에 합쳐지므로 레이어 재질(cloth)이 칠에 구워져 들어간다. 내 소리 2개도.
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.evaluate(() => { const s = document.querySelector('#layerList .layerMat'); s.value = '2'; s.dispatchEvent(new Event('change')); }); await page.waitForTimeout(200);

    await page.evaluate(() => document.getElementById('touchDialog').showModal());
    const [tdl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.evaluate(() => document.getElementById('touchExportBtn').click())]);
    const tf = path.join(OUT, 'mat-touch.html'); await tdl.saveAs(tf);
    const tp = await newPage(browser); await tp.goto('file://' + tf); await tp.waitForFunction(() => window.MotionPadDebug?.dev.materials().list.length === 2, null, { timeout: 30000 }); await tp.waitForTimeout(300);
    const tPick = await tp.evaluate(() => [window.MotionPadDebug.dev.pick(.3, .55 / .6), window.MotionPadDebug.dev.pick(.5, .5), window.MotionPadDebug.dev.sounds().length, window.MotionPadDebug.dev.crackAlpha('body', .3, .55 / .6), window.MotionPadDebug.dev.crackAlpha('body', .5, .5)]);
    log.push(`터치 파일 ${JSON.stringify(tPick)}`);
    const touchOk = tPick[0].material === 'cloth' && !tPick[0].layer && tPick[1].material === 'skin' && tPick[2] === 2 && tPick[3] === 0 && tPick[4] > 200 && !tp.errors.length;// 3·4: 옷 자리는 빨개짐·갈라짐 빠짐(구워 넣은 칸)
    await tp.context().close();
    const ok = snd.length === 2 && mode1 === 'material' && skin.material === 'skin' && !skin.layer && cloth.material === 'cloth' && cloth.layer && !bare.material &&
      sSkin === snd[0].id && sCloth === snd[1].id && sBare === 'wood' && overlayOn > 0 && lay.material === 'skin' && undone.material === 'cloth' &&
      fileOk && cleared.m === 0 && cleared.s === 0 && re.material === 'skin' && reS === snd[1].id && reOpts === 3 && cr.material === 'skin' && touchOk && !page.errors.length;
    report('mat', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 게임 장면 내보내기에 불러온 효과음 파일(타격음 등)이 담긴다: 옛 sfx 한 칸 → extra.sounds[0], extra.sfxType = 그 id
  async scenesfx(browser) {
    const HIT = path.join(OUT, 'hit.wav');
    cp.execFileSync('python3', ['-I', '-c', `
import sys,wave,struct,math
w=wave.open(sys.argv[1],'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(22050)
w.writeframes(b''.join(struct.pack('<h',int(8000*math.sin(i/6))) for i in range(2205)));w.close()`, HIT]);
    const page = await newPage(browser);
    const proj = Object.assign(project(dataURL(FIXTURE), [Object.assign({}, ZONE, { id: 'a', name: 'head' })], { sfxType: 'file', projectName: 'sfxtest' }), { sfx: 'data:audio/wav;base64,' + fs.readFileSync(HIT).toString('base64'), sfxName: 'hit.wav' });
    await openProject(page, proj, 'scenesfx');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('menuGameScene').click())]);
    const d = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    // 12-10: 예전 '불러온 효과음'(sfx·file)은 소리 상자(extra.sounds)로 옮겨져 담긴다
    const s0 = (d.extra.sounds || [])[0] || {};
    const ok = String(s0.blob).startsWith('data:audio/') && s0.name === 'hit.wav' && d.extra.sfxType === s0.id && !d.audio;
    report('scenesfx', ok && !page.errors.length, `내 소리 ${String(s0.blob).slice(0, 24)}… · 이름 ${s0.name} · 전체 효과음 ${d.extra.sfxType}` + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 투명 배경 출력(게임판 단계 D, 주소 ?transparent=1): 투명 원화의 바깥은 화면에서도 투명, 몸은 불투명, 옷 레이어 페이드 중간은 반투명, 빈자리 채우기 영역이 있어도 바깥은 투명
  async alpha(browser) {
    const BASE = path.join(OUT, 'air-base.png'), CLOTH = path.join(OUT, 'air-cloth.png');
    cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
b=Image.new("RGBA",(800,1000),(0,0,0,0));b.paste((230,200,180,255),(300,200,500,900));b.save(sys.argv[1])
c=Image.new("RGBA",(800,1000),(0,0,0,0));c.paste((60,90,200,255),(150,500,650,750));c.save(sys.argv[2])`, BASE, CLOTH]);
    const page = await newPage(browser), log = [];
    await page.goto('file://' + TARGET + '?transparent=1');
    await openProject(page, project(dataURL(BASE), [Object.assign({}, ZONE, { id: 'a', x: .5, y: .3, rx: .1, ry: .08, strength: 30, tailCutout: true })], { blink: { eyes: [], speed: 100, interval: 4.5 }, faces: { on: false, list: [] }, ambient: { enabled: false, breath: 0, sway: 0, face: '', faceAmt: 50 } }), 'alpha');
    await page.evaluate(() => document.getElementById('menuLayers').click());
    await page.setInputFiles('#layerFile', CLOTH); await page.waitForFunction(() => window.MotionPadDebug.dev.layers().length === 1); await page.waitForTimeout(600);
 await rafs(page, 6);
    const view = (x, y) => page.evaluate(([x, y]) => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.drawImage(v, 0, 0);
      return [...g.getImageData(Math.round(x * (v.width - 1)), Math.round(y * (v.height - 1)), 1, 1).data]; }, [x, y]);
    const out = await view(.08, .1), body = await view(.5, .45), cloth = await view(.25, .62), nearTail = await view(.3, .3);
    const id = (await page.evaluate(() => window.MotionPadDebug.dev.layers()))[0].id;
    await page.evaluate(id => { window.__f = window.MotionPadDebug.dev.transition([{ id, visible: false }], 'fade', 3000); }, id);
    await page.waitForFunction(() => window.MotionPadDebug.dev.fading()); await page.waitForTimeout(1500); const mid = await view(.25, .62);
    await page.evaluate(() => window.__f); await rafs(page, 4); const gone = await view(.25, .62);
    log.push(`바깥 ${out} · 몸 ${body} · 옷 ${cloth} · 빈자리 영역 옆 ${nearTail} · 페이드 중 ${mid} · 끝 ${gone}`);
    const ok = out[3] === 0 && body[3] === 255 && Math.abs(body[0] - 230) < 6 && cloth[3] === 255 && Math.abs(cloth[2] - 200) < 6 && nearTail[3] < 8 && mid[3] > 20 && mid[3] < 235 && Math.abs(mid[2] - 200) < 12 && gone[3] === 0 && !page.errors.length;
    report('alpha', ok, log.join(' · ') + (page.errors[0] ? ' 오류 ' + page.errors[0] : ''));
    await page.context().close();
  },

  // 그림 크기·자르기 창: 크기 바꾸기 50% → 되돌리기 → 다시 실행, 잘라내기 60%·위 가운데 기준 → 되돌리면 영역·크기 그대로 돌아옴
  async sz(browser) {
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { id: 'a', name: '아래', x: .5, y: .85, rx: .08, ry: .05 })], {}), 'sz');
    const info = () => page.evaluate(() => { const s = window.MotionPadDebug.state(); return s.image.join('x') + '/' + s.zones.map(z => z.name).join(','); });
    const wait = img => page.waitForFunction(i => window.MotionPadDebug.state().image.join('x') === i, img).then(() => rafs(page, 4));
    const start = await info();
    await page.evaluate(() => document.getElementById('menuCrop').click());
    await page.fill('#sizeW', '50'); await page.click('#sizeApply'); await page.waitForFunction(s => window.MotionPadDebug.state().image.join('x') !== s, start.split('/')[0]);
    const half = await info();
    await page.click('#sizeDialog .dlgX'); const S = start.split('/')[0], Hf = half.split('/')[0]; await page.click('#undoBtn'); await wait(S); const back = await info();
    await page.click('#redoBtn'); await wait(Hf); const again = await info(); await page.click('#undoBtn'); await wait(S);
    await page.evaluate(() => document.getElementById('menuCrop').click());
    await page.click('#sizeDialog label:has-text("잘라내기")'); await page.fill('#sizeW', '60'); await page.click('#sizeAnchor [data-a="1,0"]');
    await page.click('#sizeApply'); await page.waitForSelector('#confirmDialog[open]'); await page.click('#confirmOk');
    await page.waitForFunction(s => window.MotionPadDebug.state().image.join('x') !== s, start.split('/')[0]); const cut = await info();
    await page.click('#sizeDialog .dlgX'); await page.click('#undoBtn'); await wait(S); const restored = await info();
    log.push(start, half, back, again, cut, restored);
    const [W, H] = start.split('/')[0].split('x').map(Number);
    const ok = back === start && restored === start && again === half && half.startsWith(Math.round(W / 2) + 'x' + Math.round(H / 2)) && cut.endsWith('/') && !page.errors.length;
    report('sz', ok, log.join(' → ') + (page.errors[0] || ''));
    await page.context().close();
  },

  // 터치 재작업: 톡 치면 누른 쪽이 안쪽으로 · 길게 누르면 더 깊이 · 떼면 반대로 튀며 돌아옴 · 갸웃은 양 끝에서 머묾 · 계속 돌기는 계속 늚 · 영역 그리는 동안 저절로 움직임 멈춤 · 새 영역은 빈자리 채우기 켬
  async t(browser) {
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { id: 'a', x: .5, y: .45, rx: .15, ry: .12, strength: 40, auto: false })], { ambient: { enabled: true, breath: 0, sway: 0, face: '', faceAmt: 50 } }), 't');
    await page.evaluate(() => document.getElementById('viewerBtn').click()); await rafs(page, 6);
    const box = await page.locator('#viewerStage canvas, #view').first().boundingBox(), P = (x, y) => [box.x + box.width * x, box.y + box.height * y];
    const z = () => page.evaluate(() => window.MotionPadDebug.state().zones[0]);
    await page.mouse.click(...P(.38, .45)); await rafs(page, 3);
    const tap = await z(); log.push('왼쪽을 톡 → x ' + tap.mx);
    await page.waitForTimeout(1500);
    await page.mouse.move(...P(.5, .35)); await page.mouse.down(); await page.waitForTimeout(700); const h1 = await z(); await page.waitForTimeout(800); const h2 = await z();
    await page.mouse.up(); let minY = 0; for (let i = 0; i < 12; i++) { await rafs(page, 2); minY = Math.min(minY, (await z()).my); }
    log.push(`위를 길게 → y ${h1.my} → ${h2.my}, 뗀 뒤 가장 위 ${minY}`);
    await page.locator('#exitViewer').click(); await rafs(page, 3);
    await page.evaluate(() => { document.getElementById('autoInput').checked || document.getElementById('autoInput').click(); const q = document.getElementById('quickDirection'); q.value = 'tilt'; q.dispatchEvent(new Event('change', { bubbles: true })); q.dispatchEvent(new Event('input', { bubbles: true })); });
    const touchOnNow = () => page.evaluate(() => { const b = document.getElementById('touchTestBtn'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
    await touchOnNow(); const rs = [];
    for (let i = 0; i < 60; i++) { await page.waitForTimeout(100); rs.push((await z()).rot); }
    const ends = rs.filter(r => Math.abs(Math.abs(r) - Math.max(...rs.map(Math.abs))) < 1e-3).length;
    log.push(`갸웃 각도 ${Math.min(...rs).toFixed(3)}~${Math.max(...rs).toFixed(3)} · 끝에 머문 표본 ${ends}`);
    await page.evaluate(() => { const q = document.getElementById('quickDirection'); q.value = 'spin'; q.dispatchEvent(new Event('change', { bubbles: true })); q.dispatchEvent(new Event('input', { bubbles: true })); });
    const s1 = (await z()).rot; await page.waitForTimeout(600); const s2 = (await z()).rot; log.push(`돌기 ${s1} → ${s2}`);
    await page.locator('#lassoMode').click(); await page.waitForTimeout(900); const calm = await z(); log.push(`올가미 중 env ${calm.env}`);
    await touchOnNow(); await page.waitForTimeout(900); const back = await z(); log.push(`만져 보기 env ${back.env}`);
    await page.locator('#ellipseMode').click(); await page.locator('#newRegionBtn').click(); await page.locator('#ellipseMode').click();
    const vb = await page.locator('#view').boundingBox(), V = (x, y) => [vb.x + vb.width * x, vb.y + vb.height * y];
    await page.mouse.move(...V(.7, .6)); await page.mouse.down(); await page.mouse.move(...V(.85, .75), { steps: 5 }); await page.mouse.up(); await rafs(page, 3);
    const zs = await page.evaluate(() => window.MotionPadDebug.state().zones.map(z => z.cut)); log.push('새 영역 빈자리 채우기 ' + zs[zs.length - 1]);
    const ok = tap.mx > 0 && h2.my > h1.my && h1.my > 0 && minY < -0.0005 && Math.max(...rs) > .05 && Math.min(...rs) < -.05 && ends >= 3 && s2 > s1 && calm.env < .05 && back.env > .9 && zs[zs.length - 1] === true && !page.errors.length;
    report('t', ok, log.join(' · ') + (page.errors[0] || ''));
  },

  // H-4: 자르기 전후에 같은 지점이 같은 그림 화소를 가리키는지(영역 가운데·눈 점), 틀 밖 영역은 지워지는지
  async h4(browser) {
    const page = await newPage(browser), log = [];
    const zs = [Object.assign({}, ZONE, { id: 'q1', name: '왼위', x: .25, y: .25, rx: .08, ry: .08 }),
      { id: 'q2', name: '다각', kind: 'polygon', polygon: [[.5, .2], [.6, .2], [.6, .3], [.5, .3]], x: .55, y: .25, rx: .05, ry: .05 },
      Object.assign({}, ZONE, { id: 'q3', name: '밖', x: .95, y: .95, rx: .03, ry: .03 }), Object.assign({}, ZONE, { id: 'q4', name: '기울', x: .3, y: .5, rx: .08, ry: .04, rot: .5 })];
    await openProject(page, project(dataURL(QUAD), zs, {}), 'h4');
    const p = page.evaluate(() => window.MotionPadDebug.dev.crop(.1, .1, .6, .6));
    await page.waitForSelector('#confirmDialog[open]'); const msg = await page.locator('#confirmMessage').innerText();
    await page.locator('#confirmOk').click(); await p; await rafs(page, 8);
    const st = await page.evaluate(() => { const s = window.MotionPadDebug.state(); return { img: s.image, zones: s.zones.map(z => z.name) }; });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('backupBtn').click())]);
    const f = path.join(OUT, 'h4-saved.json'); await dl.saveAs(f); const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    const z1 = d.zones.find(z => z.id === 'q1'), z2 = d.zones.find(z => z.id === 'q2'), eye = d.extra.blink.eyes[0].points[0];
    const col = await page.evaluate(([x, y]) => new Promise(r => requestAnimationFrame(() => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = 100; c.height = 100; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 100, 100); r([...g.getImageData(Math.round(x * 100), Math.round(y * 100), 1, 1).data].slice(0, 3)); })), [z1.x, z1.y]);
    const near = (a, b) => Math.abs(a - b) < .004;
    log.push(`안내 '${msg.slice(-30)}'`, `그림 ${st.img}`, `영역 ${st.zones}`, `왼위 ${z1.x.toFixed(3)},${z1.y.toFixed(3)} r${z1.rx.toFixed(3)} 색 ${col}`, `다각 ${z2.polygon[0].map(v => v.toFixed(3))}`, `눈 ${eye.x.toFixed(3)},${eye.y.toFixed(3)}`);
    const ok = /밖/.test(msg) && String(st.zones) === '왼위,다각,기울' && (() => { const z4 = d.zones.find(z => z.id === 'q4'); log.push(`기울 ${z4.kind} ${z4.x.toFixed(3)},${z4.y.toFixed(3)}`); return z4.kind === 'raster' && Math.abs(z4.x - (.3 - .1) / .6) < .01 && Math.abs(z4.y - (.5 - .1) / .6) < .01; })() && near(z1.x, .25) && near(z1.y, .25) && near(z1.rx, .08 / .6) && col[0] > 150 && col[1] < 120
      && near(z2.polygon[0][0], (.5 - .1) / .6) && near(z2.polygon[0][1], (.2 - .1) / .6) && near(eye.x, (.57 - .1) / .6) && near(eye.y, (.2 - .1) / .6) && !page.errors.length;
    report('h4', ok, log.join(' · ') + (page.errors[0] || ''));
  },

  // H-1 움직임 복사·붙여넣기, H-2 숫자 직접 입력·두 번 누르면 기준값, H-3 숨기기·순서
  async h(browser) {
    const page = await newPage(browser), log = [];
    const A = Object.assign({}, ZONE, { id: 'za', name: '볼', x: .4, preset: 'jelly', strength: 30, spring: 17, damping: 55, ripple: 13, feather: 17, spread: 10, breath: 0 });
    const B = Object.assign({}, ZONE, { id: 'zb', name: '꼬리', x: .7, preset: 'custom', strength: 26 });
    await openProject(page, project(dataURL(FIXTURE), [A, B], {}), 'h');
    const menu = async (name, btn) => { await page.locator('#zoneList .zoneItem', { hasText: name }).first().dispatchEvent('contextmenu'); await page.locator('#' + btn).click(); await rafs(page, 2); };
    const zs = () => page.evaluate(() => window.MotionPadDebug.state().zones.map(z => z.name).join(','));
    await menu('볼', 'zoneMenuCopy'); await menu('꼬리', 'zoneMenuPaste');
    const b1 = await page.evaluate(() => [document.getElementById('strengthInput').value, document.getElementById('presetInput').value, document.querySelector('#zoneList .zoneItem.active')?.textContent].join('/'));
    log.push('붙여넣기 ' + b1);
    // H-2: 숫자 눌러 입력
    await page.locator('#strengthValue').click(); await page.waitForTimeout(400);
    const box = page.locator('.numEdit'); const had = await box.count();
    await box.fill('50'); await box.press('Enter'); await rafs(page, 2);
    const v1 = await page.evaluate(() => document.getElementById('strengthInput').value);
    await page.locator('#strengthValue').dblclick(); await page.waitForTimeout(450); await rafs(page, 2);
    const v2 = await page.evaluate(() => [document.getElementById('strengthInput').value, document.querySelectorAll('.numEdit').length].join('/'));
    log.push(`입력 칸 ${had} · 50 → ${v1} · 두 번 → ${v2}`);
    await page.locator('#undoBtn').click(); await rafs(page, 2);
    const v3 = await page.evaluate(() => document.getElementById('strengthInput').value); log.push('되돌리기 ' + v3);
    // H-3
    await menu('꼬리', 'zoneMenuHide');
    const hid = await page.evaluate(() => document.querySelector('#zoneList .zoneItem.zoneHidden')?.textContent || '');
    const before = await zs(); await menu('볼', 'zoneMenuUp'); const after = await zs();
    log.push(`숨김 '${hid}' · 순서 ${before} → ${after}`);
    report('h', b1.startsWith('30/jelly/꼬리') && had === 1 && v1 === '50' && v2 === '30/0' && v3 === '50' && hid.includes('꼬리') && before === '볼,꼬리' && after === '꼬리,볼' && !page.errors.length, log.join(' · ') + (page.errors[0] || ''));
  },

  // G-1: 쓰다듬기. 영역 위에서 왔다 갔다 0.6초 넘게 → 판정(작게 흔들림), 판정 전 짧은 끌기는 평소대로, 빠른 튕김과 겹치지 않음
  async g(browser) {
    const page = await newPage(browser), log = [];
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { x: .5, y: .45, rx: .2, ry: .15, strokeFace: '0:shy' })], {}), 'g');
    await page.evaluate(() => document.getElementById('viewerBtn').click()); await rafs(page, 6);
    const box = await page.locator('#viewerStage canvas, #view').first().boundingBox();
    const P = (x, y) => [box.x + box.width * x, box.y + box.height * y];
    const zstate = () => page.evaluate(() => { const z = window.MotionPadDebug.state().zones?.[0]; return z ? { stroking: !!z.stroking, x: +(z.motionX || 0).toFixed(4) } : null; });
    // 빠른 튕김(한 번 짧게 끌고 놓음): 쓰다듬기로 판정되면 안 된다
    await page.mouse.move(...P(.5, .45)); await page.mouse.down(); await page.mouse.move(...P(.6, .45), { steps: 3 }); await page.mouse.up();
    const flick = await zstate(); log.push('튕김 쓰다듬기 ' + flick?.stroking);
    await page.waitForTimeout(600);
    // 쓰다듬기: 좌우로 5번 오감, 1초
    await page.mouse.move(...P(.47, .45)); await page.mouse.down();
    let during = null;
    for (let i = 0; i < 6; i++) { await page.mouse.move(...P(i % 2 ? .47 : .55, .45), { steps: 6 }); await page.waitForTimeout(110); if (i === 5) during = await zstate(); }
    await page.mouse.up(); await rafs(page, 2);
    const after = await zstate();
    log.push(`쓰다듬는 중 판정 ${during?.stroking} · 놓은 뒤 ${after?.stroking}`);
    report('g', flick && !flick.stroking && during?.stroking && !after?.stroking && !page.errors.length, log.join(' · ') + (page.errors[0] || ''));
  },

  // F-1: 영역 효과음이 저장·표시되고 터치 파일에 쓰인 효과음이 모두 들어간다. F-3: 가끔 짓는 표정이 저절로 지어졌다 풀린다
  async f(browser) {
    const page = await newPage(browser), log = [];
    const P = (x, y) => ({ x: x / 800, y: y / 1000 });
    const eye = (cx) => ({ points: [P(cx - 30, 400), P(cx + 30, 400), P(cx, 372), P(cx, 428)], protection: [], cover: 24, curve: 0 });
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { sfx: 'boing' })], { blink: { eyes: [eye(345), eye(450)], speed: 100, interval: 30 },
      faces: { on: true, list: [{ mouth: { l: P(385, 465), r: P(415, 465), c: P(400, 472) }, brows: [[P(315, 358), P(350, 352), P(385, 355)], [P(415, 355), P(450, 352), P(485, 358)]] }] },
      ambient: { enabled: true, breath: 0, sway: 0, face: '', faceAmt: 50, idleFace: '0:shy', idleEvery: 'often' }, sfxType: 'ball' }), 'f');
    const ui = await page.evaluate(() => [document.getElementById('zoneSfxInput').value, document.getElementById('idleFaceInput').value, document.querySelector('input[name="idleEvery"]:checked')?.value].join('/'));
    log.push('표시 ' + ui);
    const grab = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = 200; c.height = 250; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 200, 250); r([...g.getImageData(76, 108, 14, 12).data]); })));
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (a.length / 4); };
    const first = await grab(); let peak = 0;
    for (let i = 0; i < 16; i++) { await page.waitForTimeout(500); peak = Math.max(peak, diff(first, await grab())); }
    log.push('가끔 표정 볼 색 변화 최대 ' + peak.toFixed(1));
    await page.evaluate(() => document.getElementById('touchDialog').showModal());
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.evaluate(() => document.getElementById('touchExportBtn').click())]);
    const tf = path.join(OUT, 'f-touch.html'); await dl.saveAs(tf);
    const m = fs.readFileSync(tf, 'utf8').match(/"sfxs":\{([^}]*)\}/);
    const keys = m ? [...m[1].matchAll(/"([a-z-]+)":/g)].map(x => x[1]).sort().join(',') : '';
    log.push('터치 파일 효과음 ' + keys);
    report('f', ui === 'boing/0:shy/often' && peak > 4 && keys === 'ball,boing' && !page.errors.length, log.join(' · ') + (page.errors[0] || ''));
  },
  // 메뉴 개편 ②(12-19): 평소·가끔 표정은 얼굴 메뉴에 있고, '전체 움직임 켜기'를 꺼도 계속 나온다.
  async f2(browser) {
    const page = await newPage(browser), log = [];
    const P = (x, y) => ({ x: x / 800, y: y / 1000 });
    const eye = (cx) => ({ points: [P(cx - 30, 400), P(cx + 30, 400), P(cx, 372), P(cx, 428)], protection: [], cover: 24, curve: 0 });
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { auto: false, breath: 0, x: .2, y: .85, rx: .08, ry: .06 })], { blink: { eyes: [eye(345), eye(450)], speed: 100, interval: 30 },// 볼에서 먼 곳의 멈춘 영역: 볼 색 변화는 표정에서만
      faces: { on: true, list: [{ mouth: { l: P(385, 465), r: P(415, 465), c: P(400, 472) }, brows: [[P(315, 358), P(350, 352), P(385, 355)], [P(415, 355), P(450, 352), P(485, 358)]] }] },
      ambient: { enabled: false, breath: 0, sway: 0, face: '', faceAmt: 50, idleFace: '0:shy', idleEvery: 'often' } }), 'f2');
    const where = await page.evaluate(() => [!!document.getElementById('idleFaceInput').closest('#facePanel'), !!document.getElementById('ambientFaceInput').closest('#facePanel'), document.getElementById('ambientOn').checked].join('/'));
    log.push('얼굴 메뉴 안/움직임 켜기 ' + where);
    const grab = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = 200; c.height = 250; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 200, 250); r([...g.getImageData(76, 108, 14, 12).data]); })));
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (a.length / 4); };
    const first = await grab(); let peak = 0;
    for (let i = 0; i < 24 && peak <= 4; i++) { await page.waitForTimeout(500); peak = Math.max(peak, diff(first, await grab())); }// 무거울 때도 한 번은 짓도록 최대 12초
    log.push('움직임 꺼짐에서 가끔 표정 볼 색 변화 최대 ' + peak.toFixed(1));
    report('f2', where === 'true/true/false' && peak > 4 && !page.errors.length, log.join(' · ') + (page.errors[0] || ''));
  },



  // 결정 2: 4-1 연속 움직임 세기(autoStrength)와 4-2 반응 세기(strength)를 따로. 옛 파일은 strength 값으로 읽는다.
  async d2(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { strength: 40 })], {}), 'd2');
    const v = () => page.evaluate(() => [document.getElementById('quickStrength').value, document.getElementById('strengthInput').value].join('/'));
    const a = await v();
    await page.focus('#quickStrength');
    await page.evaluate(() => { const e = document.getElementById('quickStrength'); e.value = 60; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    const b = await v();
    await page.locator('#undoBtn').click(); await rafs(page, 2);
    const c = await v();
    report('d2', a === '40/40' && b === '60/40' && c === '40/40', `연속/반응: 열었을 때 ${a} · 연속만 60 ${b} · 되돌리기 ${c}`);
  },

  // B: 동그라미 0개, PC는 올리면 안내줄에 설명·떠나면 원래 안내, 폰은 이름을 누르면, 입 찍기 중에는 순서 안내가 그대로
  async b(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(FIXTURE), [ZONE], {}), 'b');
    const st = () => page.evaluate(() => { const l = document.querySelector('.guideLine .helpLayer'); return { dots: document.querySelectorAll('.helpDot,#localHelp,[data-help]:not([data-help-short])').length, help: l && !l.hidden ? l.querySelector('.helpText').textContent : '', status: document.getElementById('status').textContent }; });
    await page.evaluate(() => { document.getElementById('status').textContent = '원래 안내'; });
    const row = page.locator('[data-help-short]').filter({ hasText: '경계 부드러움' }).first();
    await row.hover(); await page.waitForTimeout(350); const a = await st();
    await page.mouse.move(5, 5); await page.waitForTimeout(350); const b = await st();
    await page.evaluate(() => document.getElementById('faceOnInput').click()); await rafs(page, 2);
    await page.evaluate(() => document.getElementById('faceMouthMode').click()); await rafs(page, 2);
    const prompt = (await st()).status;
    await row.hover(); await page.waitForTimeout(350); const c = await st();
    await page.context().close();
    const phone = await newPage(browser, { width: 390, height: 844, isMobile: true, hasTouch: true });
    await openProject(phone, project(dataURL(FIXTURE), [ZONE], {}), 'b');
    const name = phone.locator('[data-help-short] .helpName, summary.helpName').filter({ hasText: '경계 부드러움' }).first();
    await name.tap(); await phone.waitForTimeout(200);
    const d = await phone.evaluate(() => { const l = document.querySelector('.guideLine .helpLayer'); return l && !l.hidden ? l.querySelector('.helpText').textContent : ''; });
    report('b', a.dots === 0 && a.help && !b.help && b.status && b.status !== a.help && !c.help && c.status === prompt && d, `동그라미 ${a.dots} · 올림 '${a.help}' · 떠남 '${b.help}'/${b.status} · 입 찍기 중 '${c.help}' 안내 '${c.status}' · 폰 이름 누름 '${d}'`);
  },

  // A-8: 숫자는 기준값과 다를 때만 강조색(영역 = 프리셋 값, 몸체 = 기본값)
  async a8(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(FIXTURE), [Object.assign({}, ZONE, { preset: 'jelly', strength: 30, spring: 17, damping: 55, ripple: 13, feather: 17, spread: 10, breath: 0 })], { ambient: { enabled: true, breath: 35, sway: 30, face: '', faceAmt: 50 } }), 'a8');
    const st = () => page.evaluate(() => { const c = id => document.getElementById(id).classList.contains('changed'), col = id => getComputedStyle(document.getElementById(id)).color;
      return { strength: c('strengthValue'), breath: c('ambientBreathVal'), feather: c('featherValue'), changedN: document.querySelectorAll('aside output.changed').length, plain: col('springValue'), hot: col('strengthValue') }; });
    const a = await st();
    await page.evaluate(() => { const e = document.getElementById('strengthInput'); e.value = 44; e.dispatchEvent(new Event('input', { bubbles: true })); const b = document.getElementById('ambientBreath'); b.value = 60; b.dispatchEvent(new Event('input', { bubbles: true })); });
    const b = await st();
    report('a8', !a.strength && !a.breath && !a.feather && a.changedN === 0 && b.strength && b.breath && b.hot !== b.plain, `처음 강조 ${a.changedN}개 · 바꾼 뒤 세기 ${b.strength} 호흡 ${b.breath} · 색 ${b.plain} → ${b.hot}`);
  },

  // A-6: 스위치 표시와 도구 표시가 어느 상태에서나 맞는지(만져 보기 ⇔ 켜진 도구 표시 없음), 켜진 도구를 다시 눌러도 그대로인지
  async a6(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(FIXTURE), [ZONE], {}), 'a6');
    const st = () => page.evaluate(() => { const on = document.getElementById('touchTestBtn').getAttribute('aria-pressed') === 'true';
      const shown = [...document.querySelectorAll('.mode.active')].filter(b => b.offsetParent && getComputedStyle(b).boxShadow !== 'none').map(b => b.id);
      return { on, shown, mode: window.MotionPadDebug?.state?.().mode }; });
    const ok = r => r.on ? r.shown.length === 0 : r.shown.length === 1;
    const log = [];
    const step = async (name, fn) => { if (fn) await fn(); await rafs(page, 2); const r = await st(); log.push(name + ':' + (r.on ? '만져 보기' : '편집') + '/' + (r.shown.join(',') || '-')); return ok(r); };
    let all = await step('연 뒤');
    all = await step('올가미', () => page.click('#lassoMode')) && all;
    all = await step('올가미 다시', () => page.click('#lassoMode')) && all;
    const stillLasso = (await st()).shown[0] === 'lassoMode';
    all = await step('스위치', () => page.click('#touchTestBtn')) && all;
    all = await step('스위치 다시', () => page.click('#touchTestBtn')) && all;
    all = await step('옵션 조작', () => page.evaluate(() => { const e = document.getElementById('strengthInput'); e.value = 50; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })) && all;
    all = await step('도구로', () => page.click('#wandMode')) && all;
    all = await step('플레이 갔다 옴', async () => { await page.click('#viewerBtn'); await rafs(page, 4); await page.click('#exitViewer'); }) && all;
    all = await step('스위치(편집으로)', () => page.click('#touchTestBtn')) && all;
    all = await step('축 지정 중', () => page.evaluate(() => document.getElementById('pivotMode').click())) && all;
    all = await step('화면 이동', () => page.evaluate(() => { document.getElementById('panMode').click(); })) && all;
    report('a6', all && stillLasso && !page.errors.length, log.join(' · ') + (stillLasso ? '' : ' · 켜진 도구를 다시 누르자 꺼짐') + (page.errors[0] || ''));
  },

  // L7: 내보내기 창의 버튼이 자기 상자 안에
  async l7(browser) {
    const page = await newPage(browser);
    await page.setInputFiles('#imageFile', FIXTURE); await page.waitForSelector('.workspace:not([hidden])');
    const r = await page.evaluate(() => { const ways = [...document.querySelectorAll('#videoDialog .exportWay')]; return { save: ways[0]?.contains(document.getElementById('exportVideoBtn')), live: ways[1]?.contains(document.getElementById('liveRecBtn')), cancel: ways[0]?.contains(document.getElementById('cancelVideoBtn')) }; });
    report('l7', r.save && r.live && r.cancel, JSON.stringify(r));
  },
  // L8: 도구를 바꿔도 그림 자리가 그대로(PC·폰)
  async l8(browser) {
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844, isMobile: true, hasTouch: true }]) {
      const page = await newPage(browser, vp);
      await page.setInputFiles('#imageFile', FIXTURE); await page.waitForSelector('.workspace:not([hidden])'); await rafs(page, 3);
      const rects = [];
      for (const id of ['moveMode', 'wandMode', 'panMode', 'lassoMode', 'brushMode', 'touchTestBtn']) {
        await page.evaluate(id => document.getElementById(id)?.click(), id); await rafs(page, 3);
        rects.push(await page.evaluate(() => { const b = document.getElementById('stage').getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height)].join(','); }));
      }
      report('l8-' + vp.width, new Set(rects).size === 1, rects.join(' / '));
      await page.context().close();
    }
  },
  // L10·L11: 폰 아래 빈 띠 없음, 되돌리기·다시 실행·확대·축소 가로 44px 이상·되돌리기와 다시 실행 사이 6px 이상
  async l10(browser) {
    for (const vp of [{ width: 390, height: 844 }, { width: 344, height: 882 }]) {
      const page = await newPage(browser, Object.assign({ isMobile: true, hasTouch: true }, vp));
      await page.setInputFiles('#imageFile', FIXTURE); await page.waitForSelector('.workspace:not([hidden])'); await rafs(page, 3);
      const r = await page.evaluate(() => { const q = id => document.getElementById(id).getBoundingClientRect(), side = document.querySelector('.side').getBoundingClientRect();
        return { gap: Math.round(innerHeight - side.bottom), scroll: document.documentElement.scrollHeight - innerHeight, w: ['undoBtn', 'redoBtn', 'zoomOutBtn', 'zoomInBtn'].map(i => Math.round(q(i).width)), between: Math.round(q('redoBtn').left - q('undoBtn').right), rows: Math.round(document.querySelector('.stagebottom').getBoundingClientRect().height) }; });
      report('l10-' + vp.width, r.gap === 0 && r.scroll === 0, `아래 빈 띠 ${r.gap}px · 화면 넘침 ${r.scroll}px`);
      report('l11-' + vp.width, r.w.every(w => w >= 44) && r.between >= 6, `버튼 너비 ${r.w.join('·')} · 되돌리기~다시 실행 ${r.between}px · 아래 줄 높이 ${r.rows}px`);
      await page.context().close();
    }
  },

  // E2: 얼굴을 덮는 영역의 '빈자리 채우기'(tailCutout)를 켜도 표정·홍조가 보여야 한다(볼 자리 색이 표정 없음과 달라야 함)
  async e2(browser) {
    const P = (x, y) => ({ x: x / 800, y: y / 1000 });
    const eye = (cx) => ({ points: [P(cx - 30, 400), P(cx + 30, 400), P(cx, 372), P(cx, 428)], protection: [], cover: 24, curve: 0 });
    const faceExtra = face => ({ blink: { eyes: [eye(345), eye(450)], speed: 100, interval: 10 },
      faces: { on: true, list: [{ mouth: { l: P(385, 465), r: P(415, 465), c: P(400, 472) }, brows: [[P(315, 358), P(350, 352), P(385, 355)], [P(415, 355), P(450, 352), P(485, 358)]] }] },
      ambient: { enabled: true, breath: 0, sway: 0, face, faceAmt: 100 } });
    const grab = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = 200; c.height = 250; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 200, 250);
      r([...g.getImageData(76, 108, 14, 12).data]); })));// 볼(왼쪽 볼터치 자리)
    const out = {};
    for (const cut of [false, true]) for (const face of ['0:shy', '']) {
      const page = await newPage(browser);
      const zone = Object.assign({}, ZONE, { x: .5, y: .42, rx: .17, ry: .15, tailCutout: cut, strength: 0 });
      await openProject(page, project(dataURL(FIXTURE), [zone], faceExtra(face)), 'e2'); await rafs(page, 20);
      out[cut + face] = await grab(page);
      if (page.errors.length) console.log('  오류', page.errors[0]);
      await page.context().close();
    }
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (a.length / 4); };
    const plain = diff(out['false0:shy'], out['false']), cut = diff(out['true0:shy'], out['true']);
    report('e2', plain > 4 && cut > 4, `볼 자리 평균 색 차이: 일반 ${plain.toFixed(1)} · 빈자리 채우기 ${cut.toFixed(1)} (정상 = 둘 다 4 넘음)`);
  },

  // E3: 입 찍기 중 되돌리기로 얼굴이 사라진 뒤 그림을 세 번 누르면 오류가 나는지
  async e3(browser) {
    const page = await newPage(browser);
    await page.setInputFiles('#imageFile', FIXTURE); await page.waitForSelector('.workspace:not([hidden])'); await rafs(page, 3);
    await page.evaluate(() => { const f = document.getElementById('faceOnInput'); if (!f.checked) f.click(); }); await rafs(page, 2);
    await page.evaluate(() => document.getElementById('faceMouthMode').click()); await rafs(page, 2);
    await page.locator('#undoBtn').click(); await rafs(page, 2);
    const box = await page.locator('#view').boundingBox();
    for (const [x, y] of [[.4, .5], [.6, .5], [.5, .55]]) { await page.mouse.click(box.x + box.width * x, box.y + box.height * y); await rafs(page, 2); }
    report('e3', !page.errors.length, page.errors.length ? '오류 ' + page.errors[0] : '오류 0');
  },
  // E4: 세기를 바꾼 뒤 다른 막대에 초점만 줬다 빼면, 되돌리기 한 번에 세기가 돌아와야 한다
  async e4(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(FIXTURE), [ZONE], {}), 'e4');
    await page.focus('#strengthInput');
    await page.evaluate(() => { const e = document.getElementById('strengthInput'); e.value = 40; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.focus('#ambientBreath'); await page.evaluate(() => document.getElementById('ambientBreath').blur());
    await page.locator('#undoBtn').click(); await rafs(page, 2);
    const v = await page.evaluate(() => document.getElementById('strengthInput').value);
    report('e4', v === '26', '되돌리기 한 번 뒤 세기 ' + v + ' (정상 = 26)');
  },
  // E5: 영역 세기를 바꾼 뒤 표정 창을 열면 창의 되돌리기는 꺼져 있어야 한다
  async e5(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(FIXTURE), [ZONE], {}), 'e5');
    await page.focus('#strengthInput');
    await page.evaluate(() => { const e = document.getElementById('strengthInput'); e.value = 55; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.evaluate(() => document.querySelector('#exprList .chip').click()); await rafs(page, 3);
    const st = await page.evaluate(() => ({ open: document.getElementById('exprDialog').open, dis: document.getElementById('exprUndo').disabled }));
    await page.evaluate(() => document.getElementById('exprUndo').click()); await rafs(page, 2);
    const v = await page.evaluate(() => document.getElementById('strengthInput').value);
    // 창 안에서 바꾼 것은 되돌려져야 한다
    const inner = await page.evaluate(() => { const r = document.querySelector('#exprDialog .exprSettings input[type=range]'); const before = r.value; r.value = String(Number(r.min) + (Number(r.max) - Number(r.min)) * .8 | 0); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true }));
      const on = !document.getElementById('exprUndo').disabled; document.getElementById('exprUndo').click(); return { on, back: r.value === before, before, after: r.value }; });
    report('e5-창 안', inner.on && inner.back, JSON.stringify(inner));
    report('e5', st.open && st.dis && v === '55', `창 열림 ${st.open} · 되돌리기 꺼짐 ${st.dis} · 누른 뒤 세기 ${v} (정상 = 55)`);
  },
  // E6: 새 그림을 열면 움직임 설정은 기본값, 소리 크기는 그대로
  async e6(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(FIXTURE), [ZONE], { ambient: { enabled: true, breath: 80, sway: 70, face: '', faceAmt: 50 }, base: { clip: true, exclude: true, edge: 6 }, sfxVolume: 60 }), 'e6');
    await page.setInputFiles('#imageFile', FIXTURE); await rafs(page, 6);
    const st = await page.evaluate(() => ({ breath: document.getElementById('ambientBreath').value, sway: document.getElementById('ambientSway').value, clip: document.getElementById('baseClipInput').checked, sfx: document.getElementById('sfxVolume').value }));
    report('e6', st.breath === '35' && st.sway === '30' && !st.clip && st.sfx === '60', JSON.stringify(st) + ' (정상 = 35·30·false·60)');
  },
  // E1: 원본 크기 녹화 중 깜빡임이 그림 왼쪽 위에 줄어든 그림을 덮는지
  async e1(browser) {
    const page = await newPage(browser);
    await openProject(page, project(dataURL(QUAD), [], {}), 'e1');
    await page.evaluate(() => { document.getElementById('videoDuration').value = '3'; document.getElementById('videoFPS').value = '15'; document.querySelector('input[name="videoSize"][value="orig"]').checked = true; });
    await page.evaluate(() => document.querySelector('[data-dialog="videoDialog"]').click()); await rafs(page, 3);
    const dl = page.waitForEvent('download', { timeout: 600000 }).catch(() => null);
    await page.locator('#exportVideoBtn').click();
    await page.waitForFunction(() => /영상 녹화|실패|못했/.test(document.getElementById('videoProgress').textContent), null, { timeout: 180000 });
    if (process.env.DBG) console.log('녹화 시작 확인');
    await page.waitForTimeout(3000);
    if (process.env.DBG) console.log('3초 뒤');
    const px = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => { const c = document.createElement('canvas'); c.width = c.height = 100; const g = c.getContext('2d'); g.drawImage(document.getElementById('view'), 0, 0, 100, 100); r([...g.getImageData(45, 45, 1, 1).data].slice(0, 3)); })));
    await dl;
    report('e1', px[0] > 150 && px[1] < 120 && px[2] < 120, '(45,45) 색 ' + px.join(',') + ' (정상 = 빨강)' + (page.errors.length ? ' 오류 ' + page.errors[0] : ''));
  },
};
(async () => {
  const browser = await chromium.launch();
  for (const [id, fn] of Object.entries(tests)) if (!ONLY.length || ONLY.includes(id)) {
    try { await fn(browser); } catch (e) { report(id, false, '예외 ' + String(e).slice(0, 300)); }
  }
  await browser.close();
  const bad = results.filter(r => !r.ok); console.log(bad.length ? `실패 ${bad.length}건` : '모두 통과'); process.exit(bad.length ? 1 : 0);
})();
