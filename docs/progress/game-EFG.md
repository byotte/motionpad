# 게임판 단계 E·F·G — 플레이어 빌드, 주고받는 말, 시험 (2026-12-10)

기준: tw-game `docs/MOTIONPAD.md` 5장(v1, 이슈 #5로 5.6 확정 — PR #3). 사용법은 `game/README.md`.

## E 게임판 빌드
- `tools/build.js`가 기본 빌드 때 `game/motionpad-player.html`(같은 소스, 효과음 base64·터치 파일 틀 없음, `<html class="gamePlayer">`, 약 621KB)과 `game/sfx/*.wav`를 함께 만든다. `--check`도 둘 다 확인.
- 게임판 동작(`core.js` `gamePlayer`): 플레이 화면만(편집 화면·아이콘·안내·음악 플레이어 숨김, viewer.css 끝), 바탕 투명(D), 전체 화면 요청·돌아가기 없음, `color-scheme:normal`(부모와 다르면 iframe 뒤가 불투명해지는 브라우저 규칙), 그림 긴 변 2048(`GAME_LONG_SIDE`, layers.js 한 곳), 그리는 크기 상한 2048(편집기 1700), ResizeObserver로 칸에 맞춤, 주소 `fit=cover`면 칸을 꽉 채움.
- 효과음: 장면이 쓰는 것(전체 + 영역별)만 `sfx/이름.wav`를 받아 온다(장면 `sfxBase`로 바꿈). 오디오는 첫 터치 뒤.
- 편집기 **파일 → 게임 장면으로 내보내기**: 프로젝트 파일 형식(레이어 있으면 판 3), 그림·레이어를 긴 변 2048까지 줄임, 음악 뺌, `sceneId` = 프로젝트 이름(영문·숫자만 남김). 영역 이름이 ID 형식이 아니면 알려 줌(저장은 함).

## F 주고받는 말(`src/js/game-player.js`)
- 받기: 부모 창 + allowOrigin(없으면 같은 origin, `null`은 적었을 때만 → 답은 `'*'`)만. `v:1`·`mp:` 아니면 무시. 장면 ready 전엔 `mp:loadScene`만.
- 명령: loadScene(url|data, 그림·레이어는 data URL 또는 장면 기준 상대 주소, 실패 = error load/scene/webgl) · input · zone(터치 반응만 끔, 움직임은 그대로) · layer(16ms 안 같은 종류·길이는 한 전환, 같은 레이어를 여러 번 바꾸면 마지막 값, 알림은 명령마다 seq, none은 줄 서지 않고 즉시·pause 중에도, fade·sparkle은 pause면 resume 뒤 시작) · layers(즉시 일괄) · idleFace(평소 표정을 대신, `none`은 끔) · face(일시 표정, hold초 뒤 0.6초에 풀림, 기본 1.5초) · fx(외부 FX 채널: blush 0~3 → 홍조 0·35·65·100을 표정 값과 max, blushEar, sweat 0~3, tears, symbol anger·heart(sparkle도 받음), 보낸 키만 바꿈, duration이면 끝난 뒤 이전 값 — 그사이 같은 키 새 명령이 이김) · react(tap·flick, 영역 가운데) · mark(red·crack, level 0~1, x·y 생략 시 영역 가운데, 명령 자국은 저절로 사라지지 않음, level 0 = 그 영역 자국 지움) · ambient(breath·sway 0~100 또는 0~1, speed 0.5~2 = 몸체 호흡·흔들림 시계만, enabled) · audio(sfx·haptics) · pause/resume(그리기·물리 시간 멈춤).
- 세기(amount)는 0~100(%) 또는 0~1 둘 다 받는다(1 넘으면 %로 봄).
- 알림: ready(부팅 1번 + 장면마다, zones = 영역 이름, faces, layers {id,initial}, seq) · layerDone · touch(tap·hold·drag·flick·stroke, power 0~1, duration 초, count = 그 영역 최근 3초 터치 수) · combo(3초 안 5번 초과면 터치마다) · error.
- 셰이더: 몸체 호흡·흔들림 시계를 `u_ambT`로 분리(게임판은 speed를 곱한 시계, 편집기는 지금처럼 elapsed). 영역 uniform 수는 그대로.

## G 시험·무게
- `node tools/game/bridge_check.js`: 12항목 통과(boot·ready·transparent·layer-merge·layer-none·pause·touch·combo·input-zone·fx-mark·errors·source).
- `node tools/game/perf_check.js`(헤드리스 소프트웨어 그래픽, 상대 비교만): 2048² 그림 + 화면 가득한 레이어 8장 장면 불러오기 약 1.0초, 전환 중 프레임 시간 평소의 약 1.3배(두 번 그리기), 전환 명령→끝 1.79초(길이 1.5초 + 다시 합치기 약 0.3초), JS 힙 111MB(캔버스 메모리 제외). 실기기(폴드8) 확인은 사용자.
- 편집기 전체 `fix_check` 통과, `build --check` 일치, `token_check` 0건.

## 12-10 추가: 불러온 효과음 파일도 게임으로
- 사용자 요청(타격음 등). 게임 장면 내보내기가 '불러온 효과음' 파일을 `sfx`(data URL)·`sfxName`으로 담는다(소리 창에서 '불러온 효과음'을 골랐을 때). 게임판은 `sfx`를 data URL 또는 장면 기준 주소로 받아 터치 소리로 쓴다. 영역별 효과음 칸은 여전히 내장 소리만 고른다(불러온 파일은 전체 1개).
- 시험: `fix_check scenesfx`(내보낸 파일에 담김), `bridge_check` sfx-file(게임판이 받아 씀) 통과. 이제 bridge_check 13항목.

## 남은 것
- 실기기에서 프레임·메모리, 첫 터치 전 효과음 지연(받아 오는 시간).
- 레이어별 고유 물리(치맛자락만 따로)는 약속하지 않은 2단계 옵션.
