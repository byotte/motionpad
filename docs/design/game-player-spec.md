# 게임용 플레이어(게임 연동) 스펙 — 구현 완료(기록)

> **2026-12-10 사용자 규칙: 연동 규격의 유일한 기준은 tw-game 저장소 `docs/MOTIONPAD.md`다.** 이 문서는 MotionPad 쪽 구현 계획(5장)과 기록으로만 쓴다. 다르면 MOTIONPAD.md를 따른다. tw-game은 읽기만 하고(커밋·브랜치·PR 금지), 요청·질문은 tw-game 이슈로. 전환(C)·주고받는 말(F) 단계 전에 MOTIONPAD.md와 tw-game 이슈를 다시 확인한다.
> - 12-10 비교: MOTIONPAD.md는 `mp:react` kind가 tap·flick만, `mp:prepare` 없음, symbol은 anger·heart·null, idleFace에 face 없음. 5.6 확정 대기 항목에 대한 답은 tw-game 이슈 #5(①부팅 직후 빈 ready ②병합돼도 명령별 seq ③duration fx는 일시 효과 ④쿼리 allowOrigin, null은 명시할 때만 ⑤pause 중 상태는 적용·전환은 resume 뒤 ⑥나열 명령 모두 v1).

- 작성 2026-12-10. **상태: 구현 완료(2026-12-10 단계 A~G, 12-14 레이어 16장).** 아래 0~4장은 계획 당시 기록이라 '8장' 등 옛 숫자가 남아 있다. 지금 규격은 MOTIONPAD.md, 게임 쪽과 주고받은 것·남은 것은 `docs/progress/TW-GAME.md`.
- 이전 검토 기록 `docs/progress/game-embed-review.md`는 보류 상태로 그대로 둔다(건드리지 말 것). 이 문서가 그 뒤의 확정본이다.
- 상대 게임: 사용자의 3매치 퍼즐 게임(별도 저장소·별도 프로젝트, 기획은 다른 LLM, 코딩은 클로드 코드 예정). 옷 타일을 일정 개수 이상 매치하면 그 옷이 사라지는 구조.
- 이 문서의 원문 출처: ① 우리가 기획 LLM에 준 요약(아래 1장), ② 게임 측 회신 "연동 주지사항 및 스펙 요청"(2장 요약), ③ 우리 쪽 회신(3장). 프로토콜 최종안은 4장.

---

## 0. 시작 전에 사용자에게 확인할 것 (구현 첫 단계 전에 묻는다)

1. **원칙 예외 승인**: 게임용 플레이어는 장면 JSON·효과음을 게임 서버에서 받아 오는 별도 빌드다. 편집기 본판(`motionpad.html`)의 '단일 HTML·서버 전송 금지'는 그대로 지키고, 게임 판만 예외로 둔다. → 승인 여부.
2. **게임 저장소**: 이름·주소. 게임용 플레이어 결과물을 그 저장소에 넣는 방식(파일 복사 / 릴리스 파일 / 빌드 스크립트) 결정. 이 세션에서는 저장소를 만들 수 없다(사용자가 GitHub에서 만들고 `add_repo`로 붙인다).
3. **레이어 상한·원화 크기**: 캐릭터당 레이어 8장, 원화 긴 변 2048px로 확정할지.
4. **전환 연출**: fade·sparkle 두 가지로 시작할지, 기본 duration(0.6초).
5. 프로토콜 세부(4장)를 게임 측과 최종 합의했는지. 바뀐 점이 있으면 이 문서부터 고친다.

---

## 1. 우리가 게임 측에 약속한 것 (넘지 말 것 = 이 범위만 "된다"고 했다)

- 단일 일러스트 + 2D 변형(셰이더 변위 + 스프링 물리). 리깅·프레임 애니메이션 없음.
- 상시: 호흡·미세 흔들림, 눈 깜빡임, 영역별 연속 움직임, 평소 표정·가끔 짓는 표정.
- 터치(영역 최대 12): tap / hold / drag / flick / stroke(쓰다듬기) / combo(3초 안 5번 초과). 영역별 물리·축·가이드 선, 빈자리 채우기(최대 4), 터치 표정, 맞은 자리(red·crack), 효과음, 진동(Android).
- 표정(얼굴 최대 3): smile, shy, cry, angry, surprise + 세기. 부가 효과: 홍조(귀 포함 옵션), 땀(0~3), 눈물, 기호(anger·heart, 코드에는 sparkle도 있음).
- 착장 레이어: 베이스(옷 아래까지 그린 원화) + 같은 캔버스·같은 위치의 투명 PNG 레이어. 레이어는 캐릭터 움직임을 그대로 따른다. 제거·등장 때 인물은 그대로, 레이어만 즉시/서서히 사라지거나 나타난다. 사라진 자리는 실제 그림이 있는 곳만 터치 반응(허공 무시).
- 역할: 게임은 로직·신호·대사, MotionPad는 모션·표정·효과·레이어 전환·소리.

