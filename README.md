# ⚡ Antigravity Quota HUD

사용량 보려고 메뉴 열 필요 없이, 사이드바에 고정.

Always-visible quota HUD for Google Antigravity.

![사이드바 설정 위에 고정된 사용량 HUD](screenshot.png)

## 기능

- **설정** 바로 위에 사용량이 항상 보입니다.
- Gemini와 Claude/GPT의 **주간**·**5시간** 남은 비율, 초기화까지 남은 시간.
- 약 1분마다 자동으로 다시 읽습니다.
- 화면이 한국어면 한글 라벨(antigravity-langpack 포함), 아니면 영어.

## 30초 설치

1. **Code → Download ZIP**으로 받아 압축을 풉니다.
2. Antigravity를 트레이 아이콘까지 **완전히 종료**합니다.
3. **`사용량HUD-적용.cmd`**를 실행합니다.

다시 열리면 왼쪽 아래, 설정 위에 사용량이 붙습니다. 설치 폴더를 못 찾으면 `ANTIGRAVITY_INSTALL_DIR`에 `Antigravity.exe`가 있는 폴더를 넣고 같은 파일을 다시 실행하세요.

## 업데이트 후

업데이트가 `app.asar`를 덮어쓰면 HUD가 사라집니다. 앱을 완전히 종료한 뒤 **`사용량HUD-적용.cmd`**를 다시 실행하세요.

## 원상복구

앱을 완전히 종료한 뒤 **`원본복구.cmd`**를 실행하세요. `app.asar` 옆에 만들어 둔 백업을 원래 자리로 되돌립니다.

## 작동 원리

공식 사용량 메뉴가 이미 로컬 언어 서버의 `RetrieveUserQuotaSummary`를 읽습니다. 이 패치는 `resources/app.asar` 안의 `preload.js`와 `ipcHandlers.js`에 작은 훅을 넣고, 앱에 있는 로컬 인증으로 그 값만 가져옵니다. 제3자 서버로 보내지 않고, 토큰은 디스크나 로그에 남기지 않습니다.

이 저장소에는 훅과 설치 스크립트만 있습니다.

## 호환성

- **Windows**, **Antigravity 2.35.2**에서 확인했습니다.
- 훅을 끼우는 지점이 같으면 가까운 2.35.x도 동작할 수 있습니다. 다르면 설치기가 패치를 거부합니다.
- macOS, Linux, 예전 VS Code 기반 Antigravity는 확인하지 않았습니다.

## 면책

비공식 프로젝트입니다. Google 또는 Antigravity와 제휴·보증·지원 관계가 없습니다. `app.asar`를 고치면 공식 업데이트 뒤에 깨질 수 있으며, 사용에 따른 책임은 본인에게 있습니다. 백업을 남겨 두고, 이상하면 **원본복구.cmd**로 되돌리세요.

## License

MIT © J3rrystudio
