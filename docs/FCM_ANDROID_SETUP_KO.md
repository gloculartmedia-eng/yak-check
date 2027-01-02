# 약드셨어요? Android 푸시(FCM) 준비 안내 — Capacitor 8 기준 (2027-01-02, v6.0)

> 이 문서는 **`google-services.json` 이 아직 없는 상태**에서, 나중에 Firebase 콘솔에서 내려받아
> GitHub Secret `GOOGLE_SERVICES_JSON_BASE64` 로 넣었을 때 **앱이 자동으로 푸시 토큰을 받아 등록**하도록
> 무엇을 어디에 넣어야 하는지 정리한 안내입니다.
>
> ⚠️ 정직한 범위: 이 작업 환경에는 Android SDK·실기기가 없어 **네이티브 컴파일과 실기기 FCM 수신은 검증하지 못했습니다.**
> 아래 Java/Kotlin·Gradle·JS 조각은 Capacitor 8 공식 플러그인 구조를 기준으로 쓴 것이며, 실기기에서 처음 확인해야 합니다.

---

## 0. 지금 준비된 것 / 아직 안 된 것

| 항목 | 상태 |
|---|---|
| `package.json` — `@capacitor/push-notifications` | ✅ **`^8.1.4` 추가됨** (npm registry `latest-8` = 8.1.4, `peerDependencies: @capacitor/core >= 8.0.0` 확인. Capacitor 8.7.2와 같은 8 계열) |
| 앱의 토큰 훅 | ✅ `www/index.html` — `window.YAK_NATIVE_FCM_TOKEN` 에 토큰이 들어오면 `registerFcmToken(token, 'android')` 를 자동 호출 (v5.0부터 있음) |
| 서버 푸시 | ✅ 함수 `onDoseTaken`·`checkMissedDoses`·`reportDeviceHealth`·`checkDeviceHealth` 가 자녀 기기 토큰으로 FCM 발송. **알림 채널 ID `yak_alerts`** 사용 (`functions/index.js` 의 `ANDROID_CHANNEL_ID`) |
| Firebase 콘솔 Android 앱(`com.yakcheck.app`) + `google-services.json` | ❌ 아직 없음 — 아래 1장 |
| `.github/workflows/build-android.yml` 의 Secret 반영 | ❌ **워크플로가 아직 `GOOGLE_SERVICES_JSON_BASE64` 를 읽지 않습니다.** 이 파일은 이번 작업에서 **수정하지 않았습니다**(권한 보호 파일). 아래 3장의 스텝을 나중에 워크플로 담당자가 추가해야 합니다 |
| 네이티브 플러그인 호출 코드(권한 요청·register·채널 생성) | ❌ 앱은 단일 HTML(번들러 없음)이라, 토큰을 `window.YAK_NATIVE_FCM_TOKEN` 에 넣어 주는 코드가 아직 없습니다 — 아래 4장 |

---

## 1. Firebase 콘솔에서 Android 앱 등록 → `google-services.json`

1. Firebase 콘솔(프로젝트 **yak-check**) > 프로젝트 설정 > 내 앱 > **앱 추가(Android)**
2. Android 패키지 이름: **`com.yakcheck.app`** (capacitor.config.json 의 appId 와 같아야 함)
3. 앱 이름: `약드셨어요?` · SHA-1 은 지금은 비워도 됨(나중에 Google 로그인 등에만 필요. 푸시는 불필요)
4. **`google-services.json` 내려받기**
5. 이 파일은 **공개 저장소에 올리지 말고** GitHub Secret 에만 넣습니다.

> ⚠️ `google-services.json` 에는 나중에 SHA-1·클라이언트 ID 같은 식별자가 들어 있지만, 이 파일 자체는 앱에 박히는 공개 설정입니다. 그래도 저장소에는 올리지 않는 것이 원칙입니다(이 저장소는 Public).

---

## 2. `GOOGLE_SERVICES_JSON_BASE64` Secret 만들기 (Windows PowerShell)

```powershell
# 1) 파일을 Base64 한 줄로 바꾸기 (내려받은 파일 경로로 바꿔 주세요)
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\google-services.json"))
[IO.File]::WriteAllText("$HOME\Downloads\google-services.json.b64", $b64)
Get-Content "$HOME\Downloads\google-services.json.b64" | Set-Clipboard
```

