# NotebookLM Slide Generator

로컬 Chrome을 Playwright로 조작해서 NotebookLM Slide Deck을 만들고, 생성된 PowerPoint `.pptx` 파일을 작업 폴더로 저장하는 자동화 도구입니다.

## 역할 분담

Codex가 만든 부분:
- 설정 파일 검증
- 소스/프롬프트 경로 해석
- Chrome persistent profile 기반 Playwright 실행기
- NotebookLM 업로드, Slide Deck 생성, PPTX 다운로드 흐름
- 실패 시 `logs/`에 스크린샷 저장
- 단위 테스트

사용자가 해줘야 하는 부분:
- `sources/` 폴더에 실제 강의 원고나 자료 넣기
- `config.local.json`에 소스 파일명과 출력 파일명 수정
- 최초 1회 Chrome 창에서 Google 로그인 완료
- NotebookLM 화면 문구가 바뀐 경우 버튼 라벨 확인

## 설치

```powershell
npm.cmd install
```

PowerShell에서 `npm`이 실행 정책 때문에 막히면 `npm.cmd`를 사용하면 됩니다.

## 설정

```powershell
Copy-Item config.example.json config.local.json
New-Item -ItemType Directory -Force sources
```

그 다음 실제 소스 파일을 `sources/`에 넣고 `config.local.json`을 수정합니다.

예:

```json
{
  "notebookUrl": "https://notebooklm.google.com/",
  "sourceFiles": [
    "sources/my-lecture.pdf",
    "sources/research-notes.docx"
  ],
  "promptFile": "prompt.example.txt",
  "outputDir": "outputs",
  "downloadFileName": "my-lecture-slide-deck.pptx",
  "browserProfileDir": ".browser-profile",
  "logsDir": "logs",
  "headless": false
}
```

이미 만들어둔 Notebook에 넣고 싶으면 `notebookUrl`을 해당 Notebook URL로 바꾸면 됩니다.

## PPTX 소스 사용

NotebookLM 공식 지원 목록에는 Google Slides는 있지만 Microsoft PowerPoint `.pptx` 업로드가 안정적인 공식 소스 형식으로 명시되어 있지 않습니다. 그래서 이 도구는 `.pptx` 또는 `.ppt` 파일을 발견하면 실행 전에 PDF로 변환하고, 변환된 PDF를 NotebookLM에 업로드합니다.

예:

```json
{
  "sourceFiles": [
    "sources/[디마불사_224회차] 코덱스 무엇을 어떻게 쓰면 좋을까_260522.pptx"
  ],
  "preparedSourcesDir": "prepared-sources",
  "pptxConversion": {
    "enabled": true,
    "method": "auto"
  }
}
```

변환 결과는 `prepared-sources/`에 같은 이름의 `.pdf`로 저장됩니다. 한글 파일명은 그대로 사용할 수 있습니다.

`method` 값:
- `auto`: Microsoft PowerPoint를 먼저 시도하고, 실패하면 LibreOffice를 시도합니다.
- `powerpoint`: 설치된 Microsoft PowerPoint로 변환합니다.
- `libreoffice`: 설치된 LibreOffice `soffice`로 변환합니다.

둘 다 설치되어 있지 않으면 PPTX를 PDF로 직접 변환해서 `sourceFiles`에 PDF를 지정하세요.

## 실행 전 점검

```powershell
node src/cli.js check --config config.local.json
```

소스 파일이나 프롬프트 파일이 없으면 여기서 먼저 알려줍니다.

## 브라우저로 설정하기

`config.local.json`을 직접 편집하기 번거로우면 로컬 설정 화면을 열 수 있습니다.

```powershell
npm.cmd run ui
```

또는 `start-ui.cmd`를 더블클릭해도 됩니다.

기본 브라우저 탭이 자동으로 열립니다. 열리지 않으면 터미널에 표시되는 주소를 직접 여세요.

```text
http://127.0.0.1:3173
```

이 화면에서 할 수 있는 일:
- `sources/` 폴더에 있는 PPTX, PDF, DOCX, TXT, MD 파일 선택
- 다운로드될 PPTX 파일명 입력
- 새 Slide Deck을 만들 때 사용할 프롬프트 입력
- `[디마불사_224회차] ... .pptx` 같은 파일명에서 `디마불사_225회차_새슬라이드.pptx` 추천
- 저장 버튼으로 `config.local.json` 자동 수정
- 상단 `Start automation` 버튼으로 NotebookLM 자동화 실행

프롬프트를 저장하면 `config.local.json`의 `prompt` 필드에 직접 저장됩니다. 이후에는 `prompt.example.txt`를 따로 열 필요가 없습니다.

`Start automation` 버튼은 현재 화면 값을 먼저 저장한 다음 실행합니다. 실행이 시작되면 Chrome 창이 열리고, 최초 1회 Google 로그인이 필요할 수 있습니다. 결과 PPTX는 `outputs/`에 저장됩니다.

Google 로그인 화면에서 "로그인할 수 없음" 또는 안전하지 않은 브라우저 메시지가 나오면:

1. 자동화로 열린 Chrome 창을 닫습니다.
2. UI 화면의 `Open login Chrome` 버튼을 누릅니다.
3. 새로 열린 일반 Chrome 창에서 Google/NotebookLM 로그인을 완료합니다.
4. 그 Chrome 창을 닫지 말고 그대로 둡니다.
5. UI 화면에서 `Start automation`을 다시 누릅니다.

이 방식은 같은 `.browser-profile/`을 일반 Chrome으로 먼저 로그인해두고, 자동화 실행 때 새 브라우저를 띄우지 않고 그 Chrome에 연결해서 작업합니다.

포트를 바꾸고 싶으면:

```powershell
node src/cli.js ui --config config.local.json --port 3999
```

## 실제 실행

```powershell
node src/cli.js run --config config.local.json
```

첫 실행 때 Chrome 창이 열리면 Google 로그인을 직접 완료하세요. 로그인 세션은 `.browser-profile/`에 저장되므로 다음 실행부터 재사용됩니다.

## 실패했을 때

- 실패 화면은 `logs/`에 PNG로 저장됩니다.
- 다운로드가 끝난 파일은 `outputs/`에 저장됩니다.
- NotebookLM UI가 바뀌면 `src/notebooklm/playwrightRunner.js`의 라벨 목록을 조정해야 할 수 있습니다.
- 생성 시간이 길면 `config.local.json`의 `timeouts.deckReadyMs`를 늘리면 됩니다.

## 테스트

```powershell
npm.cmd test
```
