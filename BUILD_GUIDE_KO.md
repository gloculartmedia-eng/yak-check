# 약드셨어요? Android 앱 만들기 — 코딩 없이 5분 가이드 (Capacitor 8 · targetSdk 36)

이 폴더를 GitHub에 올리기만 하면, GitHub의 무료 클라우드 컴퓨터가 자동으로

- **`yak-check-debug.apk`** — 폰에 설치해 바로 테스트하는 파일
- **`yak-check-release.aab`** — Google Play Console에 올리는 스토어용 파일

을 만들어 줍니다. PC에 Android Studio나 다른 프로그램을 설치할 필요가 없습니다.
(모든 것이 GitHub 홈페이지 안에서 클릭으로 끝납니다.)

> **2026-12-31 v2 업데이트**: Google Play는 **2026-08-31부터 신규 앱·업데이트에 targetSdk 36(Android 16) 이상**을 요구합니다.
> 이 패키지는 **Capacitor 8.7.2 · Node 22 · compileSdk 36 · targetSdk 36 · minSdk 24 · AGP 8.13 · Gradle 8.14.3 · Java 21**로 올려 두었고,
> 워크플로가 빌드 중 targetSdk를 한 번 더 검증(미달 시 실패)합니다.

---

## 0. 압축 풀기

`yak_check_android_capacitor.zip` 압축을 풀면 **`yak-check-android-capacitor`** 폴더가 나옵니다.
이 폴더 **안의 모든 항목**을 그대로 GitHub에 올립니다.

| 항목 | 역할 |
|---|---|
| `www/index.html` | 앱 화면 전체 (약드셨어요? 1개 파일, 외부 의존 없음) |
| `resources/icon.png` | 앱 아이콘 (512×512, 하늘빛 캡슐+체크+하트) |
| `docs/privacy-policy.html` | 개인정보처리방침 v1.1 (GitHub Pages 주소 만들기에 사용) |
| `docs/create-keystore.private-repo-only.yml` | ⚠️ Private 저장소 전용 키스토어 생성 워크플로 (기본 비활성 · **공개 저장소에서 실행 금지**) |
| `package.json` | 필요한 프로그램 버전 목록 (Capacitor **8.7.2** 등) |
| `capacitor.config.json` | 앱 ID(`com.yakcheck.app`), 앱 이름(`약드셨어요?`), Android 15/16 edge-to-edge 여백 보정 |
| `.github/workflows/build-android.yml` | 자동 빌드 설정 (APK·AAB 만들기 + targetSdk 36 검증) |
| `README.md` | 폴더 구조 요약 |
| `BUILD_GUIDE_KO.md` | 이 안내문 |

---

## 준비물

- GitHub 계정 (무료) — https://github.com
- 웹브라우저 (크롬·엣지 등)
- (선택) 테스트할 Android 폰
- (5단계 키스토어용, 선택) Java(JDK)가 설치된 PC — 없으면 5단계의 **방법 B** 참고

---

## 1단계. GitHub 저장소 만들기 (약 1분)

1. https://github.com 에 로그인 → 오른쪽 위 **+** → **New repository**
2. **Repository name**: `yak-check` (영문 소문자·하이픈, 원하는 이름 가능)
3. 공개 범위: **Public** 선택을 권장합니다.
   - Public이면 Actions(빌드)가 **무료 무제한**이고, 개인정보처리방침 주소로 쓸 **GitHub Pages도 무료**로 켤 수 있습니다.
   - 이 저장소에는 비밀번호·서명키가 들어가지 않습니다. 서명키는 **GitHub Secrets**(비공개 금고)에만 저장합니다.
   - ⚠️ 다만 **Public 저장소의 Actions 아티팩트는 누구나 내려받을 수 있습니다.** 그래서 서명 키스토어를 만드는 워크플로는 기본으로 꺼 두었습니다(`docs/` 폴더 안, 자동 등록 안 됨). 5단계를 꼭 읽어 주세요.
   - 꼭 **Private**으로 하고 싶다면: 빌드(Actions)는 월 2,000분 무료로 충분하지만, GitHub Pages는 무료 플랜에서 Public 저장소만 지원합니다 → 7단계의 "Private 저장소일 때" 참고.