- GitHub 저장소 `gloculartmedia-eng/yak-check` > Settings > Secrets and variables > Actions > **New repository secret**
  - Name: `GOOGLE_SERVICES_JSON_BASE64`
  - Secret: 방금 복사한 Base64 문자열 전체 붙여넣기
- 또는 `gh` CLI 로: `gh secret set GOOGLE_SERVICES_JSON_BASE64 -R gloculartmedia-eng/yak-check < "$HOME\Downloads\google-services.json.b64"`

---

## 3. 워크플로에 넣어야 할 부분 (`.github/workflows/build-android.yml` — 나중에 담당자가 추가)

현재 워크플로에는 이 Secret 을 읽는 곳이 없습니다. **"8) 웹 자산 동기화(`npx cap sync android`)" 앞에** 아래 스텝을 하나 넣으면 됩니다.
Secret 이 비어 있으면 아무 일도 하지 않으므로, 지금처럼 `google-services.json` 이 없어도 빌드는 그대로 성공합니다.

```yaml
      - name: 7-9) (Secret 이 있을 때만) google-services.json 배치
        env:
          GOOGLE_SERVICES_JSON_BASE64: ${{ secrets.GOOGLE_SERVICES_JSON_BASE64 }}
        run: |
          if [ -n "$GOOGLE_SERVICES_JSON_BASE64" ]; then
            echo "$GOOGLE_SERVICES_JSON_BASE64" | base64 -d > android/app/google-services.json
            echo "✅ android/app/google-services.json 배치 완료"
            # google-services 플러그인이 app/build.gradle 에 없으면 추가 (Capacitor 플러그인이 자동 적용하지 않는 경우 대비)
            if ! grep -q "com.google.gms.google-services" android/build.gradle; then
              sed -i "s#classpath 'com.android.tools.build:gradle#[classpath 'com.google.gms:google-services:4.4.4',\\n        classpath 'com.android.tools.build:gradle#" android/build.gradle
            fi
            if ! grep -q "com.google.gms.google-services" android/app/build.gradle; then
              printf "\napply plugin: 'com.google.gms.google-services'\n" >> android/app/build.gradle
            fi
          else
            echo "ℹ️ GOOGLE_SERVICES_JSON_BASE64 Secret 이 없어 google-services.json 없이 빌드합니다(푸시 비활성)."
          fi
```

- `npx cap sync android` 가 끝나면 `android/app/google-services.json` 이 프로젝트에 들어가고, Gradle 이 Firebase 설정을 읽습니다.
- 워크플로 파일은 **권한 보호 파일**이라 이 작업에서는 수정하지 않았습니다. 등록 권한이 있는 사람이 위 스텝만 추가하세요.
- 빌드 후 APK 에 `POST_NOTIFICATIONS` 권한이 들어갔는지 확인: `aapt2 dump permissions <apk>` (워크플로의 9-1 스텝 근처에 추가 가능)

---

## 4. 앱에서 푸시 토큰을 받아 `YAK_NATIVE_FCM_TOKEN` 에 넣기 (Capacitor 8)

앱(`www/index.html`)은 번들러 없는 단일 HTML이라 npm 플러그인을 `import` 할 수 없습니다.
Capacitor 8 은 `Capacitor.registerPlugin('PushNotifications')` 로 네이티브 플러그인을 부를 수 있습니다(공식 문서의 "Using Capacitor plugins in vanilla JS" 방식).
아래 코드를 `www/index.html` 의 메인 스크립트에 (또는 별도 `www/native-push.js` 로 빼서 `<script src="native-push.js">` 로) 넣으면 됩니다.
**아직 넣지 않은 이유**: `google-services.json` 없이 코드를 넣어도 Android 13+ 에서 권한 요청·register 가 실패하며, 워크플로도 아직 Secret 을 읽지 않기 때문입니다.

