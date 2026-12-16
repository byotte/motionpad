# AI로 모션패드 다루기 (MCP)

Claude 데스크톱 앱이나 Claude Code에 모션패드를 도구로 꽂으면, 대화로 "이 그림에 꼬리 흔들림 넣어 줘" 하고 시킬 수 있다.
모든 계산은 내 컴퓨터 안에서만 돈다(그림이 어디로도 나가지 않는다).

## 처음 한 번 준비
1. **Node.js** 설치(nodejs.org, LTS 판).
2. 이 저장소를 내려받는다(GitHub의 Code → Download ZIP 후 압축 풀기, 또는 `git clone`).
3. 터미널(명령 프롬프트)에서 저장소의 `tools/ai` 폴더로 가서:
   ```
   npm install
   npx playwright install chromium
   ```
   (모션패드를 띄울 브라우저를 받는다. 몇 분 걸린다.)

## Claude 데스크톱에 등록
설정 → 개발자 → 설정 편집으로 `claude_desktop_config.json`을 열고 아래를 넣는다. 경로는 내려받은 곳으로 바꾼다(윈도우는 `C:/Users/이름/motionpad/tools/ai/mcp.js`처럼 `/`로).
```json
{
  "mcpServers": {
    "motionpad": {
      "command": "node",
      "args": ["/내려받은/곳/motionpad/tools/ai/mcp.js"],
      "env": { "MP_SHOW": "1" }
    }
  }
}
```
- `MP_SHOW: "1"` = AI가 일하는 브라우저 창이 보인다(구경용). 빼면 창 없이 돈다.
- 앱을 다시 켜면 도구 목록에 motionpad가 보인다.

Claude Code라면: `claude mcp add motionpad -- node /내려받은/곳/motionpad/tools/ai/mcp.js`

## 쓰는 법
- 그림은 **파일 경로**로 알려 준다. 예: "`C:/그림/고양이.png`를 열어서 볼·귀 터치 반응, 꼬리 계속 흔들림, 아주 약한 숨, 눈 깜빡임 넣고 `C:/그림/리본.png`를 목에 얹어 줘. 다 되면 `C:/그림/고양이.motionpad.json`으로 저장해."
- 저장된 프로젝트 파일을 모션패드(https://byotte.github.io/motionpad/motionpad.html)에서 열어 다듬거나 영상으로 내보낸다.
- 도구는 셋: `motionpad_open`(열기), `motionpad_run`(명령들, 사진이 함께 온다), `motionpad_save`(저장). 명령 목록은 `docs/progress/ai-control.md` 2장.

## 알아 둘 것
- 브라우저는 처음 명령 때 한 번 뜨고 대화가 끝날 때까지 떠 있다(빠르게 고치려고).
- 리본처럼 새 그림이 필요한 건 그림 파일을 따로 준비해 줘야 한다. AI는 자리·크기·각도를 맞춰 얹는다.
- 움직임이 자연스러운지 마지막 판단은 사람 눈으로.