## 2. 게임 측 요청 요약 (회신 원문 항목 번호 유지)

1. **임베드·비율**: UI 장식 제거, WebGL 투명(alpha:true) 출력(게임의 시간대별 배경 위에 캐릭터만). 부모 iframe 크기 변화에 실시간 맞춤(ResizeObserver), 3:4 세로·가로 분할·폴더블 접힘/펼침에서 비율 유지(contain/cover). iframe 1개 유지 + 외부 장면 JSON 로드.
2. **모드별 터치 제어**: 로비 = 터치 ON(이벤트를 게임으로), 인게임 = 터치 OFF(명령으로만 재생), 클리어 후 감상 = 최종 레이어·FX 유지한 채 터치 ON. 전체 일괄 `mp:input` 필요.
3. **레이어 양방향**: 8장 중 앞 4~5장 = 의상(처음 ON → 매치로 OFF), 나머지 3~4장 = 하드 모드/클리어 보상 오버레이(땀 광택·자국 등, 처음 OFF → 진행·클리어 때 ON). `visible:true` 나타나기도 fade 등 + `layerDone`. `mp:layers` 일괄 지정 필수(시작·이어하기·하드 모드 전환·감상 복원). 허공 터치 무시 유지.
4. **연출 외부 제어**: 시간대·난이도에 따라 `mp:idleFace`, `mp:ambient`(호흡 속도·진폭), `mp:fx` 동적 조절. blush(귀 포함)·sweat(0~3)·tears 각각 독립(하드 모드: blush 3 + sweat 3 + tears 동시 유지). 맞은 자리(red)를 명령으로 특정 zone에 누적/초기화. 같은 틱의 layer+face+fx+react를 하나의 연출로 합성.
5. **수명주기·성능**: 가려지는 화면에서 `mp:pause`/`mp:resume`(렌더 루프 정지). iframe 유지한 채 `mp:loadScene` → `mp:ready`. `mp:audio`로 효과음·진동을 게임 설정과 동기화.
6. **프로토콜 보강분**: loadScene(url|data), input, layer(양방향), layers, mark(신규), audio(sfx, haptics), pause/resume / ready(sceneId, zones, faces, layers), layerDone(id, visible), touch, combo.
7. **ID 계약**: zone = head, ear, cheek_l, cheek_r, chest_l, chest_r, body, pelvis, tail 등. layer = 의상은 타일 ID 1:1(hoodie, shirt, pants, underwear 등), 오버레이는 `ov_` 접두(ov_sweat, ov_mark 등).

## 3. 우리 쪽 회신(게임 측에 보낸 보정 내용)