```js
/* Capacitor 8 네이티브(Android)에서만 동작. 웹·미니앱에서는 아무 일도 하지 않음. */
(function () {
  var Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) return;
  if (Cap.getPlatform && Cap.getPlatform() !== 'android') return;
  if (typeof Cap.registerPlugin !== 'function') return;

  var PushNotifications;
  try { PushNotifications = Cap.registerPlugin('PushNotifications'); } catch (e) { return; }
  if (!PushNotifications) return;

  function setup() {
    // 1) 알림 채널 — 서버(functions/index.js ANDROID_CHANNEL_ID)와 같은 'yak_alerts'
    //    importance 5 = HIGH(헤드업). 화면이 꺼져 있어도 소리·진동.
    PushNotifications.createChannel({
      id: 'yak_alerts',
      name: '약 복용 알림',
      description: '부모님 약 복용·놓침·기기 점검 알림',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true
    }).catch(function () {});

    // 2) Android 13+ 알림 권한 요청 (POST_NOTIFICATIONS)
    PushNotifications.requestPermissions().then(function (res) {
      if (res && res.receive === 'granted') return PushNotifications.register();
    }).catch(function () {});

    // 3) 등록 성공 → 앱이 이미 알고 있는 훅에 토큰을 넣는다
    //    index.html 의 YakSync.boot() 가 window.YAK_NATIVE_FCM_TOKEN 을 보고 registerFcmToken(token,'android') 를 호출한다.
    PushNotifications.addListener('registration', function (token) {
      if (token && token.value) {
        window.YAK_NATIVE_FCM_TOKEN = token.value;
        try { window.dispatchEvent(new CustomEvent('yak-fcm-token', { detail: token.value })); } catch (e) {}
      }
    });
    PushNotifications.addListener('registrationError', function (err) { console.log('FCM registration error', err); });
    PushNotifications.addListener('pushNotificationReceived', function () { /* 앱이 켜져 있을 때 수신 */ });
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') setup();
  else document.addEventListener('DOMContentLoaded', setup);
})();
```

- **토큰이 처음 등록된 뒤에** 가족 연결이 이뤄지면, 토큰을 `window.YAK_NATIVE_FCM_TOKEN` 에 남겨 두는 것만으로는 자동 재등록이 안 될 수 있습니다.
  그때는 앱 콘솔에서 `YakFirebaseSync.registerFcmToken(window.YAK_NATIVE_FCM_TOKEN, 'android')` 를 한 번 실행하거나, 가족 연결 직후 `YakSync` 가 토큰을 다시 등록하도록 작은 수정(연결 성공 콜백에서 `if (window.YAK_NATIVE_FCM_TOKEN) b.registerFcmToken(...)`)이 필요합니다.
- `registration` 이벤트는 앱을 열 때마다 다시 올 수 있습니다. 서버(`registerFcmToken`)는 같은 토큰을 맨 앞으로 올리고 최대 5개만 유지합니다.
- iOS 는 이번 범위가 아닙니다.

---

## 5. Android 13+ · 제조사 절전에서 확인할 것

- [ ] Android 13(API 33) 이상: 첫 실행 때 알림 권한 팝업이 뜨는지 (`POST_NOTIFICATIONS`)
- [ ] 알림 채널 `yak_alerts` 가 설정 > 앱 > 약드셨어요? > 알림 에서 보이는지
- [ ] 한국 제조사(삼성 등) 배터리 최적화: 설정 > 배터리 > 백그라운드 사용 제한에서 "사용 안 함"으로 두면 놓침 알림이 안정적 (앱의 "2단계 자동 알림 준비 점검" 체크리스트와 같은 항목)
- [ ] 무음 모드에서도 소리가 나는지(서버가 channelId `yak_alerts` 로 발송). 안 되면 채널 설정에서 "무음 모드에서도 알림" 또는 방해금지 예외
- [ ] 실기기 2대(어르신·자녀)로: 복용 완료 푸시 / 놓침 1회 푸시 / 기기 상태 점검 푸시 수신
- [ ] `firebase-admin` 의 `sendEachForMulticast` 응답에서 `messaging/registration-token-not-registered` 가 나오면 서버가 자동으로 그 토큰을 정리합니다

---

## 6. 참고 파일

- 서버 채널 ID·발송 코드: 이 zip 밖 `functions/index.js` 의 `ANDROID_CHANNEL_ID = 'yak_alerts'`, `sendToChildren()`
- 앱 토큰 훅: `www/index.html` 의 `YakSync.boot()` — `if (window.YAK_NATIVE_FCM_TOKEN) quiet(b.registerFcmToken(window.YAK_NATIVE_FCM_TOKEN, 'android'));`
- 기존 Capacitor 7 기준 메모(참고용, 버전이 다름): `client/capacitor-native-notes.md` — Capacitor 8 에서는 이 문서를 우선하세요.
- 두 기기 모두 정상 연결된 뒤의 **서버 기록 삭제 요청**: gloculartmedia@naver.com