4. **Create repository** 클릭

---

## 2단계. 파일 올리기 (약 1분)

1. 저장소 화면에서 **Add file → Upload files** 클릭
2. 압축을 푼 `yak-check-android-capacitor` 폴더를 열고, **폴더 안의 모든 항목을 한꺼번에 선택해 드래그**합니다.
   - `package.json`, `capacitor.config.json`, `www`, `resources`, `docs`, `README.md`, `BUILD_GUIDE_KO.md`, **`.github`**
   - ⚠️ **`.github` 폴더가 빠지면 자동 빌드가 실행되지 않습니다.** 숨김 폴더라 안 보이면:
     - Windows: 파일 탐색기 → 보기 → **숨긴 항목** 체크
     - Mac: Finder에서 `⌘ + Shift + .` (마침표)
3. 아래 **Commit changes** 칸에 `첫 업로드` 입력 → **Commit changes** 버튼 클릭
4. 업로드가 끝나면 자동으로 빌드가 시작됩니다 (Actions 탭에 노란 점 → 5~10분 뒤 초록 체크).
   - 시작되지 않았다면: **Actions** 탭 → 왼쪽에서 **Build Android APK / AAB** → 오른쪽 **Run workflow** → **Run workflow**

---

## 3단계. 빌드 결과 내려받기 (5~10분)

1. **Actions** 탭 → 맨 위 실행 항목(초록 체크 ✅) 클릭
2. 페이지 아래로 스크롤 → **Artifacts** 영역에서 내려받기:
   - `yak-check-debug-apk` → 압축을 풀면 **`yak-check-debug.apk`** (폰 테스트용)
   - `yak-check-release-aab` → 압축을 풀면 **`yak-check-release.aab`** (스토어 업로드용)
3. 실행 페이지 맨 위 **Summary**에 서명 여부와 `targetSdk 36` 검증 결과가 표시됩니다:
   - ✅ 서명됨 → Play Console에 바로 업로드 가능
   - ⚠️ 미서명 → 6단계(서명 키스토어 등록) 후 다시 실행
   - ❌ `6-1)` 또는 `9-1)` 단계에서 실패 → targetSdk가 36이 아니라는 뜻이므로 로그를 확인하세요
4. 빨간 X(실패)가 뜨면 빨간 단계를 눌러 로그를 확인하세요 → 맨 아래 **자주 겪는 문제** 참고

> 첫 빌드에서 `versionCode`는 **1**, `versionName`은 **1.0.0**입니다.
> 이후 빌드할 때마다 `versionCode`는 Actions 실행 번호로 자동으로 올라가므로 Play Console에 새 버전을 올릴 때 그대로 쓰면 됩니다.

---

## 4단계. 폰에서 테스트 (APK)

1. `yak-check-debug.apk`를 폰으로 옮깁니다 (카카오톡 '나에게 보내기', 구글 드라이브, USB 케이블 등)
2. 폰에서 파일을 눌러 설치 → "출처를 알 수 없는 앱 설치" 허용
3. 홈 화면의 **약드셨어요?** 아이콘을 눌러 실행 → **빈 화면 온보딩**(첫 약 등록하기 / 예시 화면 둘러보기),
   어르신 화면·자녀 화면 전환, 약 복용 완료(중복 잠금), 화면 테마 4색, 재고 경고, 복약률 달력, 혈압·혈당 그래프,
   병원 1페이지 요약지, 설정의 개인정보처리방침·기록 전체 초기화가 정상 동작하는지 확인
   - 앱은 **인터넷 없이도** 동작하며, 기록은 폰 안에 자동 저장됩니다.
   - 첫 실행에서 나오는 **‘예시 화면 둘러보기’**는 **체험용 예시 데이터**이며, 화면 상단 배너의 **‘예시 지우고 내 기록 시작하기’** 한 번으로 지울 수 있습니다.
   - Android 15/16 기기에서는 상태바·하단 내비게이션 바가 내용을 가리지 않는지 함께 확인하세요. (`capacitor.config.json`에 `adjustMarginsForEdgeToEdge: "force"`로 여백을 보정해 두었습니다.)
   - 앱은 **의료 진단·처방·예방·치료를 대체하지 않는 복약 기록 도우미**입니다. **1단계는 OS 자동 알림이 없고**, 자동 알림은 2단계 업데이트 예정입니다.

