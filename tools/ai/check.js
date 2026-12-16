#!/usr/bin/env node
// AI 명령 창구 시험: 명령 결과가 화면(패널 값)·되돌리기·저장 파일과 맞는지. node tools/ai/check.js
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const { Session } = require('./mp.js');
const FIX = path.join(__dirname, '../baseline/fixtures/character.png');
(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'mpai-')), s = new Session(null, out); let fail = 0;
  const ok = (name, cond, extra = '') => { console.log((cond ? '통과' : '실패') + ' · ' + name + (extra ? ' ' + extra : '')); if (!cond) fail++; };
  try {
    await s.start();
    await s.run({ cmd: 'openImage', file: FIX });
    const e = await s.run({ cmd: 'ellipse', x: .5, y: .45, rx: .12, ry: .1, name: '배' });
    ok('새 영역', e.name === '배' && e.kind === 'ellipse');
    await s.run({ cmd: 'set', zone: '배', strength: 44, preset: 'jelly' });
    const ui = await s.page.evaluate(() => [document.getElementById('strengthInput').value, document.getElementById('nameInput').value]);
    ok('패널이 명령 값을 보여 줌', ui[0] === '44' && ui[1] === '배', JSON.stringify(ui));
    await s.run({ cmd: 'undo' });
    const back = (await s.run({ cmd: 'info' })).zones[0];
    ok('되돌리기 한 칸 = 명령 하나', back.strength !== 44 && back.preset === 'custom', `${back.strength}/${back.preset}`);
    let bad = null; try { await s.run({ cmd: 'set', zone: '배', kind: 'brush' }); } catch (err) { bad = err.message; }
    ok('바꿀 수 없는 값은 거절', /바꿀 수 없는/.test(bad || ''));
    const w = await s.run({ cmd: 'wand', x: .5, y: .45, op: 'add', zone: '배' });
    ok('마술봉 더하기는 같은 영역', w.name === '배' && (await s.run({ cmd: 'info' })).zones.length === 1);
    await s.run({ cmd: 'ambient', breath: 10, sway: 0 });
    ok('전체 숨 막대', await s.page.evaluate(() => document.getElementById('ambientBreath').value) === '10');
    const p = await s.run({ cmd: 'project' }), f = path.join(out, 'p.motionpad.json'); fs.writeFileSync(f, JSON.stringify(p));
    await s.openProject(f); const again = await s.run({ cmd: 'info' });
    ok('저장 파일 왕복', again.zones.length === 1 && again.zones[0].name === '배' && again.ambient.breath === 10);
    ok('앱 오류 없음', !s.errors.length, s.errors.join(' | '));
  } finally { await s.close(); }
  console.log(fail ? `실패 ${fail}건` : '모두 통과'); process.exit(fail ? 1 : 0);
})();
