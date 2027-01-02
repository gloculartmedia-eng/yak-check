# 약드셨어요? — Android 패키지 (Capacitor 8 + GitHub Actions)

「약드셨어요? — 부모님 안심 복약 기록 도우미」를 **Android 앱(.apk / .aab)**으로 빌드하는 패키지입니다.
PC에 Android Studio 없이, **GitHub에 올리기만 하면 무료 클라우드에서 자동 빌드**됩니다.

👉 **처음이라면 [`BUILD_GUIDE_KO.md`](BUILD_GUIDE_KO.md)를 1단계부터 따라 하세요.**

## 폴더 구조

```
yak-check-android-capacitor/
├── .github/workflows/
│   └── build-android.yml      # main push 또는 수동 실행 → 디버그 APK + 릴리스 AAB 빌드·업로드 (targetSdk 36 게이트 포함)
├── www/index.html             # 앱 화면 전체 (미니앱과 동일, 외부 의존 없음, 오프라인 동작)
├── resources/icon.png         # 앱 아이콘 512×512 (yak_check_icon_v1.png)
├── docs/privacy-policy.html   # 개인정보처리방침 v1.1 (GitHub Pages로 HTTPS URL 게시)
├── docs/create-keystore.private-repo-only.yml  # ⚠️ Private 저장소 전용 키스토어 생성 워크플로 (기본 비활성 · 공개 저장소에서 실행 금지)
├── capacitor.config.json      # appId com.yakcheck.app · appName 약드셨어요? · webDir www · edge-to-edge 여백 보정
├── package.json               # Capacitor 8.7.2 (core/cli/android ^8.7.2) · @capacitor/assets ^4.0.0
├── BUILD_GUIDE_KO.md          # 코딩 없는 단계별 가이드
└── README.md
```

## 한눈에 보기

| 항목 | 값 |
|---|---|
| 앱 ID | `com.yakcheck.app` |
| 앱 이름 | 약드셨어요? |
| 웹 자산 | `www/index.html` (단일 HTML, 기기 안 저장(localStorage), 인터넷 없이 동작) |
| 빌드 환경 | **Node 22** · Java 21 (Temurin) · **compileSdk 36 · targetSdk 36 · minSdk 24** · AGP 8.13 · Gradle 8.14.3 (Capacitor 8.7.2) |
| 버전 | `versionName` = 1.0.0 · `versionCode` = Actions 실행 번호(첫 실행 = 1, 업로드마다 자동 증가) |
| 산출물 1 | `yak-check-debug-apk` → `yak-check-debug.apk` (폰 테스트용) |
| 산출물 2 | `yak-check-release-aab` → `yak-check-release.aab` (Play 업로드용) |
| 서명 | Secrets 4개(`ANDROID_KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`)가 있으면 서명, 없으면 미서명 AAB |
| 개인정보처리방침 | Settings → Pages → main `/docs` → `https://gloculartmedia-eng.github.io/yak-check/privacy-policy.html` (저장소 `yak-check`를 먼저 만들어 올려야 열림) |
| 아이콘 배경색 | `#e6f0fc` (하늘빛 파스텔) · 스플래시 다크 `#0f1a29` |

## 빌드 트리거

- `main` 브랜치에 push → 자동 빌드
- Actions 탭 → **Build Android APK / AAB** → **Run workflow** → 수동 빌드

> ⚠️ **서명 키스토어 보안**: GitHub Actions 아티팩트는 **Public 저장소에서는 누구나 내려받을 수 있습니다.**
> 그래서 키스토어 생성 워크플로는 `.github/workflows/`가 아닌 `docs/create-keystore.private-repo-only.yml`에 두었습니다.
> 키스토어는 **PC의 keytool로 직접 만드는 것을 권장**하며, GitHub Actions로 만들려면 **Private 저장소에서만** 하세요.

## 참고

- 서명 키스토어와 비밀번호는 저장소가 아니라 **GitHub Secrets**에만 보관합니다.
- 앱 소스(화면·기록 로직)를 고칠 때는 `www/index.html`만 수정해 Commit하면 됩니다.
- 이 앱은 **의료 진단·처방·예방·치료를 대체하지 않는 복약 기록 도우미**입니다. 건강 이상 시 반드시 의료진과 상담하세요.
- 1단계는 **화면 복용 체크 & 기록** 앱이며, **OS 자동 알림(푸시)은 2단계 업데이트 예정**입니다.

## v6.0 (2027-01-02) — 푸시(FCM) 준비

- `package.json` 에 **`@capacitor/push-notifications`: `^8.1.4`** 를 추가했습니다. (npm registry `latest-8` = 8.1.4, `peerDependencies: @capacitor/core >= 8.0.0` — Capacitor 8.7.2 와 같은 8 계열)
- **`docs/FCM_ANDROID_SETUP_KO.md`**: Firebase 콘솔 Android 앱(`com.yakcheck.app`) 등록 → `google-services.json` → GitHub Secret `GOOGLE_SERVICES_JSON_BASE64` → 워크플로에서 그 Secret 을 읽는 스텝 → 토큰을 `window.YAK_NATIVE_FCM_TOKEN` 에 넣는 코드(채널 `yak_alerts`, `POST_NOTIFICATIONS`)를 순서대로 정리했습니다.
- ⚠️ `.github/workflows/build-android.yml` 은 아직 `GOOGLE_SERVICES_JSON_BASE64` 를 읽지 않습니다(권한 보호 파일이라 이번에 수정하지 않음). `google-services.json` 이 없어도 빌드는 지금처럼 성공하며, 푸시만 꺼진 상태입니다.
- `www/index.html`·`www/firebase-sync.js` 는 v6.0(약봉투 사진 OCR 입력 · 병원 PDF 저장 · 프리미엄 혜택 비교 · 3단계 연결 안내 · 연결 해제 · 서버 v2 함수)으로 갱신했습니다.
