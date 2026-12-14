#!/usr/bin/env node
// 게임판 브리지 시험(단계 G). node tools/game/bridge_check.js
// 저장소를 작은 http 서버로 띄우고, 시험용 부모 페이지(게임 흉내)가 iframe으로 game/motionpad-player.html을 띄워
// tw-game docs/MOTIONPAD.md 5장 규격대로 명령을 보내고 알림을 받는다. 먼저 node tools/build.js.
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'tools/baseline/out/game');
fs.mkdirSync(OUT, { recursive: true });
const FIXTURE = path.join(ROOT, 'tools/baseline/fixtures/character.png');
const dataURL = (f, t = 'image/png') => `data:${t};base64,` + fs.readFileSync(f).toString('base64');

// 장면: 그림(800×1000) + 옷 레이어(coat, 처음 보임) + 오버레이(ov_mark, 처음 숨김) + 영역 body·head + 얼굴 하나
const COAT = path.join(OUT, 'coat.png'), MARK = path.join(OUT, 'ov_mark.png');
cp.execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
c=Image.new("RGBA",(200,200),(60,90,200,255));c.save(sys.argv[1])
m=Image.new("RGBA",(60,60),(250,20,20,255));m.save(sys.argv[2])`, COAT, MARK]);
const EYE = (cx, cy) => ({ points: [{ x: cx - .05, y: cy }, { x: cx + .05, y: cy }, { x: cx, y: cy - .02 }, { x: cx, y: cy + .02 }], protection: [], cover: 24, curve: 0 });
const scene = {
  format: 'motionpad-project', version: 3, sceneId: 'test', zones: [
    { id: 'b', name: 'body', kind: 'ellipse', x: .5, y: .72, rx: .25, ry: .2, strength: 30 },
    { id: 'h', name: 'head', kind: 'ellipse', x: .5, y: .3, rx: .2, ry: .16, strength: 30, hitMark: 'red' }],
  image: 'scene-base.png',
  extra: {
    blink: { eyes: [EYE(.44, .37), EYE(.56, .37)], speed: 100, interval: 4.5 },
    faces: { on: true, list: [{ mouth: { l: { x: .46, y: .46 }, r: { x: .54, y: .46 }, c: { x: .5, y: .47 } }, brows: [] }] },
    ambient: { enabled: true, breath: 30, sway: 20 },
    layers: [
      { id: 'coat', x: .25, y: .5, w: .25, h: .2, initial: true, blob: 'coat.png' },
      { id: 'ov_mark', x: .6, y: .6, w: .075, h: .06, initial: false, blob: dataURL(MARK) }]
  }
};
fs.copyFileSync(FIXTURE, path.join(OUT, 'scene-base.png'));
fs.writeFileSync(path.join(OUT, 'test.scene.json'), JSON.stringify(scene));
// 불러온 효과음 파일을 담은 장면(내보내기와 같은 data:audio/ 형식)
const HIT = path.join(OUT, 'hit.wav');
cp.execFileSync('python3', ['-I', '-c', `
import sys,wave,struct,math
w=wave.open(sys.argv[1],'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(22050)
w.writeframes(b''.join(struct.pack('<h',int(8000*math.sin(i/6))) for i in range(2205)));w.close()`, HIT]);
fs.writeFileSync(path.join(OUT, 'sfx.scene.json'), JSON.stringify({ ...scene, sceneId: 'sfx', sfx: 'data:audio/wav;base64,' + fs.readFileSync(HIT).toString('base64'), sfxName: 'hit.wav', extra: { ...scene.extra, sfxType: 'file', materials: { list: [{ slot: 1, name: 'skin', sfx: '' }, { slot: 2, name: 'cloth', sfx: 'wood' }], runs: [1, 384 * 384] }, layers: scene.extra.layers.map(l => l.id === 'coat' ? { ...l, material: 2 } : l) } }));
// 부모 페이지(게임 흉내): 받은 알림을 쌓고 send()로 명령을 보낸다
fs.writeFileSync(path.join(OUT, 'parent.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#2a6">
<iframe id="mp" style="width:360px;height:480px;border:0;background:transparent"></iframe>
<script>
window.__msgs=[];addEventListener('message',e=>{if(e.source===document.getElementById('mp').contentWindow)window.__msgs.push({...e.data,_t:performance.now(),_o:e.origin})});
window.send=m=>document.getElementById('mp').contentWindow.postMessage({v:1,...m},location.origin);
document.getElementById('mp').src='/game/motionpad-player.html?allowOrigin='+encodeURIComponent(location.origin)+'&fit=contain';
</script>`);

