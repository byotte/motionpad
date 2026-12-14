#!/usr/bin/env node
// 게임판 무게 재기(단계 G): 긴 변 2048 그림 + 화면 가득한 레이어(기본 16장 = 한도, 최악). node tools/game/perf_check.js [장수]
// 헤드리스 소프트웨어 그래픽이라 실기기 FPS가 아니다: 같은 기계에서 '평소 vs 전환 중' 비교와 불러오기·다시 합치기 시간만 본다.
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'tools/baseline/out/game');
fs.mkdirSync(OUT, { recursive: true });
const N = Math.max(1, parseInt(process.argv[2], 10) || 16);// 레이어 장수(기본 = 한도 16)
cp.execFileSync('python3', ['-I', '-c', `
import sys,random,os
from PIL import Image,ImageDraw
out=sys.argv[1];random.seed(1)
b=Image.new("RGB",(2048,2048),(230,210,190));d=ImageDraw.Draw(b)
for i in range(400):
  x,y=random.randrange(2048),random.randrange(2048);d.ellipse((x,y,x+60,y+60),fill=(random.randrange(256),random.randrange(256),random.randrange(256)))
b.save(os.path.join(out,'perf-base.png'))
for k in range(int(sys.argv[2])):
  l=Image.new("RGBA",(2048,2048),(0,0,0,0));d=ImageDraw.Draw(l)
  d.rectangle((100+k*20,300+k*15,1900-k*20,1900-k*15),fill=(40+k*12,80,200-k*10,255))
  l.save(os.path.join(out,'perf-l%d.png'%k))`, OUT, String(N)]);
const scene = { format: 'motionpad-project', version: 3, sceneId: 'perf', image: 'perf-base.png',
  zones: [{ id: 'a', name: 'body', kind: 'ellipse', x: .5, y: .6, rx: .3, ry: .25, strength: 30, tailCutout: true }],
  extra: { ambient: { enabled: true, breath: 40, sway: 30 }, layers: Array.from({ length: N }, (_, k) => ({ id: 'l' + k, x: 0, y: 0, w: 1, h: 1, initial: true, blob: `perf-l${k}.png` })) } };
fs.writeFileSync(path.join(OUT, 'perf.scene.json'), JSON.stringify(scene));
fs.writeFileSync(path.join(OUT, 'perf-parent.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="mp" style="width:720px;height:960px;border:0"></iframe><script>
window.__msgs=[];addEventListener('message',e=>window.__msgs.push({...e.data,_t:performance.now()}));
window.send=m=>document.getElementById('mp').contentWindow.postMessage({v:1,...m},location.origin);
document.getElementById('mp').src='/game/motionpad-player.html?allowOrigin='+encodeURIComponent(location.origin);</script>`);
const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200); fs.createReadStream(p).pipe(r); });
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 800, height: 1000 } });
  await page.goto(base + '/tools/baseline/out/game/perf-parent.html');
  await page.waitForFunction(() => window.__msgs.some(m => m.type === 'mp:ready'));
  const t0 = await page.evaluate(() => { window.send({ type: 'mp:loadScene', url: location.origin + '/tools/baseline/out/game/perf.scene.json' }); return performance.now(); });
  await page.waitForFunction(() => window.__msgs.some(m => m.type === 'mp:ready' && m.sceneId === 'perf'), null, { timeout: 120000 });
  const load = await page.evaluate(t0 => window.__msgs.find(m => m.sceneId === 'perf')._t - t0, t0);
  const fr = page.frames().find(f => /motionpad-player/.test(f.url()));
  const frames = ms => fr.evaluate(ms => new Promise(ok => { const ts = []; const end = performance.now() + ms; const f = t => { ts.push(t); if (t < end) requestAnimationFrame(f); else { const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b); ok({ n: d.length, mid: d[d.length >> 1], p90: d[Math.floor(d.length * .9)] }); } }; requestAnimationFrame(f); }), ms);
  await page.waitForTimeout(1500);
  const idle = await frames(1500);
  const t1 = await page.evaluate(() => { window.send({ type: 'mp:layer', id: 'l7', visible: false, transition: 'fade', duration: 1.5, seq: 1 }); return performance.now(); });
  const during = await frames(1400);
  await page.waitForFunction(() => window.__msgs.some(m => m.type === 'mp:layerDone' && m.seq === 1), null, { timeout: 60000 });
  const fadeTotal = await page.evaluate(t1 => window.__msgs.find(m => m.seq === 1)._t - t1, t1);
  const heap = await fr.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  const info = await fr.evaluate(() => { const v = document.getElementById('view'); return `${v.width}×${v.height}`; });
  console.log(JSON.stringify({ 장면불러오기_ms: Math.round(load), 그리는크기: info, 평소_프레임ms: idle, 전환중_프레임ms: during, 전환명령부터끝까지_ms: Math.round(fadeTotal), 전환길이_ms: 1500, JS힙_MB: heap }, null, 1));
  await browser.close(); server.close();
})().catch(e => { console.error(e); server.close(); process.exit(1); });