---

## 5단계. 서명 키스토어 만들기 (Play 업로드용, 1회만)

구글 플레이는 "이 앱이 내가 만든 것이 맞다"는 **전자 서명**이 들어간 AAB만 받습니다.
서명 키스토어를 한 번 만들어 GitHub Secrets에 등록하면, 그 다음부터는 빌드할 때마다 **자동으로 서명된 AAB**가 만들어집니다.

> 🚨 **꼭 지켜 주세요 — 공개 저장소에서 키스토어를 만들지 마세요**
> GitHub Actions **아티팩트는 Public 저장소에서는 누구나 로그인 없이 내려받을 수 있습니다.**
> 공개 저장소의 워크플로로 키스토어를 만들면 `release.keystore`와 비밀번호(`KEY_INFO.txt`)가 그대로 공개되어,
> 누구나 이 앱 이름으로 서명된 앱을 만들어 올릴 수 있게 됩니다.
> 그래서 키스토어 생성 워크플로는 `.github/workflows/`가 아닌 **`docs/create-keystore.private-repo-only.yml`**에 두었고(자동 등록 안 됨), **PC에서 직접 만드는 방법(A)**을 권장합니다.

### 방법 A — PC에서 직접 만들기 (권장 · 키가 GitHub 밖에만 생김)

Java(JDK 17 이상)가 설치된 PC에서 아래 명령을 한 번 실행하세요. (Android Studio가 있으면 이미 Java가 있습니다.)

**Windows PowerShell**

```powershell
keytool -genkeypair -v -keystore release.keystore -alias yakcheck -keyalg RSA -keysize 2048 -validity 10000 -storetype PKCS12
[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.keystore")) | Set-Clipboard
```

**Mac 터미널**

```bash
keytool -genkeypair -v -keystore release.keystore -alias yakcheck -keyalg RSA -keysize 2048 -validity 10000 -storetype PKCS12
base64 -i release.keystore | pbcopy
```

- 이름·조직·도시 등을 물어보면 아무 값이나 채우고, 비밀번호를 물어보면 **두 번 입력**합니다(꼭 기억해 두세요 — 아래에서 Secrets에 그대로 넣습니다).
- 명령이 끝나면 클립보드에 들어 있는 긴 문자열이 `ANDROID_KEYSTORE_BASE64` 값입니다.
- GitHub 저장소 → **Settings** → 왼쪽 **Secrets and variables → Actions** → **New repository secret** 로 4개를 등록합니다:

| Secrets 이름 | 넣을 값 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | 방금 클립보드에 복사된 긴 문자열 전체 |
| `KEYSTORE_PASSWORD` | 명령에서 입력한 비밀번호 |
| `KEY_ALIAS` | `yakcheck` |
| `KEY_PASSWORD` | `KEYSTORE_PASSWORD`와 같은 비밀번호 |

- 이름은 **대소문자까지 정확히** 위와 같아야 합니다.
- **`release.keystore` 파일은 안전한 곳에 백업**하세요 (USB, 클라우드의 비공개 폴더 등). 이 파일과 비밀번호를 잃어버리면 같은 서명으로 앱을 업데이트할 수 없습니다.
  - Play Console에서 **Play 앱 서명(Play App Signing)**을 사용하면 Google이 진짜 앱 서명키를 보관해 주므로, 업로드 키를 잃어도 Google에 "업로드 키 재설정"을 요청할 수 있습니다.
- 등록이 끝나면 PowerShell 기록(History)과 클립보드의 문자열을 지워 주세요.

### 방법 B — GitHub Actions로 만들기 (**Private 저장소에서만**)

> ⚠️ 저장소가 **Public이면 이 방법을 쓰지 마세요.** Public 저장소에서는 아티팩트를 누구나 내려받을 수 있어 서명 키와 비밀번호가 공개됩니다.

