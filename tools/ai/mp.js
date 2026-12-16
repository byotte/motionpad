#!/usr/bin/env node
// AI 명령 도구. 모션패드를 브라우저(Playwright)에 띄우고 window.motionpadAI 명령을 차례로 실행한 뒤 프로젝트 파일과 사진을 남긴다.
//   node tools/ai/mp.js --project 작업.motionpad.json [--image 그림.png] --do 명령들.json|'[...]' [--out 폴더] [--html motionpad.html]
// 상태는 프로젝트 파일 하나. --project 파일이 있으면 열고, 없으면 --image로 시작한다. 끝나면 같은 파일에 저장한다.
// 명령 하나 = {"cmd":"이름", ...인자}. 앱 명령(docs/progress/ai-control.md 2장, src/js/ai-api.js)은 인자를 그대로 넘긴다.
//   영역을 가리키는 명령(set·select·remove·base·touch·hitTest·layerRemove)은 첫 인자를 "zone"(또는 x,y)으로.
//   그림 파일은 "file":"경로"로 주면 도구가 읽어 넘긴다(openImage·layer).
// 도구 명령: shot{name,grid=true,view='edit'} · zoomShot{name,x,y,w,h} · play{name,frames=8,ms=150} · touchShots{name,zone,power,at,frames=8,ms=60} · wait{ms}
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const dataURL = f => `data:${MIME[path.extname(f).toLowerCase()] || 'image/png'};base64,` + fs.readFileSync(f).toString('base64');
const rafs = (p, n) => p.evaluate(n => new Promise(r => { let k = 0; const f = () => ++k >= n ? r() : requestAnimationFrame(f); requestAnimationFrame(f); }), n);

