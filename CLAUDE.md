# MotionPad 작업 규칙 (세션 시작 시 이 파일과 docs/BLUEPRINT.md만 먼저 읽는다)
- **현재 위치: 새 세션은 docs/progress/HANDOFF.md(이어받기 문서)부터 읽는다. 작업지시서 A·B·C·D·F·G-1·H와 터치 재작업까지 완료, 초심자 레이아웃(간단 카드·세 걸음 띠·감추기)은 백지화해 원래 1·2·3·4 패널로 되돌림(지향점: 써 보면 익히는 포토샵형 프로그램), 겹치는 기능 정리·몸체/연속 움직임 합병은 사용자 검토 중(실행 금지). 2026-12-10 게임용 플레이어 단계 A~G 완료, 소리 상자·재질 지도 완료(docs/progress/sound-material.md)(game/ = 빌드 결과, 코드 src/js/game-player.js·layers.js, 기록 docs/progress/game-*.md). 단계별 되돌리기 표 backups/README.md.** 디자인 값은 src/css/tokens.css 이름표만 쓴다(docs/DESIGN-RULES.md, 검사 `node tools/design/token_check.js`). 진행 표·개발 방법은 docs/progress/README.md. 재현·기능 시험 `node tools/baseline/fix_check.js [항목]`.
- **외부 프로젝트 협업 규칙 (tw-game)**: tw-game 저장소는 읽기만 한다. 커밋·브랜치·PR은 만들지 않고, 요청과 질문은 tw-game 이슈로 남긴다. 연동 규격의 유일한 기준은 tw-game의 docs/MOTIONPAD.md이며, 규격을 바꾸고 싶으면 tw-game 이슈로 제안한다.
- 최우선 기준: docs/BLUEPRINT.md. 우선순위 = 조작 난이도 > 결과물 완성도 > 경량화.
- 검토 근거·개발안 상세: docs/REVIEW.md (필요할 때만 읽는다).
- 배포본은 단일 HTML. 서버 전송 금지. 무거운 AI 모델 금지(별도 허락 시 실험만).
- 소스는 src/(0-5부터, 구성은 src/README.md). motionpad.html은 `node tools/build.js`로 만드는 결과물 — 직접 고치지 말 것. 단계별 결과는 docs/progress/, 측정은 tools/baseline (docs/baseline/README.md).
- legacy-0.5rc23.html은 이전 개발자 원본. 통째로 읽지 말 것(효과음 base64 한 줄 ~217KB). grep/sed로 필요한 부분만.
- 한 번에 한 단계, 변경마다 기준선(스크린샷·저장 왕복·성능 계측)과 비교. 정리 단계에 기능 추가 금지.
- 사용자 응답 문체: 평서문, 간결, 다정, 비전문가 눈높이.
- 작업이 날아갈 수 있는 버튼은 모두 앱 확인창(askConfirm), 문구는 상황별로.
- 조작 원칙(3-M): 고르면 바로 반영('적용' 버튼 없음), 되돌리기는 늘 마지막에 한 일, 지정이 끝나면 하던 도구로 돌아간다.

# 확정 개발 순서
0-1 기준선 확보(코드 수정 없음) → 0-2 확정 결함 수정 → 0-3 영역 속성 단일 스키마(저장 형식 불변)
→ 0-4 CSS 재작성·죽은 UI 제거 → 0-5 개발용 파일 분리 + 단일 HTML 합치기 스크립트
→ 1 선택 엔진(1-A 알고리즘 먼저, 1-B 고해상 마스크는 가설) → 2 움직임 → 3 완성도.