1. 저장소가 **Private**인지 확인합니다.
2. `docs/create-keystore.private-repo-only.yml` 파일을 `.github/workflows/create-keystore.yml` 이름으로 **복사**해 올립니다.
3. **Actions** 탭 → 왼쪽 목록에서 **Create Release Keystore (PRIVATE REPO ONLY)** 클릭 → **Run workflow**
4. 1~2분 뒤 초록 체크 ✅ → 실행 클릭 → **Artifacts**에서 **`yak-check-keystore`** 내려받기 → 압축 풀기
5. **`KEY_INFO.txt`** 를 열어 위 표의 Secrets 4개를 등록합니다.
6. **바로 정리**: `.github/workflows/create-keystore.yml` 복사본을 저장소에서 삭제(또는 비활성화)하고, 내려받은 아티팩트·KEY_INFO.txt도 등록이 끝나면 지웁니다.
7. ⚠️ `KEY_INFO.txt`와 `release.keystore`는 절대 공개 저장소·블로그·메신저·메일로 공유하지 마세요.

---

## 6단계. 서명된 AAB 다시 빌드

1. **Actions** 탭 → **Build Android APK / AAB** → **Run workflow** → **Run workflow**
2. 5~10분 뒤 실행 페이지 **Summary**에서 **"✅ 스토어용 AAB가 서명되었습니다"** 와 `targetSdkVersion = 36` 확인
3. **Artifacts** → **`yak-check-release-aab`** 내려받기 → 압축을 풀면 `yak-check-release.aab` → **Play Console 업로드용**

> ⚠️ 미서명으로 나오면 Secrets의 **이름 4개와 값**을 다시 확인하세요. (이름 대소문자 불일치가 가장 흔한 원인입니다.)

---

## 7단계. 개인정보처리방침 HTTPS 주소 만들기 (GitHub Pages)

Play Console은 모든 앱에 개인정보처리방침 **HTTPS 주소**를 요구하고, **건강 앱(Health apps)** 은 앱 안에도 방침 링크/텍스트가 있어야 합니다.
앱 안에는 이미 **자녀 화면 > 설정 · 안내 > 개인정보처리방침 보기**(요약 + 링크)가 들어 있습니다. 웹 주소는 아래처럼 만듭니다.

1. 저장소 → **Settings** → 왼쪽 **Pages**
2. **Source**: `Deploy from a branch` / **Branch**: `main` / 폴더: **`/docs`** → **Save**
3. 1~2분 뒤 페이지를 새로고침하면 주소가 나옵니다:
   `https://gloculartmedia-eng.github.io/yak-check/privacy-policy.html`
   - 저장소 이름을 다르게 만들었다면 `https://<깃허브아이디>.github.io/<저장소이름>/privacy-policy.html`
   - ⚠️ **저장소 `yak-check`를 먼저 만들어 이 파일을 올려야 주소가 열립니다.** (지금은 아직 저장소가 없어 그 주소가 404입니다.)
4. 브라우저에서 열어 글이 깨지지 않는지 확인 → 주소를 복사해 **Play Console > 앱 콘텐츠 > 개인정보처리방침**에 붙여넣기
5. **Private 저장소로 만들었다면**: 무료 플랜에서는 Pages를 켤 수 없습니다. 작은 공개 저장소를 하나 더 만들어(예: `yak-check-privacy`) `docs/privacy-policy.html`을 `index.html`이라는 이름으로 올리고 Pages를 켜세요 → `https://<아이디>.github.io/yak-check-privacy/`
6. 방침의 운영자(최종진)·연락처(gloculartmedia@naver.com)·시행일(2027년 1월 1일)·버전(v1.1)은 이미 채워져 있습니다. 내용을 고치면 파일을 수정해 Commit하면 주소 내용도 자동으로 바뀝니다.
   - 앱 안 링크 주소(`www/index.html`의 `https://gloculartmedia-eng.github.io/yak-check/privacy-policy.html`)와 위 주소가 같아야 합니다. 다른 이름의 저장소를 쓰면 `www/index.html`의 링크도 함께 고쳐 주세요.

---

## 8단계. 앞으로 앱 내용을 고칠 때

