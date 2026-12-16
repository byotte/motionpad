# 이어받기 — 지금 상태 한 장 (2026-12-15 새로 씀)

새 대화창은 이 순서로 읽는다.
1. `CLAUDE.md` (작업 규칙)
2. **이 파일** (지금 어디까지 왔고 무엇이 남았나)
3. 할 일에 따라: `BACKLOG.md`(앞으로 넣을 것) · `TW-GAME.md`(게임 쪽과 주고받은 것) · `README.md`(단계별 기록 목록과 늘 지키는 규칙)
4. 필요한 단계 기록 파일만. 옛 이어받기 문서와 일지는 `history/`(따르지 말고 경위 확인용으로만).

이 파일은 **덮어써서 늘 최신으로** 유지한다. 일이 끝나면 아래 '최근 한 일'에 한 줄, 남은 일은 `BACKLOG.md`나 `TW-GAME.md`로.

## 지금 모습
- **main = `00779d7`(PR #33, 2026-12-16).** 작업 가지는 세션마다 새로 받는다. 옛 문서에 나오는 가지 이름(`kind-lamport`, `pensive-curie`, `x6d2mf` 등)은 모두 끝난 것이다.
- 공개 주소: https://byotte.github.io/motionpad/motionpad.html (main의 `motionpad.html`). 게임판은 같은 사이트 `game/motionpad-player.html`(게임이 iframe으로 띄움, 사용자가 직접 열 일 없음).
- 편집기: 0~3단계, 작업지시서 A·B·F·G-1·H, 터치 재작업, 얼굴 표정 1~6단계, 소리 상자·재질 지도까지 완료. 초심자 레이아웃(C·D)은 2026-11-27 백지화해 원래 1·2·3·4 패널(+ 5. 착장 레이어)로.
- 게임용 플레이어: 단계 A~G 완료, 레이어 16장. 연동 규격은 tw-game `docs/MOTIONPAD.md`.

## 최근 한 일 (최신이 위)
| 날짜 | PR | 내용 | 기록 |
|---|---|---|---|
| 12-16 | (이 PR) | 게임 `mp:fx tears`로 켠 눈물이 그림 전체 숨쉬기·흔들림을 따라가게 (mp #34). 시험 `tools/game/fx_follow_check.js` | `TW-GAME.md` |
| 12-16 | #33 | 영역의 소속 레이어: 그 레이어가 보일 때만 움직이고 터치(BACKLOG 옛 2-1) | `zone-layer.md` |
| 12-16 | #32 | 열기·이어하기 뒤 레이어 재질 칸에 '재질 없음'만 뜨던 버그 (BACKLOG 1-1 ①) | `BACKLOG.md` 1-1 |
| 12-16 | #30 | skin 재질을 고른 레이어(헤드 등)도 맞은 자리 빨개짐을 받게 | `sound-material.md` 맨 아래 |
| 12-14 | #24 | 착장 레이어 한도 8 → 16장, 넘으면 `mp:error` (mp #23) | `game-layer16.md` |
| 12-14 | #20 | 눈 깜빡임이 안경 같은 착장 레이어를 끌고 내려오지 않게 | `sound-material.md` 맨 아래 |
| 12-14 | #19 | 옷 레이어가 덮은 곳엔 맞은 자리 빨개짐·갈라짐이 생기지 않게 | `sound-material.md` 맨 아래 |
| 12-12 | #18 | 착장 레이어를 오른쪽 '5. 착장 레이어' 칸으로, 새 영역이 몸체로 바뀌던 버그 | `outfit-panel.md` |
| 12-10 | — | 소리 상자·재질 지도, 게임 장면 효과음 파일, 게임판 A~G | `sound-material.md`, `game-*.md` |

## 지금 남은 일 (급한 순서)
1. **이어하기 뒤 착장 레이어 설정이 빠지는 버그** — (재질 칸은 12-16 해결) '보이기를 바꿀 때' 설정 저장 안 됨 등. 다음 업그레이드 때 가장 먼저. 자세히 `BACKLOG.md` 1-1.
2. **게임 쪽 일** — `TW-GAME.md` '지금 남은 것': `_l` 기준 답 대기(tw #6), 게임의 16장 플레이어 교체(tw PR #19), 사용자가 1스테이지 장면을 mp #26 목록(레이어 9장·영역 7개)대로 다시 내보내기, mp #21·#22·#26에 확인 답 달기(코드는 이미 맞음).
3. **사용자 확인** — PC 재확인 → 폰 검수(폴드 8, 게임판 무게 포함) → 피드백 반영.
4. **보류·검토 중(실행 금지)** — 겹치는 기능 정리, 몸체→연속 움직임 합병, 카드 재설계. `BACKLOG.md` 2장.
5. 사용자 판단 대기(E 샘플, G-2 이음매, I 얼굴 초안 등)와 v2 아이디어는 `BACKLOG.md` 3~7장.

## 일할 때 꼭 알아 둘 것
- 고치는 곳은 `src/`. `motionpad.html`·`game/motionpad-player.html`은 `node tools/build.js`로 만드는 결과물(`--check` 커밋 전). 게임판 코드는 `src/js/game-player.js`·`layers.js`.
- 시험: `node tools/baseline/fix_check.js [항목]`(항목 이름은 파일 안 `tests`), 게임판 `node tools/game/bridge_check.js`, 디자인 값 `node tools/design/token_check.js`(0건). 무거운 시험은 하나씩, `timeout`을 걸고. 옛 도구(shape_check 등)는 `tools/baseline/detail_mode.js`로 '자세히' 화면에서 돈다.
- 단계마다 커밋을 나누고 `backups/README.md` 표에 한 줄. 원격 태그는 못 올려 커밋 번호로 적는다.
- 셰이더 판 셋: 기본판, 얼굴판(`#define FACE`), 얼굴+빈자리 채우기판(`FACE_TAIL`). 회전 각도 `u_chainMid.w`, 그림 비 `u_aspect`.
- 영역 그리기 안내: 옷 레이어를 **모두 켠 상태**에서 그린다(옷자락까지 덮어야 같이 흔들림).
- 사용자가 "검토만/보고부터/실행하지 말라"고 하면 코드를 고치지 않는다. 늘 지키는 규칙 전체는 `README.md` 맨 아래.
