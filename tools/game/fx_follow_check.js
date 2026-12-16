#!/usr/bin/env node
// 얼굴 이펙트가 그림 전체 숨쉬기·흔들림(mp:ambient)을 따라가는지(mp #34). node tools/game/fx_follow_check.js
// 비교용으로 다른 게임판 파일을 줄 수 있다: node tools/game/fx_follow_check.js <게임판 html 경로>
// 흰 그림에 눈 자리 검은 점 하나 → 게임판에서 숨쉬기·흔들림을 세게 켜고 눈물을 켠 뒤, 두 순간에 멈춰
// 점(그림)과 눈물(이펙트 층)이 움직인 양을 비교한다. 따라가면 둘이 같은 만큼 움직인다. 먼저 node tools/build.js.
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), PLAYER = process.argv[2] ? path.resolve(process.argv[2]) : null, OUT = path.join(ROOT, 'tools/baseline/out/game');
fs.mkdirSync(OUT, { recursive: true });
const IMG = path.join(OUT, 'fx-follow.png');
cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image,ImageDraw
im=Image.new("RGB",(800,1000),(255,255,255));d=ImageDraw.Draw(im)
for cx in (352,448):d.ellipse((cx-7,363,cx+7,377),fill=(0,0,0))
im.save(sys.argv[1])`, IMG]);
const EYE = (cx, cy) => ({ points: [{ x: cx - .05, y: cy }, { x: cx + .05, y: cy }, { x: cx, y: cy - .02 }, { x: cx, y: cy + .02 }], protection: [], cover: 24, curve: 0 });
fs.writeFileSync(path.join(OUT, 'fx-follow.scene.json'), JSON.stringify({
  format: 'motionpad-project', version: 3, sceneId: 'fxfollow', image: 'fx-follow.png',
  zones: [{ id: 'f', name: 'foot', kind: 'ellipse', x: .5, y: .95, rx: .04, ry: .03, strength: 0 }],
  extra: { blink: { eyes: [EYE(.44, .37), EYE(.56, .37)], speed: 100, interval: 99 },
    faces: { on: true, list: [{ mouth: { l: { x: .46, y: .46 }, r: { x: .54, y: .46 }, c: { x: .5, y: .47 } }, brows: [] }] },
    ambient: { enabled: false, breath: 0, sway: 0 } }
}));
fs.writeFileSync(path.join(OUT, 'fx-parent.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0">
<iframe id="mp" style="width:800px;height:1000px;border:0"></iframe>
<script>window.__msgs=[];addEventListener('message',e=>window.__msgs.push(e.data));
window.send=m=>document.getElementById('mp').contentWindow.postMessage({v:1,...m},location.origin);
document.getElementById('mp').src='/game/motionpad-player.html?allowOrigin='+encodeURIComponent(location.origin)+'&fit=contain';</script>`);
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), p = PLAYER && u === '/game/motionpad-player.html' ? PLAYER : path.join(ROOT, u);
  if (!(p === PLAYER || p.startsWith(ROOT)) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png' }[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
});
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(), errors = [];
  const page = await (await browser.newContext({ viewport: { width: 820, height: 1020 } })).newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(base + '/tools/baseline/out/game/fx-parent.html');
  const send = m => page.evaluate(m => window.send(m), m);
  await page.waitForFunction(() => window.__msgs.some(m => m.type === 'mp:ready'), null, { timeout: 15000 });
  await send({ type: 'mp:loadScene', url: base + '/tools/baseline/out/game/fx-follow.scene.json', seq: 1 });
  await page.waitForFunction(() => window.__msgs.some(m => m.type === 'mp:ready' && m.sceneId === 'fxfollow'), null, { timeout: 20000 });
  await send({ type: 'mp:ambient', enabled: true, breath: 100, sway: 100, speed: 2 });
  await send({ type: 'mp:fx', tears: true });
  await page.waitForTimeout(800);
  const fr = page.frames().find(f => /motionpad-player/.test(f.url()));
  // 멈춘 순간의 점(그림 캔버스의 어두운 화소)·눈물(이펙트 층의 보이는 화소) 무게중심을 왼눈·오른눈 따로(그림 비율).
  // 두 눈을 한데 모으면 눈물 모양이 반짝이며 바뀌는 만큼 무게중심이 흔들려 비교가 흐려진다.
  const snap = () => fr.evaluate(() => {
    const cen = (cv, pick, left) => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d'); g.drawImage(cv, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, x = 0, y = 0;
      for (let i = 0; i < d.length; i += 4) { const p = i / 4, px = p % c.width; if ((px < c.width / 2) === left && pick(d, i)) { n++; x += px; y += Math.floor(p / c.width); } }
      return n ? [x / n / c.width, y / n / c.height] : null; };
    const view = document.getElementById('view'), fx = document.getElementById('faceFxLayer'), dark = (d, i) => d[i + 3] > 200 && d[i] < 80 && d[i + 1] < 80, seen = (d, i) => d[i + 3] > 40;
    return [true, false].map(left => ({ dot: cen(view, dark, left), tear: cen(fx, seen, left) }));
  });
  const run = async label => {
    const rows = [];
    while (rows.length < 8) {
      await send({ type: 'mp:pause' }); await page.waitForTimeout(120);
      const r = await snap(); if (r.every(e => e.dot && e.tear)) rows.push(r);
      await send({ type: 'mp:resume' }); await page.waitForTimeout(290);
    }
    const vw = await fr.evaluate(() => [document.getElementById('view').clientWidth, document.getElementById('view').clientHeight]);
    let worst = 0, span = 0;
    for (const r of rows) for (let e = 0; e < 2; e++) {
      const a = r[e], o = rows[0][e];
      const dd = [(a.dot[0] - o.dot[0]) * vw[0], (a.dot[1] - o.dot[1]) * vw[1]], dt = [(a.tear[0] - o.tear[0]) * vw[0], (a.tear[1] - o.tear[1]) * vw[1]];
      if (process.env.V) console.log(' ', e ? '오른눈' : '왼눈', '점', dd.map(v => v.toFixed(2)).join(','), '눈물', dt.map(v => v.toFixed(2)).join(','));
      span = Math.max(span, Math.hypot(...dd)); worst = Math.max(worst, Math.hypot(dd[0] - dt[0], dd[1] - dt[1]));
    }
    console.log(label, `점이 움직인 최대 ${span.toFixed(2)}px · 눈물과 점의 어긋남 최대 ${worst.toFixed(2)}px (화면 ${vw.join('×')})`);
    return { span, worst };
  };
  const now = await run(PLAYER ? path.basename(PLAYER) + ':' : '지금 게임판:');
  const ok = now.span > 3 && now.worst < Math.max(1.5, now.span * .25) && !errors.length;
  console.log(ok ? '통과' : '실패', errors.join(' '));
  if (!ok) process.exitCode = 1;
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