- **`www/index.html` 파일 하나만 바꾸면 됩니다.** 어르신 화면·자녀 화면·기록 로직 전체가 이 파일 안에 들어 있습니다.
- 저장소에서 `www/index.html` 열기 → 오른쪽 위 연필 아이콘 → 수정 → **Commit changes** → main 브랜치에 올리면 자동 빌드가 다시 돌아 새 APK·AAB가 나옵니다.
- `versionCode`(스토어에 올린 횟수)는 Actions 실행 번호로 **자동 증가**하므로 따로 손댈 필요가 없습니다. `versionName`은 `1.0.0`으로 유지됩니다.
- 앱 이름을 바꾸려면: `capacitor.config.json`의 `"appName"` 수정
- 아이콘을 바꾸려면: `resources/icon.png` 교체 (권장 1024×1024 PNG)
- 개인정보처리방침을 고치려면: `docs/privacy-policy.html` 수정 (방침을 바꾸면 시행일·개정 이력도 함께 고쳐 주세요)
- SDK 버전을 확인하려면: Actions 로그의 `6-1)` 단계(`✅ targetSdk 36 · compileSdk 36 · minSdk 24 · Capacitor 8 확인`)와 `9-1)` 단계(`✅ 빌드된 APK targetSdkVersion = 36`)를 보세요.

---

## 파일 구조

```
yak-check-android-capacitor/
├── .github/
│   └── workflows/
│       └── build-android.yml      # 자동 빌드: 디버그 APK + 릴리스 AAB + targetSdk 36 검증 게이트
├── www/
│   └── index.html                 # 약드셨어요? 앱 전체 (미니앱과 동일, 외부 의존 없음)
├── resources/
│   └── icon.png                   # 앱 아이콘 (512×512)
├── docs/
│   ├── privacy-policy.html        # 개인정보처리방침 v1.1 (GitHub Pages용)
│   └── create-keystore.private-repo-only.yml   # ⚠️ Private 저장소 전용 (기본 비활성)
├── capacitor.config.json          # appId: com.yakcheck.app / appName: 약드셨어요? / webDir: www / edge-to-edge 여백 보정
├── package.json                   # Capacitor 8.7.2 · @capacitor/assets 4.0.0
├── BUILD_GUIDE_KO.md              # 이 안내문
└── README.md                      # 폴더 요약
```

**빌드가 하는 일 (`.github/workflows/build-android.yml`)**

1. Ubuntu 클라우드에 **Node 22** · Java 21(Temurin) · Android SDK 설치
2. `npm install` → `npx cap add android` (Android 프로젝트 생성, `applicationId com.yakcheck.app`)
3. `variables.gradle`를 **compileSdk 36 · targetSdk 36 · minSdk 24**로 고정하고, `versionCode` = 실행 번호(첫 실행 1), `versionName` = 1.0.0 자동 설정
4. **검증 게이트 ①**: `variables.gradle`과 `package.json`에서 targetSdk 36 · compileSdk 36 · minSdk 24 · Capacitor 8 확인 (미달 시 실패)
5. `npx capacitor-assets generate --android`로 아이콘·스플래시 생성 (실패하면 `resources/icon.png` 직접 복사 폴백)
6. `npx cap sync android` (www를 앱 안으로 복사)
7. `./gradlew assembleDebug` → **디버그 APK** (항상 빌드)
8. **검증 게이트 ②**: `aapt2 dump badging`으로 빌드된 APK의 `targetSdkVersion`이 36 이상인지 확인 (미달 시 실패)
9. Secret 4개가 있으면 서명 설정을 추가하고 `./gradlew bundleRelease` → **서명된 AAB**, 없으면 **미서명 AAB**
10. 결과물을 Artifacts로 업로드: `yak-check-debug-apk`, `yak-check-release-aab` (실패 시 `build-logs`)

---

## 자주 겪는 문제