// 브라우저 하나에 앱 하나. 나중에 MCP 상주 방식에서 그대로 띄워 두고 run()만 여러 번 부른다.
class Session {
  constructor(html, outDir) { this.html = path.resolve(html || path.join(ROOT, 'motionpad.html')); this.out = outDir; }
  async start() {
    this.browser = await chromium.launch({ headless: !this.headed });
    const ctx = await this.browser.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined }); } catch (_) {} });
    this.page = await ctx.newPage(); this.errors = [];
    this.page.on('pageerror', e => this.errors.push(String(e)));
    await this.page.goto('file://' + this.html);
    await this.page.waitForFunction(() => window.motionpadAI);
  }
  async openProject(file) {
    await this.page.setInputFiles('#backupFile', file);
    await this.page.waitForSelector('.workspace:not([hidden])'); await rafs(this.page, 6);
  }
  api(cmd, args) {
    return this.page.evaluate(async ([cmd, args]) => {
      const f = window.motionpadAI[cmd]; if (typeof f !== 'function') throw Error(`없는 명령: ${cmd}`);
      return f(...args);
    }, [cmd, args]);
  }
  async png(buffer) { return 'data:image/png;base64,' + buffer.toString('base64'); }
  save(name, url) { const f = path.join(this.out, name + '.png'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); return f; }
  // 그림이 놓인 자리(화면 px). 플레이 화면에서도 같은 #view 캔버스를 쓴다.
  rect() { return this.page.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }); }
  async grab(sub) { const r = await this.rect(); const c = sub ? { x: r.x + sub.x * r.width, y: r.y + sub.y * r.height, width: sub.w * r.width, height: sub.h * r.height } : r; return this.png(await this.page.screenshot({ clip: c })); }
  // 사진 위에 눈금. step = 눈금 간격(그림 기준), box = 이 사진이 그림의 어디인지
  overlayGrid(url, step, box, width) {
    return this.page.evaluate(async ([url, step, box, width]) => {
      const im = new Image(); im.src = url; await im.decode();
      const W = width || im.naturalWidth, H = Math.round(W * im.naturalHeight / im.naturalWidth), c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, W, H);
      g.font = `${Math.max(10, Math.round(W / 70))}px sans-serif`; g.lineWidth = 1;
      const k = Math.round(1 / step), lab = v => (Math.round(v * 1000) / 1000).toString();
      for (let i = Math.ceil(box.x * k); i <= Math.floor((box.x + box.w) * k); i++) {
        const v = i / k, px = (v - box.x) / box.w * W, major = i % 5 === 0;
        g.strokeStyle = major ? 'rgba(255,0,80,.75)' : 'rgba(255,0,80,.35)'; g.beginPath(); g.moveTo(px + .5, 0); g.lineTo(px + .5, H); g.stroke();
        if (major || k <= 20) { g.fillStyle = '#fff'; g.fillRect(px + 2, 2, g.measureText(lab(v)).width + 4, 14); g.fillStyle = '#c00050'; g.fillText(lab(v), px + 4, 13); }
      }
      for (let i = Math.ceil(box.y * k); i <= Math.floor((box.y + box.h) * k); i++) {
        const v = i / k, py = (v - box.y) / box.h * H, major = i % 5 === 0;
        g.strokeStyle = major ? 'rgba(0,120,255,.75)' : 'rgba(0,120,255,.35)'; g.beginPath(); g.moveTo(0, py + .5); g.lineTo(W, py + .5); g.stroke();
        if (major || k <= 20) { g.fillStyle = '#fff'; g.fillRect(2, py + 2, g.measureText(lab(v)).width + 4, 14); g.fillStyle = '#0050c0'; g.fillText(lab(v), 4, py + 13); }
      }
      return c.toDataURL('image/png');
    }, [url, step, box, width]);
  }
  // 여러 장면을 견줘 잔상(첫 장 + 가장 다른 장 반씩)과 차이 지도, 숫자를 만든다
  motionSummary(frames) {
    return this.page.evaluate(async frames => {
      const ims = await Promise.all(frames.map(async u => { const im = new Image(); im.src = u; await im.decode(); return im; }));
      const W = Math.min(600, ims[0].naturalWidth), H = Math.round(W * ims[0].naturalHeight / ims[0].naturalWidth);
      const px = ims.map(im => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(im, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; });
      const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 45) n++; return n; };
      let best = 1, bestN = -1; for (let k = 1; k < px.length; k++) { const n = diff(px[0], px[k]); if (n > bestN) { bestN = n; best = k; } }
      const c = document.createElement('canvas'); c.width = W * 2; c.height = H; const g = c.getContext('2d');
      g.globalAlpha = .5; g.drawImage(ims[0], 0, 0, W, H); g.drawImage(ims[best], 0, 0, W, H); g.globalAlpha = 1;
      const a = px[0], b = px[best], map = g.createImageData(W, H); let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0;
      for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]), on = d > 45, p = i / 4, x = p % W, y = (p / W) | 0;
        const l = (a[i] + a[i + 1] + a[i + 2]) / 9; if (on && (x < W * .01 || x > W * .99 || y < H * .01 || y > H * .99)) { map.data[i + 3] = 255; continue; } map.data[i] = on ? 255 : l; map.data[i + 1] = on ? 30 : l; map.data[i + 2] = on ? 60 : l; map.data[i + 3] = 255;
        if (on) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      g.putImageData(map, W, 0);
      const r = v => Math.round(v * 1000) / 1000;
      return { url: c.toDataURL('image/png'), changedArea: r(n / (W * H)), peakFrame: best, changedBox: n ? [r(x0 / W), r(y0 / H), r((x1 + 1) / W), r((y1 + 1) / H)] : null };
    }, frames);
  }
  async view(kind) { await this.api('view', [kind]); await rafs(this.page, 4); }
  async capture(name, n, ms, before) {
    await this.view('play'); if (before) await before(); const frames = [];
    for (let k = 0; k < n; k++) { frames.push(await this.grab()); await this.page.waitForTimeout(ms); }
    const s = await this.motionSummary(frames); this.save(name + '-onion', s.url);
    const strip = await this.page.evaluate(async frames => { const ims = await Promise.all(frames.map(async u => { const im = new Image(); im.src = u; await im.decode(); return im; }));
      const w = 240, h = Math.round(w * ims[0].naturalHeight / ims[0].naturalWidth), c = document.createElement('canvas'); c.width = w * ims.length; c.height = h;
      ims.forEach((im, i) => c.getContext('2d').drawImage(im, i * w, 0, w, h)); return c.toDataURL('image/png'); }, frames);
    this.save(name + '-frames', strip); await this.view('edit');
    return { onion: name + '-onion.png', frames: name + '-frames.png', changedArea: s.changedArea, changedBox: s.changedBox, peakFrame: s.peakFrame };
  }
  async run(c) {
    const { cmd, ...a } = c;
    if (cmd === 'wait') { await this.page.waitForTimeout(a.ms || 300); return { waited: a.ms || 300 }; }
    if (cmd === 'shot') { await this.view(a.view || 'edit'); const url = await this.grab(); this.save(a.name || 'shot', a.grid === false ? url : await this.overlayGrid(url, .05, { x: 0, y: 0, w: 1, h: 1 }, 1000)); return { saved: (a.name || 'shot') + '.png' }; }
    if (cmd === 'zoomShot') { await this.view(a.view || 'edit'); const box = { x: a.x, y: a.y, w: a.w || .2, h: a.h || a.w || .2 };
      const url = await this.grab(box); this.save(a.name || 'zoom', await this.overlayGrid(url, box.w > .3 ? .02 : .01, box, 900)); return { saved: (a.name || 'zoom') + '.png', box }; }
    if (cmd === 'play') return this.capture(a.name || 'play', a.frames || 8, a.ms || 150);
    if (cmd === 'touchShots') return this.capture(a.name || 'touch', a.frames || 8, a.ms || 60, () => this.api('touch', [a.zone, { power: a.power ?? 1, at: a.at }]));
    const args = [];
    if (['set', 'select', 'remove', 'base', 'touch', 'layerRemove'].includes(cmd)) { args.push(a.zone ?? a.id); delete a.zone; delete a.id; }
    if (cmd === 'hitTest') return this.api(cmd, [a.x, a.y]);
    if (cmd === 'openImage') return this.api(cmd, [dataURL(a.file), a.name || path.basename(a.file).replace(/\.[^.]+$/, '')]);
    if (cmd === 'layer') { const f = a.file; delete a.file; return this.api(cmd, [dataURL(f), a]); }
    if (cmd === 'set') { const { props, ...rest } = a; args.push(props || rest); return this.api(cmd, args); }
    if (cmd === 'touch') { args.push(a); return this.api(cmd, args); }
    if (['info', 'undo', 'project'].includes(cmd) || args.length) return this.api(cmd, args);
    return this.api(cmd, [a]);
  }
  async close() { await this.browser?.close(); }
}