- 수용: 2장 1~5 전부.
- 보정:
  1. **레이어 전환 규칙**: 같은 틱(16ms 안)에 온 레이어 변경은 한 번의 전환으로 묶는다. 전환 중에 온 변경은 줄 세워 차례로(바로 필요하면 transition:'none'). layerDone은 레이어마다 따로.
  2. **메모리 예산**: 게임용 원화 긴 변 ≤ 2048px. 레이어는 그릴 때 같은 캔버스로, 내보낼 때 우리가 실제 그림 부분만 잘라(바운딩 박스 + 오프셋) 담는다. 캐릭터당 최대 16장(2026-12-14 8→16, tw-game MOTIONPAD.md 2.4·motionpad 이슈 #23).
  3. **mp:fx = 외부 FX 채널**: 표정 프리셋 FX와 별개, 둘 중 큰 값(max)으로 합성. 지정한 키만 갱신, 생략 키 유지. 얼굴(눈·입·눈썹)이 정의된 캐릭터에만.
  4. **mp:ambient**에 speed 추가.
  5. **mp:mark**에 위치(x,y, 생략 시 zone 중심), level:0 = 해제.
  6. 게임용 빌드는 효과음을 외부 URL로(플레이어 경량화), 장면 JSON에 sfx 베이스 경로.
- 공통 추가: 메시지에 `v:1`, 명령에 선택적 `seq` → 응답 이벤트에 같은 seq. `mp:error`. origin 화이트리스트(`allowOrigin`). ready 이전 명령은 버림 → 게임은 ready 뒤 `mp:layers`로 복원. 터치 OFF 때 게임이 클릭을 받아야 하면 iframe에 pointer-events:none 병행.
- ID 보정: 좌우 부위는 `_l/_r`(ear_l, ear_r). 겹친 영역의 터치 우선순위 = MotionPad 영역 순서(뒤가 위). `mp:ready.layers`는 `[{id, initial}]`. 표정 ID: smile, shy, cry, angry, surprise, none.

## 4. 프로토콜 최종안 (v1)

공통: 모든 메시지 `{v:1, type:'mp:…', seq?:int, …}`. 플레이어는 `allowOrigin` 밖의 메시지를 무시하고, 보낼 때도 그 origin을 targetOrigin으로 쓴다.

**Game → MotionPad**

| type | 필드 | 동작 |
|---|---|---|
| `mp:loadScene` | `url` 또는 `data`, `sceneId?` | 장면 교체(이전 텍스처·버퍼 해제) → `mp:ready` |
| `mp:input` | `enabled` | 전체 터치 on/off(off면 포인터 이벤트 무시, 렌더는 계속) |
| `mp:zone` | `zone`, `enabled` | 영역 하나 반응 on/off |
| `mp:layer` | `id`, `visible`, `transition:'fade'\|'sparkle'\|'none'`, `duration?` | 레이어 하나 전환 → `mp:layerDone` |
| `mp:layers` | `visible:[id…]` | 표시 상태 일괄(전환 없이 즉시) |
| `mp:prepare` | `id` | 선택: 곧 바뀔 레이어 미리 합성(전환 순간 지연 줄이기) |
| `mp:face` | `face?`, `expr`, `amount`, `hold?` | 일시 표정, hold초 뒤 복귀 |
| `mp:idleFace` | `face?`, `expr`, `amount` | 평소 표정 |
| `mp:fx` | `face?`, `blush?:0~3`, `blushEar?`, `sweat?:0~3`, `tears?`, `symbol?:'anger'\|'heart'\|'sparkle'\|null`, `duration?` | 외부 FX 채널(지정 키만 갱신, duration 없으면 유지) |
| `mp:react` | `zone`, `kind:'tap'\|'flick'\|'hold'`, `power` | 터치 없이 반응 1회 |
| `mp:mark` | `zone`, `kind:'red'\|'crack'`, `level:0~1`, `x?`, `y?` | 자국 누적·해제 |
| `mp:ambient` | `breath?`, `sway?`, `speed?:0.5~2`, `enabled?` | 상시 움직임 |
| `mp:audio` | `sfx`, `haptics?` | 효과음·진동 |
| `mp:pause` / `mp:resume` | — | 렌더 루프 정지·재개(물리 시간도 멈춤) |

**MotionPad → Game**

| type | 필드 |
|---|---|
| `mp:ready` | `sceneId?`, `zones:[id…]`, `faces:n`, `layers:[{id, initial}]` |
| `mp:layerDone` | `id`, `visible`, `seq?` |
| `mp:touch` | `zone`, `kind:'tap'\|'hold'\|'drag'\|'flick'\|'stroke'`, `power:0~1`, `duration`, `count` |
| `mp:combo` | `zone`, `count` |
| `mp:error` | `code:'load'\|'scene'\|'webgl'`, `message`, `seq?` |

## 5. 구현 계획 (순서대로, 단계마다 커밋·`backups/README.md` 한 줄·시험)

### 단계 A — 편집기: 착장 레이어 (본판에 들어가는 기능)
- 데이터: 프로젝트에 `layers:[{id, name, blob, x, y, w, h, initial}]`(바운딩 박스 오프셋). 저장 형식 판 올림 + 옛 파일 읽기 그대로. 프로젝트 파일 저장·열기(`project-file.js`, `storage.js`), 자동 저장 크기 주의.
- 화면: 층 목록(불러오기 = 같은 캔버스 투명 PNG → 자동 트리밍, 보이기 토글, 순서, 이름 = ID, 처음 표시 여부). 위치는 파일 메뉴 또는 '1. 영역' 위 새 칸 — 사용자 확인.
- 합성: 보이는 층을 베이스 위에 그려 `bitmap`(편집용, 긴 변 1900)과 텍스처를 만든다. `useBlob`·`uploadImage`(image-viewer.js) 흐름, 빈자리 채우기 배경판(`masks.js` buildBackgroundPlate) 갱신, 눈 깜빡임 원본(`blinkOriginal`) 갱신.
- 되돌리기: 층 표시 상태를 `stateSnapshot`(zones.js)에 넣는다. 그림 판(`imageVersions`, core.js)과는 별개.
- 영상·움짤·원본 해상도 내보내기·터치 파일이 합성 결과를 쓰는지 확인(`video.js`, `export-hires.js`, `touch-export.js`).
- 상한 16장(처음 8장, 2026-12-14 늘림), 메모리 확인(`node tools/motion/face_perf.js` 비슷한 계측).

### 단계 B — 허공 터치 무시
- `hit()`(pointer.js 1행)에 합성 알파 확인: 투명 배경 모드에서 그 자리 알파 < 임계값이면 무시. 가장자리 몇 px 팽창 여유(알파 마스크를 384 격자로 만들어 팽창해 두기).

### 단계 C — 부드러운 전환(fade·sparkle)
- 셰이더 텍스처 칸 8개가 모두 사용 중(u_tex, u_mask, u_baseMask, u_background, u_tailOriginal, u_tailMask, u_dist, u_face). **한 칸을 비운다**: CLAUDE.md 메모대로 얼굴 지도와 다른 지도를 한 장에 나눠 담는 등. 비운 칸에 '전환 전 합성'을 올리고 `mix(이전, 다음, t)`. 같은 변위 uv로 둘 다 읽으므로 인물은 1픽셀도 안 어긋난다.
- 빈자리 채우기 떼어 낸 층(`u_tailOriginal`)도 같은 섞기 필요.
- 셰이더 판 셋(기본·FACE·FACE_TAIL) 모두. 전환 규칙(묶기·줄 세우기)은 3장 보정 1.
- sparkle = fade + 사라지는 레이어 알파 가장자리에 반짝임 파티클(touchfx.js 재사용).

### 단계 D — 투명 배경 출력
- `getContext('webgl',{alpha:false…})`(render.js 33행) → 게임 판에서 alpha:true, 프리멀티플라이 처리, 배경판·빈자리 채우기가 투명 배경에서 이상 없는지(빈자리를 '배경'으로 채우는 부분은 투명으로).
- 편집기에서도 투명 PNG를 열면 체크무늬 등으로 투명을 보이게 할지 — 사용자 확인.

### 단계 E — 게임용 플레이어 빌드
- `tools/build.js`에 게임 판 출력 추가(터치 파일 사본 만드는 방식 참고: `@@touchshell`). UI 장식 제거, 장면 JSON 외부 로드, 효과음 외부 URL, ResizeObserver + fit contain/cover.
- 장면 JSON = 프로젝트 파일(그림·층은 URL 또는 base64 둘 다 허용).

### 단계 F — postMessage 브리지 (4장 프로토콜)
- 명령 받기: face(`faceLive`, face-engine.js 220행 길), idleFace(`ambient.face`), fx(새 외부 FX 채널을 `faceFxPlan`(face-fx.js)에서 max 합성), react(`impact`, physics.js 108행), mark(`markHit`/`makeCrack`, face-fx.js), zone(`hidden`과 비슷한 실행 중 값, 저장 안 함), input, ambient(+speed: 셰이더 u_time 배율), audio, pause/resume(`tick`, controls.js 230행), layer/layers/prepare(단계 A·C).
- 알림 보내기: touch(`finishPointer` pointer.js 217행에서 종류·세기·시간), stroke(`strokeCheck` 325행), combo(연타 판정 자리), ready, layerDone, error.
- seq 짝 맞추기, ready 전 명령 버림, allowOrigin.

### 단계 G — 시험
- `tools/baseline/fix_check.js`에 항목 추가: 레이어 합성·저장 왕복·되돌리기, 허공 터치, 전환 중 인물 픽셀 불변(인물 영역 색 비교), 브리지 왕복(부모 페이지 시험용 html을 만들어 iframe에 띄우고 명령→이벤트 확인), 투명 출력 알파.
- 폰 성능: 레이어 16장·2048px에서 메모리·FPS.

## 6. 남은 열린 문제
- 의상 고유 물리(치맛자락만 따로 펄럭임): 영역의 레이어 귀속(`zone.layer`) — 2단계 옵션, 게임 측에는 약속하지 않았다.
- 오버레이 레이어(ov_sweat 등)와 기존 얼굴 FX(땀)의 역할 겹침 — 게임 측 그림 계획을 보고 정리.
- 투명 배경에서 '빈자리 채우기'의 의미(배경이 없으므로 투명으로 남김이 맞는지) — 단계 D에서 확인.
