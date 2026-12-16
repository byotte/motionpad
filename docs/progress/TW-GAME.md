# tw-game과 주고받은 것 (요청·답·반영 장부)

> 2026-12-15 처음 만듦. **연동 규격의 유일한 기준은 tw-game 저장소 `docs/MOTIONPAD.md`다.** 이 파일은 규격이 아니라 "누가 무엇을 요청했고, 어디에 반영됐고, 무엇이 남았는지"를 적는 장부다. 규격 내용과 다르면 MOTIONPAD.md를 따른다.
> - tw-game은 **읽기만** 한다(커밋·브랜치·PR 금지). 우리 쪽 요청·질문은 **tw-game 이슈**로 남긴다. 게임 쪽 요청은 **MotionPad 이슈**로 온다.
> - 이슈 번호는 저장소가 둘이라 헷갈린다. 늘 `tw #번호`(jjum22/tw-game), `mp #번호`(byotte/motionpad)로 적는다.
> - 새 요청·답이 생기면 아래 표에 한 줄 더하고, '남은 것'을 고친다. 작업을 시작하기 전에 MOTIONPAD.md와 두 저장소의 열린 이슈를 다시 확인한다.
> - 게임 쪽에 그대로 전할 문장은 사용자에게 코드 블록으로 준다.