async function main() {
  const argv = process.argv.slice(2), opt = {};
  for (let i = 0; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1];
  if (!opt.project || !opt.do) { console.error('사용법: node tools/ai/mp.js --project 작업.motionpad.json [--image 그림.png] --do 명령들.json [--out 폴더]'); process.exit(2); }
  const cmds = JSON.parse(fs.existsSync(opt.do) ? fs.readFileSync(opt.do, 'utf8') : opt.do);
  const out = path.resolve(opt.out || path.dirname(path.resolve(opt.project))); fs.mkdirSync(out, { recursive: true });
  const s = new Session(opt.html, out), results = [];
  try {
    await s.start();
    if (fs.existsSync(opt.project)) await s.openProject(opt.project);
    else if (opt.image) results.push({ cmd: 'openImage', ok: true, result: await s.run({ cmd: 'openImage', file: opt.image }) });
    else throw Error('프로젝트 파일이 없으면 --image가 필요합니다.');
    for (const c of cmds) {
      try { results.push({ cmd: c.cmd, ok: true, result: await s.run(c) }); }
      catch (e) { results.push({ cmd: c.cmd, ok: false, error: String(e.message || e).replace(/^.*Error: /s, '').split('\n')[0] }); if (!c.optional) break; }
    }
    fs.writeFileSync(opt.project, JSON.stringify(await s.api('project', [])));
    const info = await s.api('info', []);
    console.log(JSON.stringify({ results, info, errors: s.errors, out }, null, 1));
  } finally { await s.close(); }
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { Session };