# 소스에서 확인된 결함 (원본 기준, [해결]은 작업본에서 고친 것)
- [해결 0-2] feather/spread 드래그 중 매 프레임 updateMasks→updateTailCutout→buildBackgroundPlate 재실행. 결과에 영향 없는 낭비. 마스크 갱신도 전체 영역 일괄.
- [해결 0-2] previewMotion()이 setMode('play') 호출 → 마술봉/윤곽 미리보기와 editCheckpoint 소실. 해법: 모드 전환 대신 '터치 미리보기' 플래그.
- outlineCosts: minimax 비용이라 선화 뒤 픽셀이 fg=bg≈255 동점 → threshold 1 미달로 탈락. 해법: 미결정 분류, 구멍 메우기, 선 두께 기반 장벽 감쇠, 외곽 배경색 모델.
- 선택 결과 768px 계산 후 384 TILE로 다운샘플 저장. RLE runs가 TILE*TILE 전제(포맷 v2). 해상도 변경 시 v3 + 구버전 변환 필요. [측정 1-B] 손실 작음, 저장·undo 크기는 문제 아님, 비용은 마스크 생성 시간·메모리.
- [해결 0-2] showZoneMenu가 prompt() 사용. 몸체 지정 시 feather/spread 강제 덮어쓰기.
- [해결 0-3] 영역 속성 ~45개가 clean/sanitize/updateUI/updateValues/바인딩 목록/snap 6곳에 수동 나열.
- [해결 0-4] CSS 7겹 지층, 브레이크포인트 10종+, 죽은 UI(#motionDialog 진입점 없음, allTestBtn 숨김, teal 테마 잔재), JS가 런타임에 DOM 재조립.

# 기술 제약 메모
- 셰이더는 기본판·얼굴판(#define FACE) 두 벌, 얼굴 표정·홍조·빨개짐이 보일 때만 얼굴판(꺼져 있어도 있으면 느려짐). 셰이더 텍스처 슬롯 8개 모두 사용(WebGL1 최소 보장 8, 2-M 거리 지도, 얼굴 지도 u_face). 영역별 개별 텍스처 불가. 더 필요하면 얼굴 지도와 한 장에 나눠 담는다.
- 영역당 uniform vec4 13개 ×12영역=156(2-B u_pull 추가). 영역 확장 시 데이터 텍스처 필요. 12개 초과 필요성부터 확인.
- 분리 레이어(tailCutout)는 '튀어나가는 부위'만, 최대 4개(모양은 RGBA 채널 1장, 배경판 1장). 볼·몸통은 연속 변형 유지(찢어짐 방지). 얹는 그림은 선택보다 3칸, 빈자리는 2칸 넓다(2-M).
- 빈자리 메우기(src/js/fill.js)는 측정 도구 tools/motion/fill 이 그대로 불러 쓴다. 고치면 `node tools/motion/fill/run.js app`으로 수치 확인.
- ES 모듈은 file://에서 막힘 → 배포본은 반드시 합친 단일 파일.

# 청사진과 현재 코드의 차이 (작업 중 확인할 것)
- [해결 1-A] 선택 도구 새로·더하기·빼기, 마술봉 더할/뺄 곳 지정.
- [해결 1-A] '이동' 도구는 위치만 이동, 도형 도구에 사각형·손잡이·두 손가락 비율 조절.
- [해결 3-D] 영상 내보내기: 해상도·비율·화질(0~100)·예상 용량. [해결 3-E] GIF. [해결 3-F] 터치 이펙트(반짝임)·플레이 화면 녹화·이펙트 포함 여부.
- [확인 점검표 B7] 배경음악 기본 off, 효과음 기본 on. [해결 2-A] 깜빡임 빈도(간격) 옵션.
- [해결 3-J] 저장 위치 고르기, 큰 그림 원본 저장, 영상 크기 직접 입력·화질 이름표, 눈 6개까지, 플레이 화면 아이콘 색 자동 맞춤. 남은 것: 영상에 배경음악(디자인·실기기 뒤 별도 단계).
- [해결 2-F] 청사진 '선택영역 목록'의 경계 흐림 = 영역별 '경계 부드러움'(1. 영역 ▸경계). 몸체 경계 흐림(전체 1개)과는 별개라 둘 다 둔다.