## 지금 남은 것 (2026-12-15 확인)
| 무엇 | 누가 할 일 | 상태 |
|---|---|---|
| `_l`·`_r`이 화면 왼쪽인지 캐릭터 왼쪽인지 (tw #6 ②) | 게임 쪽 답 | **답 없음, 이슈 열림.** 그동안 '화면에서 보는 왼쪽 = `_l`'로 안내. 답이 오면 그림 체크리스트(공유 폴더)를 맞춘다 |
| tw #6 ① 레이어 총수에 `ov_` 포함? | — | 사실상 답 나옴: MOTIONPAD.md 2.4 "의상·액세서리·`ov_`·교체·포즈 레이어 모두 합쳐 16장". 이슈는 ② 때문에 열려 있음 |
| 게임이 16장 플레이어로 바꿔 끼움 (tw PR #19) | 게임 쪽 | **열림.** `public/motionpad/motionpad-player.html`을 우리 main `ea21d33`의 `game/`으로 교체 |
| 1스테이지 장면 다시 내보내기 (mp #26, tw PR #20) | **사용자(MotionPad 편집기)** | 2026-12-15 목록 바뀜(옛 안내 `ov_flush`·`ov_afterglow`는 취소). 레이어 9장: `cap` `glasses` `hoodie` `sweatpants` `underwear`(시작 때 보임 켬) / `base_white_act2`(2막 교체, `base_white_nocut`과 같은 캔버스·위치, 그 바로 위·`underwear`보다 아래) `base_white_nocut` `head`(교체, 시작 때 보임 **직접 끔**) / `ov_flush`(전신 홍조 한 장, `ov_`라 자동으로 꺼짐). 영역 7개: `head` `body` `pelvis` `cheek_l` `cheek_r` `ear_l` `ear_r`. 하나라도 빠지면 게임이 장면을 열지 않는다 |
| mp #26 1스테이지 목록 변경 알림 | 우리(답 달기) | **코드 고칠 것 없음**(기존 `mp:layer`·16장으로 충분). 규격 PR tw #20은 2026-12-15 기준 아직 열림 → 머지되면 MOTIONPAD.md 2.4 다시 확인 |
| mp #21 시간 단위는 초 | 우리(답 달기) | **코드는 이미 맞음**(`src/js/game-player.js`: `duration`·`hold`를 초로 받고 레이어 전환은 10초에서 자름). 이슈에 확인 답을 달고 닫으면 끝 |
| mp #22 교체 레이어 설명 추가 | 우리(답 달기) | **새 기능 필요 없음**(MOTIONPAD.md 2.4: 기존 `mp:layer … transition:'none'`로 충분, 16장에 같이 셈). 확인 답을 달고 닫으면 끝 |
| tw #5 5.6 확정 항목 | — | 끝남(MOTIONPAD.md 5.1·5.6에 반영, tw PR #3). 이슈만 열려 있음 |
| tw #22 영역의 소속 레이어 규칙 한 줄 | 게임 쪽 답 | **열림(12-16).** 게임 코드 변경 없음. MOTIONPAD.md에 "게임이 켰고(`mp:zone`) 소속 레이어가 보일 때만 반응" 문장을 넣자는 제안 |
| 실기기 확인(폴드 8) | 사용자 | 게임판 무게·첫 터치 효과음 지연·16장 메모리 |

## 주고받은 기록 (오래된 순)
| 날짜 | 번호 | 방향 | 내용 | 결과·반영 |
|---|---|---|---|---|
| 12-10 | tw #4 (PR) | 게임 | 협업 규칙: 서로 저장소 읽기만, 규격 기준은 MOTIONPAD.md | 머지. 우리 `CLAUDE.md`에도 같은 규칙 |
| 12-10 | tw #5 | 우리 → 게임 | 5.6 확정 대기 6항목 답(①부팅 직후 빈 ready ②병합돼도 명령별 seq ③duration fx는 일시 효과 ④쿼리 allowOrigin ⑤pause 중 상태 적용·전환은 resume 뒤 ⑥나열 명령 모두 v1) | 게임이 그대로 확정, MOTIONPAD.md 5.1·5.6(tw PR #3). 같은 이슈에 "실제 플레이어 준비됨(단계 A~G)" 알림도 남김 |
| 12-10 | tw #6 | 우리 → 게임 | 질문: ① 레이어 8장에 `ov_` 포함? ② `_l` 기준 | ①은 2.4로 해결(16장, 모두 합침), ②는 답 대기 |
| 12-10 | tw #7 | 우리 → 게임 | 제안: `mp:touch`에 선택 필드 `material`·`layer` | 받아들임, MOTIONPAD.md 5.4·5.6(tw PR #3, 커밋 653fdc4). 이슈 닫힘. 우리 코드는 이미 보냄(`sound-material.md`) |
| 12-14 | tw #14 (PR) | 게임 | 실제 MotionPad 연결, 시간 단위 초로 통일(MOTIONPAD.md 5.2) | 머지. 알림 mp #21 |
| 12-14 | tw #17 (PR) | 게임 | 교체 레이어(모자·속옷을 벗길 때 아래 `head`·`base_white_nocut`을 바로 켬, MOTIONPAD.md 2.4) | 머지. 알림 mp #22 |
| 12-14 | mp #23 | 게임 → 우리 | 요청: 레이어 한도 8 → 16장, 넘으면 `mp:error` | mp PR #24로 반영(`game-layer16.md`), 닫힘. 규격은 tw PR #18(MOTIONPAD.md 2.4)로 머지 |
| 12-14 | tw #19 (PR) | 게임 | 16장 플레이어로 교체, 1스테이지 `ov_flush` 되살리기 | 열림(위 '남은 것') |
| 12-15 | tw #20 (PR) · mp #26 | 게임 → 우리 | MOTIONPAD.md 2.4 변경: `ov_` 덧그림은 최대 1장(`ov_afterglow` 없앰, 홍조 `ov_flush`는 HARD 2막 도중 켜서 클리어까지 두고 표정만 `mp:face`로 바꿈, 땀·자국은 그림에 안 넣음). **2막 교체 레이어** 새 개념: 2막 시작 순간 `base_white_act2` 켜고 `base_white_nocut` 끔(둘 다 `transition:'none'`, 16ms 병합으로 한 번에) | tw #20 열림, mp #26 열림. MotionPad 코드 변경 없음 |
| 12-16 | tw #22 | 우리 → 게임 | 제안: 영역의 소속 레이어(`layer`). 게임이 켰고 소속 레이어가 보일 때만 반응, 덮인 자리는 아래 영역이 받음. 게임 코드 변경 없음 | 열림 (`zone-layer.md`) |

## MotionPad 쪽 관련 문서
- 구현 계획·기록: `docs/design/game-player-spec.md`(5장 단계), `game-A.md`~`game-EFG.md`, `game-layer16.md`, `sound-material.md`.
- 게임판 사용법: `game/README.md`. 시험 `node tools/game/bridge_check.js`·`perf_check.js`.
- 사용자용 그림 준비 안내: 공유 폴더 `motionpad/게임용-그림-체크리스트.md`(규격이 바뀌면 같이 고친다).