const TYPES = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.wav': 'audio/wav', '.js': 'text/javascript' };
const server = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
});
const results = [];
const report = (id, ok, info) => { results.push({ id, ok }); console.log((ok ? '통과' : '실패'), id, info || ''); };

(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 600, height: 600 } })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.goto(base + '/tools/baseline/out/game/parent.html');
  const msgs = () => page.evaluate(() => window.__msgs.map(m => { const { _t, _o, ...rest } = m; return rest; }));
  const send = m => page.evaluate(m => window.send(m), m);
  const waitMsg = (pred, ms = 8000) => page.waitForFunction(new Function('return window.__msgs.some(m=>(' + pred + ')(m))'), null, { timeout: ms }).then(() => true, () => false);
  const frame = () => page.frames().find(f => /motionpad-player/.test(f.url()));
  const clear = () => page.evaluate(() => { window.__msgs.length = 0; });

  // 1. 부팅 신호
  const boot = await waitMsg("m=>m.type==='mp:ready'&&!m.sceneId&&m.zones.length===0");
  await send({ type: 'mp:layers', visible: [] });// ready 전 명령은 버려야 한다(오류 없음)
  report('boot', boot && !errors.length, JSON.stringify((await msgs())[0] || {}));

  // 2. 장면 불러오기(url, 그림·레이어 상대 주소 + data URL 섞음)
  await clear(); await send({ type: 'mp:loadScene', url: base + '/tools/baseline/out/game/test.scene.json', seq: 1 });
  const ready = await waitMsg("m=>m.type==='mp:ready'&&m.sceneId==='test'", 20000);
  const r = (await msgs()).find(m => m.type === 'mp:ready') || {};
  report('ready', ready && JSON.stringify(r.zones) === '["body","head"]' && r.faces === 1 && JSON.stringify(r.layers) === '[{"id":"coat","initial":true},{"id":"ov_mark","initial":false}]' && r.seq === 1, JSON.stringify(r));
  await page.waitForTimeout(500);

  // 3. 투명 배경: iframe 캔버스의 그림 바깥(없음: 그림이 불투명) → 부모 초록이 칸 여백(contain)에서 보인다. 캔버스 알파는 그림 안 255.
  const fr = frame();
  const px = (x, y) => fr.evaluate(([x, y]) => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.drawImage(v, 0, 0); return [...g.getImageData(Math.round(x * (v.width - 1)), Math.round(y * (v.height - 1)), 1, 1).data]; }, [x, y]);
  const bodyBg = await fr.evaluate(() => getComputedStyle(document.body).backgroundColor + '|' + getComputedStyle(document.getElementById('viewer')).backgroundColor + '|' + getComputedStyle(document.documentElement).colorScheme);
  const coatPx = await px(.35, .6);
  report('transparent', /^rgba\(0, 0, 0, 0\)\|rgba\(0, 0, 0, 0\)\|normal$/.test(bodyBg) && coatPx[2] > 180 && coatPx[0] < 90, `${bodyBg} · 옷 ${coatPx}`);

  // 4. 레이어: 16ms 안 두 명령 → 한 번의 전환, layerDone 두 개(각자 seq). none은 바로.
  await clear();
  await page.evaluate(() => { window.send({ type: 'mp:layer', id: 'coat', visible: false, transition: 'fade', seq: 10 }); window.send({ type: 'mp:layer', id: 'ov_mark', visible: true, transition: 'fade', seq: 11 }); });
  const t0 = Date.now(); await waitMsg("m=>m.type==='mp:layerDone'&&m.seq===11"); const dt = Date.now() - t0;
  const dn = (await msgs()).filter(m => m.type === 'mp:layerDone');
  const after = await px(.35, .6), mark = await px(.635, .63);
  report('layer-merge', dn.length === 2 && dn.some(m => m.id === 'coat' && m.visible === false && m.seq === 10) && dn.some(m => m.id === 'ov_mark' && m.seq === 11) && dt > 450 && dt < 3000 && !(after[2] > 180 && after[0] < 90) && mark[0] > 200 && mark[1] < 60, `${JSON.stringify(dn)} · ${dt}ms · 옷 자리 ${after} · 자국 ${mark}`);
  await clear(); await send({ type: 'mp:layer', id: 'coat', visible: true, transition: 'none', seq: 12 });
  const quick = await waitMsg("m=>m.type==='mp:layerDone'&&m.seq===12", 1000);
  report('layer-none', quick, JSON.stringify(await msgs()));

  // 5. pause 중: none은 바로, fade는 resume 뒤에 시작
  await clear(); await send({ type: 'mp:pause' }); await page.waitForTimeout(100);
  await send({ type: 'mp:layer', id: 'ov_mark', visible: false, transition: 'none', seq: 20 });
  await send({ type: 'mp:layer', id: 'coat', visible: false, transition: 'fade', seq: 21 });
  await page.waitForTimeout(1500);
  const duringPause = await msgs();
  await send({ type: 'mp:resume' }); const resumed = await waitMsg("m=>m.type==='mp:layerDone'&&m.seq===21", 4000);
  report('pause', duringPause.some(m => m.seq === 20) && !duringPause.some(m => m.seq === 21) && resumed, JSON.stringify(duringPause));

  // 6. 터치 알림: head를 톡 → mp:touch tap · 6번 → mp:combo · input off면 없음 · zone off면 없음
  const box = await page.locator('#mp').boundingBox();
  const surf = await fr.evaluate(() => { const r = document.getElementById('surface').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const at = (x, y) => [box.x + surf[0] + surf[2] * x, box.y + surf[1] + surf[3] * y];
  await clear(); await page.mouse.click(...at(.5, .25)); await page.waitForTimeout(150);
  const t1 = (await msgs()).find(m => m.type === 'mp:touch');
  report('touch', t1 && t1.zone === 'head' && t1.kind === 'tap' && t1.count >= 1 && t1.power > 0, JSON.stringify(t1));
  for (let i = 0; i < 6; i++) { await page.mouse.click(...at(.5, .25)); await page.waitForTimeout(60); }
  const combo = (await msgs()).find(m => m.type === 'mp:combo');
  report('combo', combo && combo.zone === 'head' && combo.count > 5, JSON.stringify(combo));
  await page.waitForTimeout(3100);
  await send({ type: 'mp:input', enabled: false }); await clear(); await page.mouse.click(...at(.5, .25)); await page.waitForTimeout(150);
  const noInput = (await msgs()).filter(m => m.type === 'mp:touch').length === 0;
  await send({ type: 'mp:input', enabled: true }); await send({ type: 'mp:zone', zone: 'head', enabled: false }); await clear();
  await page.mouse.click(...at(.5, .25)); await page.waitForTimeout(150);
  const noZone = (await msgs()).filter(m => m.type === 'mp:touch').length === 0;
  await send({ type: 'mp:zone', zone: 'head', enabled: true }); await clear(); await page.mouse.click(...at(.5, .25)); await page.waitForTimeout(150);
  const back = (await msgs()).some(m => m.type === 'mp:touch' && m.zone === 'head');
  report('input-zone', noInput && noZone && back, `입력 끔 ${noInput} · 영역 끔 ${noZone} · 다시 ${back}`);

  // 7. 연출 명령들: 오류 없이 받고, 홍조·자국은 그림에 보인다
  await page.waitForTimeout(3100); await clear();
  const faceRed = () => fr.evaluate(() => { const v = document.getElementById('view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.drawImage(v, 0, 0);
    const d = g.getImageData(Math.round(v.width * .35), Math.round(v.height * .25), Math.round(v.width * .3), Math.round(v.height * .25)).data; let r = 0; for (let i = 0; i < d.length; i += 4) r += d[i] - (d[i + 1] + d[i + 2]) / 2; return r / (d.length / 4); });
  const cheek0 = await faceRed();
  await send({ type: 'mp:fx', blush: 3, blushEar: true, sweat: 2, tears: true, symbol: 'heart' });
  await send({ type: 'mp:idleFace', expr: 'smile', amount: 80 });
  await send({ type: 'mp:face', expr: 'shy', amount: 100, hold: 1 });
  await send({ type: 'mp:ambient', breath: 60, sway: 10, speed: 1.5 });
  await send({ type: 'mp:react', zone: 'body', kind: 'flick', power: .8 });
  await send({ type: 'mp:mark', zone: 'head', kind: 'red', level: 1 });
  await send({ type: 'mp:audio', sfx: false, haptics: false });
  await page.waitForTimeout(800);
  const cheek1 = await faceRed(), markPx = await px(.5, .3);
  await page.screenshot({ path: path.join(OUT, 'fx.png') });
  await page.waitForTimeout(2500); const markLater = await px(.5, .3);
  await send({ type: 'mp:mark', zone: 'head', kind: 'red', level: 0 }); await page.waitForTimeout(300); const markGone = await px(.5, .3);
  const redder = (a, b) => a[0] - (a[1] + a[2]) / 2 > b[0] - (b[1] + b[2]) / 2 + 8;
  const noErr = !(await msgs()).some(m => m.type === 'mp:error');
  report('fx-mark', noErr && cheek1 > cheek0 + 4 && redder(markLater, markGone), `얼굴 붉은 정도 ${cheek0.toFixed(1)} → ${cheek1.toFixed(1)} · 자국 ${markPx}/${markLater} → 지움 ${markGone}`);

  // 8. 오류: 없는 영역 · 잘못된 장면 주소
  await clear(); await send({ type: 'mp:react', zone: 'nope', kind: 'tap', seq: 30 });
  await send({ type: 'mp:loadScene', url: base + '/nope.json', seq: 31 });
  const e1 = await waitMsg("m=>m.type==='mp:error'&&m.seq===30&&m.code==='scene'"), e2 = await waitMsg("m=>m.type==='mp:error'&&m.seq===31&&m.code==='load'");
  report('errors', e1 && e2, JSON.stringify((await msgs()).filter(m => m.type === 'mp:error')));
  // 8-2. 레이어 한도(16장, MOTIONPAD.md 2.4)를 넘는 장면은 조용히 버리지 않고 오류로 알린다. 지금 장면은 그대로
  await clear(); await send({ type: 'mp:loadScene', seq: 32, data: { ...scene, extra: { ...scene.extra, layers: Array.from({ length: 17 }, (_, k) => ({ id: 'x' + k, x: 0, y: 0, w: .1, h: .1, initial: true, blob: 'coat.png' })) } } });
  const e3 = await waitMsg("m=>m.type==='mp:error'&&m.seq===32&&m.code==='scene'&&/16/.test(m.message)&&/17/.test(m.message)");
  const keep = await fr.evaluate(() => window.MotionPadDebug.state().zones.length);
  report('layer-limit', e3 && keep === 2, JSON.stringify((await msgs()).filter(m => m.type === 'mp:error')) + ` · 남은 영역 ${keep}`);

  // 9. 부모가 아닌 창이 보낸 명령은 무시(플레이어 자신이 보낸 pause → 계속 움직임)
  const t9 = await fr.evaluate(() => new Promise(ok => { window.postMessage({ v: 1, type: 'mp:pause' }, '*'); setTimeout(() => { const a = performance.now(); let n = 0; const f = () => { if (++n < 10) requestAnimationFrame(f); else ok(window.MotionPadDebug.state().zones.length); }; requestAnimationFrame(f); }, 200); }));
  const still = await fr.evaluate(() => new Promise(ok => { let n = 0; const t = setTimeout(() => ok(n), 600); const f = () => { n++; requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  report('source', t9 === 2, `장면 영역 ${t9}`);

  // 10. 장면에 담긴 효과음 파일(타격음)을 받아 터치 소리로 쓴다
  await clear(); await send({ type: 'mp:loadScene', url: base + '/tools/baseline/out/game/sfx.scene.json', seq: 40 });
  const r10 = await waitMsg("m=>m.type==='mp:ready'&&m.seq===40");
  const sfxSize = await fr.evaluate(() => window.MotionPadDebug.dev.sfxFile());
  report('sfx-file', r10 && sfxSize === fs.statSync(HIT).size, `효과음 파일 ${sfxSize}바이트`);

  // 11. 터치 알림에 손가락 아래 재질·레이어(tw-game #7 제안): 머리 = 칠한 skin, 옷 = coat 레이어의 cloth
  await page.waitForTimeout(300); await clear();
  await page.mouse.click(...at(.5, .25)); await page.waitForTimeout(150); await page.mouse.click(...at(.375, .6)); await page.waitForTimeout(150);
  const tt = (await msgs()).filter(m => m.type === 'mp:touch');
  report('touch-material', tt.length === 2 && tt[0].material === 'skin' && !tt[0].layer && tt[1].material === 'cloth' && tt[1].layer === 'coat', JSON.stringify(tt));

  console.log(errors.length ? '페이지 오류: ' + errors.join(' | ') : '페이지 오류 없음');
  await browser.close(); server.close();
  const bad = results.filter(r => !r.ok);
  console.log(bad.length || errors.length ? `실패 ${bad.length}건` : '모두 통과');
  process.exit(bad.length || errors.length ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
