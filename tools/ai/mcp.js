#!/usr/bin/env node
// 모션패드 MCP 서버(표준 입출력). Claude 데스크톱·Claude Code 같은 AI 앱이 모션패드를 도구로 쓴다.
// 브라우저를 한 번 띄워 두고(상주) 명령만 주고받는다. 사진은 AI가 바로 볼 수 있게 응답에 그림으로 담는다.
// 설치·등록: docs/AI-MCP.md. 외부 패키지는 playwright 하나(MCP 통신은 직접 구현).
// 환경 변수: MP_HTML(모션패드 html 경로, 기본 저장소의 motionpad.html) · MP_SHOW=1(브라우저 창을 보이게) · MP_OUT(사진 폴더)
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), readline = require('readline');
const { Session } = require('./mp.js');

const OUT = process.env.MP_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'motionpad-'));
let session = null;
async function ready() {
  if (session) return session;
  const s = new Session(process.env.MP_HTML, OUT); s.headed = process.env.MP_SHOW === '1';
  await s.start(); session = s; return s;
}

const COMMANDS = `명령 하나 = {"cmd":"이름", ...인자}. 좌표는 그림 기준 0~1(왼쪽 위 0,0). 영역은 이름·id·순번으로 가리킨다("zone").
영역: wand{x,y,range?,outline?,op?,zone?,name?} 마술봉(outline:true = 둘레 테두리선까지, 움직이는 부위는 켠다) ·
 ellipse{x,y,rx,ry?,name?,op?,zone?} · polygon{points:[[x,y]..],name?,op?,zone?} (op:'add'|'subtract' + zone = 있는 영역에 더하기·빼기) ·
 set{zone, preset?, pivot?:[x,y], name?, strength, auto, autoStrength, autoAxis, autoSpeed, windStrength, breath, tapGain ...} ·
 select{zone} · remove{zone} · base{zone}(몸체) · hitTest{x,y}
 프리셋: soft, breathing, jelly, tail, flow, wind, ear, scarf. 계속 움직이게 하려면 auto:true.
전체: ambient{breath 0~100, sway 0~100, enabled} · blink{eyes:[{left:[x,y],right:[x,y],top:[x,y],bottom:[x,y]}], speed?, interval?}(눈꼬리 둘, 윗·아랫눈꺼풀 가운데)
레이어: layer{file:"그림 경로", name, x, y, scale(그림 폭 대비), rotate(도)} · layerRemove{id}
확인: info · shot{name?, grid?} 격자 사진 · zoomShot{x,y,w,h,name?} 부분 확대 1% 격자 · play{frames?,ms?} 플레이 잔상·차이 숫자 ·
 touchShots{zone, power?, at?} 터치 반응 잔상 · touch{zone} · undo · wait{ms}
고르기 요령: 먼저 shot으로 자리를 어림하고, 작은 곳(눈꼬리 등)은 zoomShot으로 확인하고 고친다. 움직임 크기는 play의 changedArea 숫자로 잰다.`;

const TOOLS = [
  { name: 'motionpad_open', description: '모션패드에 그림(png·jpg·webp) 또는 프로젝트 파일(.motionpad.json)을 연다. 작업 시작 때 한 번. 결과로 지금 상태(info)를 돌려준다.',
    inputSchema: { type: 'object', properties: { image: { type: 'string', description: '그림 파일 경로' }, project: { type: 'string', description: '프로젝트 파일 경로' } } } },
  { name: 'motionpad_run', description: '모션패드 명령을 차례로 실행한다. 사진 명령(shot·zoomShot·play·touchShots)의 사진은 응답에 그림으로 붙는다. 하나가 실패하면 거기서 멈춘다(optional:true면 계속).\n' + COMMANDS,
    inputSchema: { type: 'object', properties: { commands: { type: 'array', items: { type: 'object' }, description: '명령 목록' } }, required: ['commands'] } },
  { name: 'motionpad_save', description: '지금 작업을 프로젝트 파일(.motionpad.json)로 저장한다. 사용자는 이 파일을 모션패드에서 열어 이어 고치거나 영상으로 내보낸다.',
    inputSchema: { type: 'object', properties: { path: { type: 'string', description: '저장할 경로(.motionpad.json)' } }, required: ['path'] } }
];

const img = f => ({ type: 'image', mimeType: 'image/png', data: fs.readFileSync(path.join(OUT, f)).toString('base64') });
const text = v => ({ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v) });

async function call(name, a = {}) {
  const s = await ready();
  if (name === 'motionpad_open') {
    if (a.project) await s.openProject(path.resolve(a.project));
    else if (a.image) await s.run({ cmd: 'openImage', file: path.resolve(a.image) });
    else throw Error('image나 project 중 하나가 필요합니다.');
    return [text(await s.api('info', []))];
  }
  if (name === 'motionpad_run') {
    const out = [], results = [];
    for (const c of a.commands || []) {
      try {
        const r = await s.run(c); results.push({ cmd: c.cmd, ok: true, result: r });
        if (r && r.saved) out.push(img(r.saved));
        if (r && r.onion) out.push(img(r.onion), img(r.frames));
      } catch (e) { results.push({ cmd: c.cmd, ok: false, error: String(e.message || e).replace(/^.*Error: /s, '').split('\n')[0] }); if (!c.optional) break; }
    }
    if (s.errors.length) results.push({ appErrors: s.errors.splice(0) });
    return [text(results), ...out];
  }
  if (name === 'motionpad_save') {
    const f = path.resolve(a.path); fs.writeFileSync(f, JSON.stringify(await s.api('project', [])));
    return [text({ saved: f })];
  }
  throw Error(`없는 도구: ${name}`);
}

const send = m => process.stdout.write(JSON.stringify(m) + '\n');
const rl = readline.createInterface({ input: process.stdin });
let queue = Promise.resolve();// 명령은 하나씩(같은 브라우저를 쓰므로)
rl.on('line', line => {
  let m; try { m = JSON.parse(line); } catch { return; }
  queue = queue.then(async () => {
    const reply = result => m.id != null && send({ jsonrpc: '2.0', id: m.id, result });
    try {
      if (m.method === 'initialize') reply({ protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'motionpad', version: '1.0.0' } });
      else if (m.method === 'tools/list') reply({ tools: TOOLS });
      else if (m.method === 'tools/call') {
        try { reply({ content: await call(m.params.name, m.params.arguments) }); }
        catch (e) { reply({ content: [text(String(e.message || e))], isError: true }); }
      }
      else if (m.method === 'ping') reply({});
      else if (m.id != null) send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `모르는 요청: ${m.method}` } });
    } catch (e) { if (m.id != null) send({ jsonrpc: '2.0', id: m.id, error: { code: -32603, message: String(e.message || e) } }); }
  });
});
rl.on('close', async () => { await queue; await session?.close(); process.exit(0); });
