# MotionPad 게임판 (game/)

`node tools/build.js`가 만드는 결과물이다. 직접 고치지 말 것(소스는 `src/`, 게임판 코드는 `src/js/game-player.js`).
연동 규격의 기준은 tw-game 저장소 `docs/MOTIONPAD.md` 5장(v1).

## 파일
- `motionpad-player.html` — 플레이어 하나(약 0.6MB). 편집 화면·장식 없음, 배경 투명.
- `sfx/*.wav` — 내장 효과음 17개. 플레이어와 같은 폴더의 `sfx/`에서 장면이 쓰는 것만 받아 온다(장면 JSON의 `sfxBase`로 바꿀 수 있음).
- 장면 파일(`*.scene.json`)은 MotionPad 편집기 **파일 → 게임 장면으로 내보내기**로 만든다. 프로젝트 파일 형식 그대로, 그림은 긴 변 2048px까지, 레이어 포함, 음악 없음. 내 소리(소리 상자)는 `extra.sounds`, 재질 칠은 `extra.materials`, 레이어 재질은 레이어의 `material`로 함께 담긴다(옛 `sfx` 한 칸도 받는다).
  - 그림·레이어·효과음 파일은 data URL 그대로 두거나, 파일로 빼고 장면 파일 기준 상대 주소로 적어도 된다.
  - 영역 이름 = zone ID, 착장 레이어 ID = layer ID.

## 띄우기
```html
<iframe src="motionpad-player.html?allowOrigin=https://게임주소&fit=contain" style="border:0;background:transparent"></iframe>
```
- `allowOrigin`: 명령을 받을 게임 origin(쉼표로 여러 개). 안 주면 같은 origin만. 샌드박스 iframe은 `null`을 적었을 때만.
- `fit`: `contain`(기본, 칸 안에 다 보이게) | `cover`(칸을 꽉 채우고 넘치는 쪽은 잘림).
- 게임 페이지가 어두운 `color-scheme`을 쓰면 iframe에도 같은 color-scheme을 줘야 뒤가 투명하게 보인다(브라우저 규칙).
- 준비 순서: 부팅하면 장면 없는 `mp:ready` 한 번 → 게임이 `mp:loadScene` → 장면 `mp:ready`. 그 전에 온 다른 명령은 버린다.
- 부모 창(iframe을 띄운 게임)이 보낸 메시지만 받는다.

## 시험
- `node tools/game/bridge_check.js` — 시험용 부모 페이지로 명령·알림 왕복(부팅·장면·투명·레이어 병합·none·pause·터치·연타·입력/영역 끄기·연출 명령·오류·출처·효과음 파일·터치 재질).
- `node tools/game/perf_check.js [장수]` — 2048 그림 + 레이어 16장(기본, 한도) 불러오기·전환 무게(헤드리스라 상대 비교용).
- `node tools/game/fx_follow_check.js [비교할 게임판 html]` — 얼굴 이펙트(눈물)가 그림 전체 숨쉬기·흔들림(`mp:ambient`)을 따라가는지. 눈 자리 점과 눈물이 함께 움직인 양을 비교(mp #34).

## 터치 알림의 재질·레이어(tw-game 이슈 #7 제안)
`mp:touch`에 선택 필드 `material`(손가락 아래 재질 ID)·`layer`(손가락 아래 맨 위에 보이는 레이어 ID)가 붙는다. 없으면 생략. 규격 반영 전까지 게임은 무시해도 된다.
