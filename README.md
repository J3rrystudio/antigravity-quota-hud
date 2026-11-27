# ⚡ Antigravity Quota HUD

사용량 보려고 메뉴 열 필요 없이, 사이드바에 고정. 이번엔 `app.asar`를 안 건드린다.

A tiny unofficial add-on that pins your Gemini / Claude / GPT quota on the Antigravity desktop sidebar, right above Settings — without patching `app.asar`.

![Screenshot](screenshot.png)

## 기능

- **설정 / Settings** 위에 항상 보이는 사용량 칸
- Gemini와 Claude/GPT의 **주간** + **5시간** 남은 양(%), 초기화까지 남은 시간
- 약 1분마다 자동 새로고침, 칸을 클릭하면 바로 다시 불러온다
- 안티그래비티 UI가 한글이면 한글 라벨 (langpack이 있어도 된다)
- `app.asar`를 수정하지 않아서, 앱이 업데이트돼도 패치를 다시 입힐 필요가 없다. 다만 아래 주의사항은 읽어 둬라

Gemini 웹 채팅 패널이 필요하면 형제 프로젝트 [antigravity-gemini-all-in-one](https://github.com/J3rrystudio/antigravity-gemini-all-in-one)을 같이 설치하면 된다. 설치 폴더와 시작프로그램 이름이 달라서 둘 다 켜 둘 수 있다.

## 설치

Windows 10 / 11 + Antigravity 데스크톱 전용이다. [Node.js 22 이상](https://nodejs.org/)이 필요하다.

설치가 끝나면 **트레이 아이콘까지** 안티그래비티를 완전히 종료한 뒤, 바로가기로 다시 실행한다.

**방법 1 — 폴더를 받아서**

이 저장소를 내려받아 압축을 푼 다음, **`설치.cmd`** 를 더블클릭하거나:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

**방법 2 — 한 줄로**

```powershell
irm https://raw.githubusercontent.com/J3rrystudio/antigravity-quota-hud/main/install.ps1 | iex
```

설치 스크립트가 하는 일:

- 파일을 `%USERPROFILE%\.antigravity-quota-hud`에 복사한다
- 데스크톱 / 시작 메뉴 / 작업 표시줄의 Antigravity 바로가기에, 아직 없으면 `--remote-debugging-port=0`을 붙인다
- 시작프로그램에 데몬을 등록하고 바로 실행한다

이미 langpack이나 제미나이 올인원 때문에 디버깅 포트가 켜져 있으면 바로가기는 그대로 두고, 데몬만 추가한다.

## v1에서 옮겨가기

예전에 이 저장소의 `사용량HUD-적용.cmd`로 `app.asar`를 패치한 사람은, 먼저 그걸 되돌리는 게 좋다.

1. 안티그래비티를 끈다.
2. 이 저장소의 **`legacy/원본복구.cmd`** 를 실행한다. 원본 `app.asar`가 다시 들어가고, 스크립트가 앱을 다시 켤 수 있다.
3. 켜졌으면 트레이까지 다시 종료한다.
4. 저장소 루트의 **`설치.cmd`** 로 v2를 설치한 뒤, 바로가기로 안티그래비티를 실행한다.

v1 패치를 안 되돌리고 v2만 깔아도, 새 HUD가 예전 칸을 숨기긴 한다. 그래도 asar는 패치된 상태로 남으니, 복구해 두는 편이 깔끔하다. v1 도구는 [`legacy/`](legacy/)에 그대로 있다.

## 제거

**`제거.cmd`** 를 실행하거나:

```powershell
powershell -ExecutionPolicy Bypass -File "$HOME\.antigravity-quota-hud\uninstall.ps1"
```

시작프로그램 등록을 지우고 데몬을 종료한다. 안티그래비티를 다시 시작하면 사이드바에서 사라진다. 설치 폴더 `%USERPROFILE%\.antigravity-quota-hud`는 남아 있으니, 필요하면 직접 지우면 된다.

바로가기에서 `--remote-debugging-port=0`은 빼지 않는다. langpack이나 제미나이 올인원이 같은 플래그를 쓸 수 있기 때문이다. 직접 빼고 싶으면 바로가기 속성에서 인자만 지우면 된다.

v1 asar 패치가 아직 남아 있으면 `legacy/원본복구.cmd`로 따로 되돌리면 된다.

## 동작 방식

데몬(`daemon.mjs`)이 `%APPDATA%\Antigravity\DevToolsActivePort`를 읽고, 127.0.0.1의 CDP에 붙어서 `quota-hud.js`를 주입한다. 스크립트는 페이지 안의 React Fiber에서 `value.core.cloudCodeService.retrieveUserQuotaSummary`를 찾아, 안티그래비티가 원래 쓰던 사용량 API를 그대로 호출한다. 제3자 서버로는 아무것도 보내지 않는다.

이 저장소에는 주입 스크립트와 설치/제거 스크립트만 들어 있다. Google 앱 파일은 포함하지 않는다.

## 주의사항

- **비공식 커뮤니티 프로젝트**다. Google 또는 Antigravity와 무관하다.
- Fiber 경로(`value.core.cloudCodeService`)는 앱이 업데이트되면 바뀔 수 있다. 실제 업데이트 직후에도 같은 경로인지는 아직 확인하지 못했다.
- 다른 PC에 처음부터 새로 설치하는 통합 테스트는 하지 않았다.
- Windows 데스크톱만 확인했다. macOS / Linux, 예전 VS Code 기반 Antigravity IDE는 테스트하지 않았다.

## 보안 · 디버깅 포트

이 도구는 안티그래비티를 `--remote-debugging-port=0`으로 실행해야 한다. Chromium이 127.0.0.1에 DevTools 포트를 열고, 포트 번호는 `%APPDATA%\Antigravity\DevToolsActivePort`에 기록된다.

같은 PC의 다른 프로세스도 이 포트에 붙으면 안티그래비티 창을 제어할 수 있다. 페이지 내용이나 로그인 세션도 포함될 수 있다. 기본값은 로컬호스트라 외부 네트워크에는 안 열린다. 이 포트를 포워딩하거나, 신뢰할 수 없는 사람과 쓰는 PC에서는 켜 두지 않는 편이 좋다.

## License

MIT

---

## English

A tiny unofficial add-on for the **Antigravity desktop app on Windows**. It pins Gemini / Claude / GPT weekly and 5-hour quota on the sidebar, right above Settings. It does **not** patch `app.asar`.

### Features

- Always-visible usage block above **Settings / 설정**
- Remaining % and reset countdown for weekly and 5-hour limits
- Auto-refresh about once a minute; click the block to refresh immediately
- Korean labels when the UI is already Korean (including antigravity-langpack)
- Survives Antigravity updates better than the old asar patch, with the Fiber-path caveat below

For a Gemini *web* chat panel inside Antigravity, see the sibling project [antigravity-gemini-all-in-one](https://github.com/J3rrystudio/antigravity-gemini-all-in-one). The two use different install folders and Startup shortcut names, so they can run side by side.

### Install

Windows 10 / 11 and [Node.js 22+](https://nodejs.org/) only. After install, quit Antigravity completely (including the tray icon) and reopen it from a shortcut.

From a cloned or unzipped repo, double-click **`설치.cmd`** or:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

One-liner:

```powershell
irm https://raw.githubusercontent.com/J3rrystudio/antigravity-quota-hud/main/install.ps1 | iex
```

The installer copies files to `%USERPROFILE%\.antigravity-quota-hud`, adds `--remote-debugging-port=0` to Desktop / Start Menu / taskbar Antigravity shortcuts when the flag is missing, then registers and starts a login-item daemon.

### Moving from v1

If you previously applied the asar patch with `사용량HUD-적용.cmd`:

1. Quit Antigravity.
2. Run **`legacy/원본복구.cmd`**. This restores the original `app.asar` and may relaunch the app.
3. Quit it again if it came back, including the tray icon.
4. Run **`설치.cmd`** at the repo root, then reopen Antigravity from a shortcut.

v2 will hide the old HUD even if you skip the restore, but the asar stays patched, so restoring first is cleaner. The v1 kit remains in [`legacy/`](legacy/).

### Uninstall

Run **`제거.cmd`**, or:

```powershell
powershell -ExecutionPolicy Bypass -File "$HOME\.antigravity-quota-hud\uninstall.ps1"
```

This removes the Startup shortcut and stops the daemon. Restart Antigravity to drop the UI. The install folder is left in place; delete `%USERPROFILE%\.antigravity-quota-hud` if you want it gone.

Uninstall does **not** strip `--remote-debugging-port=0` from shortcuts, because other tools may also need it. To undo a leftover v1 asar patch, use `legacy/원본복구.cmd`.

### How it works

`daemon.mjs` reads `%APPDATA%\Antigravity\DevToolsActivePort`, attaches to the local CDP endpoint, and injects `quota-hud.js`. The script walks the page's React Fiber tree for `value.core.cloudCodeService.retrieveUserQuotaSummary` and calls the same usage API the official menu already uses. Nothing is sent to a third-party server.

This repository ships only the injector and the install/uninstall scripts, not Google's app files.

### Caveats

- Unofficial community project. Not affiliated with, endorsed by, or supported by Google or Antigravity.
- The Fiber path (`value.core.cloudCodeService`) may change in a future Antigravity update. That has not been verified against a real post-update build.
- This package has not been integration-tested on a fresh PC.
- Tested on the Windows desktop app only — not macOS, Linux, or the older VS Code–based Antigravity IDE.

### Security note

The app must run with `--remote-debugging-port=0`. Chromium then opens a DevTools port on `127.0.0.1` and writes the port to `%APPDATA%\Antigravity\DevToolsActivePort`. Any process on the same machine can attach and control the Antigravity window, including page contents and login sessions. The port is localhost-only by default; do not forward or expose it. Avoid leaving it enabled on a shared or untrusted PC.

### License

MIT
