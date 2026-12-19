# 백업 (작업지시서 2026-11-17 작업 전후)

## 1. 바뀌기 전 그대로의 프로그램
- `motionpad-2026-11-17-before-work-order.html` = 작업지시서 작업을 시작하기 전 main(커밋 `9a2e94b`, 얼굴 6차 피드백까지)의 배포본 그대로.
- 웹에서 바로 열기: https://byotte.github.io/motionpad/backups/motionpad-2026-11-17-before-work-order.html (지금 판과 나란히 비교할 수 있다)
- 프로젝트 파일은 앞뒤 판 모두 같은 형식(version 2)이라 서로 열린다. 새 판에서 저장한 파일에는 `autoStrength`(4-1 세기)가 더 들어 있지만 옛 판은 이 값을 무시한다.

## 2. 단계별 되돌리기 (커밋 번호)
단계마다 따로 커밋했다. 마음에 안 드는 단계만 `git revert <커밋>`으로 되돌릴 수 있다(나중 단계와 같은 줄을 고친 곳이 있으면 그 부분만 손으로 맞춘다).

| 단계 | 커밋 | 내용 | 기록 |
|---|---|---|---|
| (시작 전) | `9a2e94b` | 작업지시서 전 main | — |
| 작업지시서·검수 보고서 | `70576ea` | 문서만 | `docs/review/` |
| 오류 묶음 1 | `9f878d3` | 원본 크기 녹화 중 깜빡임(E1), 없는 파일(E13), inventory 도구(E14) | `docs/progress/fix-bundles.md` |
| 오류 묶음 2 | `6ed8511` | 되돌리기 오류(E3·E4·E5), 새 그림 열 때 설정 초기화(E6·E7) | 〃 |
| 오류 묶음 3 | `05ea01a` | 빈자리 채우기 영역의 표정(E2) | 〃 |
| 오류 묶음 4 | `bf3bcd9` | 내보내기 버튼·옵션 줄 높이·폰 화면 높이·폰 버튼(L7·L8·L10·L11) | 〃 |
| A-1·A-2 | `45bc0b1` | 묶음 상자 바탕 차이, 그림 둘레 단색 | `docs/progress/A.md` |
| A-3 | `5c3b767` | 영역 이름표는 고른 영역에만, 캔버스 색 이름표 | 〃 |
| A-4~A-6 | `e12d0dd` | 도구 순서·새 영역 올가미, 화면 이동 자리, 편집/만져 보기 스위치 | 〃 |
| A-7·A-8·결정 5 | `3e737c4` | 영역 없을 때 감추기, 제목줄 켜기 스위치, 손댄 값만 보라색 | 〃 |
| B | `1dec342` | 도움말 동그라미 → 안내줄 | `docs/progress/B.md` |
| 결정 2 | `fb139c0` | 4-1 세기 / 4-2 반응 세기 나누기 | `docs/progress/D2-strength.md` |
| C | `2cfa9e2` | 간단 카드·부위 칩·크기·저절로, level 속성, 귀 프리셋 | `docs/progress/C.md` |
| D | `7f906b2` | 세 걸음 띠 | `docs/progress/D.md` |
| F | `d4b36e7` | 영역마다 효과음·폰 진동·가끔 짓는 표정 | `docs/progress/F.md` |
| G | `6780af1` | 쓰다듬기, 반복 영상 이음매 샘플 | `docs/progress/G.md` |
| H-1~H-3 | `664f1d2` | 움직임 복사·숫자 직접 입력·숨기기·순서 | `docs/progress/H.md` |
| H-4 | `4689892` | 그림 자르기 | `docs/progress/H.md` |
| I(시험판) | 가지 `face-draft` `a0ef914` | 얼굴 자동 초안. 본판에는 없음, main에는 `motionpad-face-draft.html`만 | `docs/progress/I.md` |
| 터치 재작업 | `a1db6bf` | 터치 방향 없앰·눌림/뾰잉, 갸웃·계속 돌기, 편집 중 멈춤, 빈자리 채우기 기본 켬 (직전 = `897ae83`) | `docs/progress/touch-rework.md` |
| 초심자 레이아웃 백지화 | `524b0f1` | 간단 카드·세 걸음 띠·감추기·교체 알림 제거, 프리셋 예전 이름 (직전 = `d825db6`, 되돌리면 카드가 돌아온다) | `docs/progress/layout-rollback.md` |
| 자체 점검 손질 | `53100ae` · `607af84` · `e5ffe60` · `232e1a4`(빈 띠 접기 되돌림) | 빈자리 층이 아래 영역을 따라감, 새 영역 정리·축 자리, 겉 손질 (직전 = `7e7ef09`) | `docs/progress/self-review.md` |
| 그림 크기·자르기 | `db9419f` | 크기 바꾸기 \| 잘라내기 창, 그림까지 되돌리기, 캔버스 위 자르기 틀 제거 (직전 = `acbc64a`) | `docs/progress/image-size.md` |
| 게임판 A 착장 레이어 | `517745e` | 파일 메뉴 '착장 레이어…', 그림에 합성, 저장 판 3 (직전 = `68e40f2`) | `docs/progress/game-A.md` |
| 게임판 B 허공 터치 | `dd6fbdb` | 투명한 자리 터치 무시 (직전 = `58b4edd`) | `docs/progress/game-B.md` |
| 게임판 C 전환 | `f8357da` | none·fade·sparkle, 빠른 다시 합치기 (직전 = `bfae19c`) | `docs/progress/game-C.md` |
| 게임판 D 투명 배경 | `25baac7` | 투명 출력, 미리 곱한 알파 (직전 = `0939a2e`) | `docs/progress/game-D.md` |
| 게임판 E·F·G | `56e0eda` | 플레이어 빌드·장면 내보내기·브리지·시험 (직전 = `b7e0b07`) | `docs/progress/game-EFG.md` |
| 게임 장면 효과음 파일 | `7d842a4` | 불러온 효과음 파일을 장면에 담고 게임판이 받아 씀 (직전 = `927c46f`) | `docs/progress/game-EFG.md` |
| 소리 상자·재질 지도 | `763cc84` | 내 소리 여러 개·재질 칠·레이어 재질·터치 알림 material·layer (직전 = `b8a54e7`) | `docs/progress/sound-material.md` |
| 새 영역이 몸체로 바뀌던 버그 (PR #18) | `5c42828` | 범위 막대를 움직이면 몸체 모양이 바뀌던 문제 (직전 = `92a51e2`) | `docs/progress/outfit-panel.md` |
| 착장 레이어 5번 칸 (PR #18) | `edc5c40` | 팝업 → 오른쪽 '5. 착장 레이어' 칸 (직전 = `5c42828`) | `docs/progress/outfit-panel.md` |
| 옷 위 빨개짐·갈라짐 빼기 (PR #19) | `850ea32` | 옷 레이어가 덮은 곳엔 맞은 자리 표시 없음 (직전 = `a044b8d`) | `docs/progress/sound-material.md` |
| 안경 깜빡임 (PR #20) | `cf2ad28` | 눈 조각을 맨몸 그림으로 만들고 레이어를 얹음 (직전 = `5240eaf`) | `docs/progress/sound-material.md` |
| 레이어 한도 16장 | `229e814` | LAYER_MAX 8→16, 넘는 장면 mp:error (직전 = `9782696`) | `docs/progress/game-layer16.md` |
| (AI 명령 창구 시작 전) | `04843af` | 1스테이지 내보내기 목록까지의 main. 배포본 사본 `motionpad-2026-12-16-before-ai-control.html` | `docs/progress/ai-control.md` |
| AI 명령 창구 1판 | (이 PR) | 저장 내용 함수 분리 + ai-api.js + tools/ai | `docs/progress/ai-control.md` |
| skin 레이어 붉어짐 | `d633737` | skin 재질 레이어는 빨개짐을 막지 않음 (직전 = `7acca5a`) | `docs/progress/sound-material.md` |
| 영역의 소속 레이어 | `7610c95` | 영역이 소속 레이어가 보일 때만 움직이고 터치 (직전 = `fea7714`) | `docs/progress/zone-layer.md` |
| 눈물이 숨쉬기 따라가기 | `ebe3d4e` | 얼굴 이펙트(눈물 등)가 그림 전체 숨쉬기·흔들림을 따라감, mp #34 (직전 = `00779d7`) | `docs/progress/TW-GAME.md` |
| 가지 선 제거 | `2ef9516` | 숨겨져 쓸 수 없던 가지 선을 셰이더·물리·화면에서 뺌, 영역당 uniform 13→11 (직전 = `de1e7a5`) | `docs/progress/menu-3.md` |
| 메뉴 개편 ① 전체 움직임 | `31db190` | '3. 몸체 움직이기' → '1. 영역' 맨 위 '전체 움직임' 칸, 번호 4→3·5→4 (직전 = `a78635b`, PR #36 머지) | `docs/progress/menu-3.md` |
| 메뉴 개편 ② 표정 | `181a18b`·`7491c0a` | 평소·가끔 표정 → '2. 얼굴', 움직임 켜기와 떼기, 게임 mp:idleFace가 가끔 표정도 맡음 (직전 = `31db190`) | `docs/progress/menu-3.md` |
| 메뉴 개편 ③ 재질 | `170357d` | 재질 · 터치 소리 → '4. 레이어 · 재질' 안, 소리 상자 바로가기 (직전 = `7491c0a`) | `docs/progress/menu-3.md` |

통째로 작업 전으로 돌리려면(배포본만): 위 백업 html을 `motionpad.html`로 복사해 올리면 된다. 소스까지 돌리려면 `git revert`를 위 표 아래에서 위 순서로.

새 단계(C 이후)가 끝날 때마다 이 표에 한 줄씩 더한다.

AI 명령 창구(2026-12-16~)를 통째로 버리려면: 배포본은 `backups/motionpad-2026-12-16-before-ai-control.html`을 `motionpad.html`로 복사, 소스는 `git revert`로 위 표의 AI 단계 커밋을 아래에서 위 순서로(또는 PR을 합치지 않으면 흔적이 없다). 앱 쪽 손대는 곳은 새 파일 `src/js/ai-api.js`와 `project-file.js`의 저장 내용 함수 분리 하나뿐이다.

시험판을 채택하지 않으면: main에서 `motionpad-face-draft.html`을 지우고 가지 `face-draft`를 지우면 흔적이 없다.