| 증상 | 해결 |
|---|---|
| 파일을 올렸는데 Actions가 안 돌아감 | `.github` 폴더가 빠졌는지 확인 → Actions 탭 → Run workflow 로 수동 실행 |
| 빨간 X로 실패 | 빨간 단계 클릭 → 로그 확인. 실패 시 `build-logs` 아티팩트도 함께 저장됩니다 |
| `6-1)` 단계에서 실패 (targetSdk 36 아님) | `package.json`의 `@capacitor/*`가 `^8.7.2`인지 확인. Capacitor 7.x는 targetSdk 35 전용이라 36이 나오지 않습니다 |
| `9-1)` 단계에서 실패 (APK targetSdk 36 미만) | 위 `6-1)` 로그의 `variables.gradle` 값을 확인하고 다시 실행 |
| `cap: command not found` / npm 오류 | Actions를 한 번 더 실행. 계속되면 5) npm 패키지 설치 단계 로그 확인 |
| 앱 아이콘이 Capacitor 기본 아이콘 | 7) 단계 로그에 "폴백" 메시지 확인 → `resources/icon.png`를 1024×1024로 바꿔 다시 올리기 |
| Artifacts가 안 보임 | 실행 페이지를 **아래로 스크롤** (실행이 끝났을 때만 표시) |
| Summary에 "미서명"이 뜸 | Secrets 4개(이름·값 대소문자) 다시 확인 후 Run workflow |
| Pages 주소가 404 | 저장소 `yak-check`가 만들어졌는지, 저장 후 1~3분 기다려 새로고침, 파일명이 `privacy-policy.html`인지 확인 |
| 앱 설치 후 흰 화면 | `www/index.html`이 저장소에 있는지, 8) `cap sync` 로그에 복사 메시지가 나오는지 확인 |
| 폰에서 설치가 안 됨 | 설정 → 보안 → "출처를 알 수 없는 앱 설치" 허용 후 다시 시도 |
| 상태바·하단바가 화면을 가림 | `capacitor.config.json`의 `"adjustMarginsForEdgeToEdge": "force"` 확인 후 실기기에서 다시 테스트 |
| 비밀번호·키를 실수로 올림 | 해당 파일 삭제 + **키스토어를 새로 만들어** Secrets 교체. 공개 저장소에 올라간 키는 즉시 폐기하세요 |

## 보안 주의

- 키스토어 파일과 비밀번호는 **GitHub Secrets에만** 저장하세요. 저장소 파일로 올리지 마세요.
- **Public 저장소에서는 키스토어 생성 워크플로를 실행하지 마세요.** Public 저장소의 Actions 아티팩트는 누구나 내려받을 수 있습니다. 키 생성은 PC의 `keytool`(방법 A)을 권장하고, Actions로 만들려면 Private 저장소에서만(방법 B) 하세요.
- `KEY_INFO.txt`, `release.keystore`, `ANDROID_KEYSTORE_BASE64` 값은 공개 저장소·블로그·메신저에 올리지 마세요.
- 저장소를 Public으로 써도 **Secrets에 넣은 값**은 저장소에 나타나지 않으므로 빌드용 서명에는 안전합니다. (단, 아티팩트로 만든 키 파일은 예외입니다.)

## 부록 — 앱 정보

- 앱 ID: `com.yakcheck.app` / 앱 이름: `약드셨어요?` / 웹 폴더: `www`
- 버전: `versionName` 1.0.0 / 첫 빌드 `versionCode` 1 (이후 실행 번호로 자동 증가)
- 기술: **Capacitor 8.7.2** (Node 22, Java 21, Android **compileSdk 36 / targetSdk 36 / minSdk 24**, AGP 8.13, Gradle 8.14.3, edge-to-edge 여백 보정)
- 앱 동작: 기기 안에서만 기록(서버 전송 없음), `localStorage` 저장, 인터넷 없이 동작, 광고·로그인 없음
- 선택 기능: 빈 약통 사진 촬영(기기 안에만 최대 320px로 압축 저장, **찍은 날부터 14일 뒤 자동 삭제**)
- 1단계 한계: **화면 복용 체크 & 기록** 앱이며 **OS 자동 알림(푸시)은 2단계 업데이트 예정**입니다. 자녀 화면의 ‘2단계 자동 알림 준비 점검’은 그때 확인할 항목입니다.
- 안내: 이 앱은 **의료 진단·처방·예방·치료를 대체하지 않는 복약 기록 도우미**입니다. 건강 이상 시 반드시 의료진과 상담하세요.
