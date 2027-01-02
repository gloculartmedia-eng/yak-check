/*!
 * 약드셨어요? — 2단계 Firebase 동기화 어댑터 (client/firebase-sync.js) · v2 (2027-01-02)
 * ============================================================================
 * v2에서 더한 것: ocrMedication(imageBase64, mimeType) — 약봉투 사진 → 약 추가 초안,
 *                leaveFamily() — 서버 구성원 문서 삭제(가족 연결 해제).
 *                (v1의 모든 메서드·설정값·FIREBASE_CONFIG 는 그대로 유지)
 * 1단계의 localStorage(yak_* 키)는 그대로 두고, 그 "옆에서" Firebase 와 동기화하는
 * 얇은 어댑터입니다. 인터넷이 없거나 Firebase 설정이 비어 있으면 아무 일도 하지 않고
 * 1단계처럼 기기 안에서만 동작합니다(오프라인 우선).
 *
 * ── 준비물 (index.html 에서 이 파일보다 먼저 로드) ──────────────────────────
 *   <script src="vendor/firebase/firebase-app-compat.js"></script>
 *   <script src="vendor/firebase/firebase-auth-compat.js"></script>
 *   <script src="vendor/firebase/firebase-firestore-compat.js"></script>
 *   <script src="vendor/firebase/firebase-functions-compat.js"></script>
 *   <!-- (선택) 웹에서 FCM 토큰을 직접 받을 때만: firebase-messaging-compat.js -->
 *   <script src="firebase-sync.js"></script>
 *
 *   ※ 위 vendor 파일들은 https://www.gstatic.com/firebasejs/13.5.1/ 에서 내려받아
 *     www/vendor/firebase/ 에 넣으세요. 앱이 오프라인에서도 뜨도록 CDN 대신 로컬 파일을 씁니다.
 *
 * ── 설정 ─────────────────────────────────────────────────────────────────
 *   [배포 준비본] 아래 FIREBASE_CONFIG 에는 yak-check 프로젝트의 웹 앱 설정값이
 *   미리 채워져 있습니다. apiKey 는 "비밀번호"가 아니며(웹 앱에 공개되는 식별자),
 *   실제 보안은 firestore.rules 와 Firebase Auth 가 담당합니다.
 *   ※ apiKey 는 콘솔 화면 사진에서 읽어 적은 값입니다. 콘솔 > 프로젝트 설정 >
 *     내 앱 > 웹 앱 > SDK 설정의 apiKey 와 한 번 육안 대조해 주세요
 *     (DEPLOY_WINDOWS_KO.md 3장).
 *
 * ── 가장 짧은 사용 예 ─────────────────────────────────────────────────────
 *   YakFirebaseSync.init().then(function (st) {
 *     if (!st.familyId) {
 *       // 자녀: 가족 만들기 → 초대 코드 만들기
 *       return YakFirebaseSync.createFamily({ name: '우리 가족', role: 'child', displayName: '자녀' })
 *         .then(function () { return YakFirebaseSync.generateInviteCode({ role: 'senior' }); })
 *         .then(function (r) { showCode(r.code); });   // 6자리 코드를 어르신께 알려 드림
 *     }
 *   });
 *   // 어르신 기기: YakFirebaseSync.joinFamily('482913', { displayName: '어머니' })
 *   // 어르신이 약을 드시면: YakFirebaseSync.pushDoseLog({ date, medId, medName, slot,
 *   //   scheduledTime: med.time, status: 'taken', takenTime: '08:12', takenAtMs: Date.now() });
 *
 * 이 파일의 모든 함수는 Promise 를 돌려주며, 실패해도 1단계 UI 를 막지 않도록
 * 호출부에서 .catch(function(){}) 로 조용히 넘기는 것을 권장합니다.
 * ============================================================================
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.YakFirebaseSync = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  /* ---------------------------------------------------------------------- */
  /* 1. 설정 — yak-check 프로젝트 웹 앱 실값 (배포 준비본, 2027-01-02)          */
  /* ---------------------------------------------------------------------- */

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyB03_gtr561IFp3POVY8E3dMXk7QPrwGmk',
    authDomain: 'yak-check.firebaseapp.com',
    projectId: 'yak-check',
    storageBucket: 'yak-check.firebasestorage.app',
    messagingSenderId: '343500760443',
    appId: '1:343500760443:web:a07da73bb6da08014b09de'
  };

  var FUNCTIONS_REGION = 'asia-northeast3';   // 함수(서울)와 같아야 함
  var CACHE_PREFIX = 'yak_fb_';                // localStorage 캐시 키 접두사 (1단계 yak_* 와 겹치지 않음)
  var MAX_FCM_TOKENS = 5;
  var DEFAULT_GRACE_MINUTES = 30;
  var KST_OFFSET_MS = 9 * 60 * 60 * 1000;      // 한국은 서머타임 없음

  var config = Object.assign({}, FIREBASE_CONFIG);

  var state = {
    sdkOverride: null,     // 테스트/번들 환경에서 firebase compat 객체를 직접 주입할 때
    initPromise: null,
    uid: null,
    familyId: null,
    role: null,
    displayName: null,
    graceMinutes: DEFAULT_GRACE_MINUTES,
    seniorLabel: '어머니',
    unsubs: []
  };

  /* ---------------------------------------------------------------------- */
  /* 2. 작은 도우미                                                          */
  /* ---------------------------------------------------------------------- */

  function makeErr(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }

  function isConfigured() {
    var keys = ['apiKey', 'authDomain', 'projectId', 'appId'];
    for (var i = 0; i < keys.length; i++) {
      var v = config[keys[i]];
      if (typeof v !== 'string' || !v || v.indexOf('REPLACE_ME') === 0) return false;
    }
    return true;
  }

  function sdk() {
    var fb = state.sdkOverride || root.firebase;
    if (!fb || typeof fb.initializeApp !== 'function') {
      throw makeErr('sdk-missing', 'Firebase SDK(firebase-app-compat.js 등)를 먼저 불러 주세요.');
    }
    return fb;
  }

  function lsGet(key) {
    try { return root.localStorage ? root.localStorage.getItem(CACHE_PREFIX + key) : null; } catch (e) { return null; }
  }
  function lsSet(key, value) {
    try { if (root.localStorage) root.localStorage.setItem(CACHE_PREFIX + key, String(value)); } catch (e) {}
  }
  function lsRemove(key) {
    try { if (root.localStorage) root.localStorage.removeItem(CACHE_PREFIX + key); } catch (e) {}
  }

  function kstDateKey(ms) {
    return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
  }
  function kstHm(ms) {
    return new Date(ms + KST_OFFSET_MS).toISOString().slice(11, 16);
  }
  function kstMillis(dateKey, hm) {
    var dp = String(dateKey || '').split('-').map(Number);
    var tp = String(hm || '00:00').split(':').map(Number);
    if (!dp[0] || !dp[1] || !dp[2]) return 0;
    return Date.UTC(dp[0], dp[1] - 1, dp[2], tp[0] || 0, tp[1] || 0, 0) - KST_OFFSET_MS;
  }
  function validDateKey(v) {
    if (typeof v !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)) return false;
    var dp = v.split('-').map(Number);
    var d = new Date(Date.UTC(dp[0], dp[1] - 1, dp[2]));
    return d.getUTCFullYear() === dp[0] && d.getUTCMonth() === dp[1] - 1 && d.getUTCDate() === dp[2];
  }
  function normalizeHM(v, fallback) {
    var m = /^([0-9]{1,2}):([0-5][0-9])$/.exec(String(v == null ? '' : v).trim());
    if (!m) return fallback || '08:00';
    var h = Number(m[1]);
    if (h < 0 || h > 23) return fallback || '08:00';
    return (h < 10 ? '0' + h : String(h)) + ':' + m[2];
  }
  function clip(v, max) {
    var s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, max) : s;
  }
  function clampInt(v, min, max, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }
  function numberOrNull(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? Math.round(n) : null;
  }
  function oneOf(v, allowed, fallback) {
    return allowed.indexOf(v) >= 0 ? v : fallback;
  }
  function doseDocId(date, medId) {
    return date + '__' + String(medId).replace(/\//g, '_');
  }

  function applyMember(member, familyId) {
    state.familyId = familyId;
    state.role = member.role === 'senior' ? 'senior' : 'child';
    state.displayName = clip(member.displayName || '', 20);
    lsSet('family_id', familyId);
    lsSet('role', state.role);
    lsSet('display_name', state.displayName);
  }

  function clearFamilyCache() {
    state.familyId = null;
    state.role = null;
    state.displayName = null;
    lsRemove('family_id');
    lsRemove('role');
    lsRemove('display_name');
  }

  function snapshot() {
    return {
      configured: isConfigured(),
      ready: !!state.initPromise,
      uid: state.uid,
      familyId: state.familyId,
      role: state.role,
      displayName: state.displayName,
      graceMinutes: state.graceMinutes,
      seniorLabel: state.seniorLabel,
      linked: !!state.familyId
    };
  }

  /* ---------------------------------------------------------------------- */
  /* 3. 초기화 — 익명 로그인 + 오프라인 캐시 + 가족 연결 복원                 */
  /* ---------------------------------------------------------------------- */

  function ensureAuth(auth) {
    if (auth.currentUser) return Promise.resolve(auth.currentUser);
    return new Promise(function (resolve, reject) {
      var settled = false;
      var unsub = null;

      function finish(user) {
        if (settled) return;
        settled = true;
        if (typeof unsub === 'function') { try { unsub(); } catch (e) {} }
        if (user) { resolve(user); return; }

        Promise.resolve(auth.signInAnonymously()).then(function (cred) {
          var u = cred && cred.user ? cred.user : (auth.currentUser || null);
          if (!u || !u.uid) { reject(makeErr('auth-failed', '익명 로그인에 실패했어요. 잠시 뒤 다시 시도해 주세요.')); return; }
          resolve(u);
        }, function (err) {
          reject(makeErr('auth-failed', (err && err.message) || '익명 로그인에 실패했어요.'));
        });
      }

      if (typeof auth.onAuthStateChanged === 'function') {
        unsub = auth.onAuthStateChanged(
          function (user) { finish(user); },
          function (err) { if (!settled) { settled = true; reject(err); } }
        );
      } else {
        finish(null);
      }
    });
  }

  function loadMembership(familyId) {
    var db = sdk().firestore();
    var familyRef = db.collection('families').doc(familyId);
    var memberRef = familyRef.collection('members').doc(state.uid);

    return memberRef.get().then(function (snap) {
      if (!snap.exists) { clearFamilyCache(); return false; }
      applyMember(snap.data() || {}, familyId);

      // 가족 설정(호칭·유예 시간)도 함께 읽어 둔다. 실패해도 계속 진행.
      return familyRef.get().then(function (famSnap) {
        if (famSnap.exists) {
          var fam = famSnap.data() || {};
          state.graceMinutes = clampInt(fam.graceMinutes, 5, 180, DEFAULT_GRACE_MINUTES);
          if (typeof fam.seniorLabel === 'string' && fam.seniorLabel.trim()) state.seniorLabel = clip(fam.seniorLabel, 12);
        }
        return true;
      }, function () { return true; });
    }).catch(function () {
      // 오프라인이거나 캐시가 비어 있을 때: 예전에 저장해 둔 연결 정보가 있으면 그대로 이어 쓴다.
      var cachedRole = lsGet('role');
      if (cachedRole === 'senior' || cachedRole === 'child') {
        state.familyId = familyId;
        state.role = cachedRole;
        state.displayName = lsGet('display_name') || '';
        return true;
      }
      clearFamilyCache();
      return false;
    });
  }

  /**
   * Firebase 초기화 + 익명 로그인. 앱을 열 때 한 번 부르면 됩니다.
   * @param {{config?: Object, sdk?: Object}} [options]  (선택: 런타임에 설정 주입)
   * @returns {Promise<Object>} 현재 상태 스냅샷
   */
  function init(options) {
    options = options || {};
    if (options.config) Object.assign(config, options.config);
    if (options.sdk) state.sdkOverride = options.sdk;
    if (state.initPromise) return state.initPromise;

    state.initPromise = new Promise(function (resolve, reject) {
      if (!isConfigured()) {
        reject(makeErr('not-configured', 'FIREBASE_CONFIG 의 REPLACE_ME_* 값을 실제 Firebase 설정으로 바꿔 주세요.'));
        return;
      }
      var fb;
      try { fb = sdk(); } catch (e) { reject(e); return; }

      try {
        if (!fb.apps || fb.apps.length === 0) fb.initializeApp(config);
      } catch (e) { reject(e); return; }

      var auth = fb.auth();
      var db = fb.firestore();

      // 오프라인 우선: Firestore 로컬 캐시(IndexedDB)를 켠다. 이미 켜져 있으면 조용히 넘어간다.
      try {
        if (typeof db.enablePersistence === 'function') {
          var p = db.enablePersistence({ synchronizeTabs: true });
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      } catch (e2) {}

      ensureAuth(auth).then(function (user) {
        state.uid = user.uid;
        lsSet('uid', user.uid);
        var cachedFamily = lsGet('family_id');
        if (!cachedFamily) return snapshot();
        return loadMembership(cachedFamily).then(function () { return snapshot(); });
      }).then(function (snap) {
        resolve(snap);
      }, function (err) {
        state.initPromise = null;   // 실패하면 다음에 다시 시도할 수 있게
        reject(err);
      });
    });

    return state.initPromise;
  }

  function ready() {
    if (!state.initPromise) {
      return Promise.reject(makeErr('not-initialized', '먼저 YakFirebaseSync.init() 을 불러 주세요.'));
    }
    return state.initPromise.then(function () {
      if (!state.uid) throw makeErr('not-initialized', '로그인 준비가 되지 않았어요.');
      return state;
    });
  }

  /** 원격 함수(callable) 호출 공통 처리 */
  function callFn(name, payload) {
    var fb = sdk();
    var fns = null;
    try {
      if (typeof fb.app === 'function') {
        var app = fb.app();
        if (app && typeof app.functions === 'function') fns = app.functions(FUNCTIONS_REGION);
      }
    } catch (e) {}
    if (!fns && typeof fb.functions === 'function') {
      try { fns = fb.functions(FUNCTIONS_REGION); } catch (e2) {}
    }
    if (!fns || typeof fns.httpsCallable !== 'function') {
      throw makeErr('sdk-missing', 'firebase-functions-compat.js 가 필요해요.');
    }
    var callable = fns.httpsCallable(name);
    return Promise.resolve(callable(payload)).then(function (res) {
      return res && res.data !== undefined ? res.data : res;
    }, function (err) {
      var raw = (err && err.code) ? String(err.code) : '';
      var code = raw.indexOf('functions/') === 0 ? raw.slice('functions/'.length) : (raw || 'call-failed');
      var e = makeErr(code, (err && err.message) || '요청을 처리하지 못했어요.');
      if (err && err.details !== undefined) e.details = err.details;   // v2: child-limit 등 서버 reason 전달
      throw e;
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 4. 가족 만들기 · 초대 코드 · 참여                                       */
  /* ---------------------------------------------------------------------- */

  /**
   * 새 가족을 만들고 나를 첫 구성원으로 등록한다.
   * (families/{familyId} 문서 → families/{familyId}/members/{uid} 문서 순서로 2번 씀)
   * @param {{name?: string, seniorLabel?: string, role?: 'child'|'senior',
   *          displayName?: string, graceMinutes?: number}} [opts]
   * @returns {Promise<{familyId: string, role: string}>}
   */
  function createFamily(opts) {
    opts = opts || {};
    return ready().then(function () {
      var fb = sdk();
      var db = fb.firestore();
      var FieldValue = fb.firestore.FieldValue;
      var famRef = db.collection('families').doc();
      var familyId = famRef.id;
      var role = opts.role === 'senior' ? 'senior' : 'child';
      var displayName = clip(opts.displayName || (role === 'senior' ? '어머니' : '자녀'), 20) || (role === 'senior' ? '어머니' : '자녀');
      var seniorLabel = clip(opts.seniorLabel || (role === 'senior' ? displayName : '어머니'), 12) || '어머니';

      var familyDoc = {
        name: clip(opts.name || '우리 가족', 40) || '우리 가족',
        seniorLabel: seniorLabel,
        createdBy: state.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        graceMinutes: clampInt(opts.graceMinutes, 5, 180, DEFAULT_GRACE_MINUTES),
        timezone: 'Asia/Seoul',
        theme: 'sky',
        settings: { notifyOnTaken: true, missedAlertEnabled: true }
      };
      var memberDoc = {
        uid: state.uid,
        role: role,
        displayName: displayName,
        joinedAt: FieldValue.serverTimestamp(),
        fcmTokens: [],
        notificationsEnabled: false
      };
      var memberRef = famRef.collection('members').doc(state.uid);

      return famRef.set(familyDoc).then(function () {
        return memberRef.set(memberDoc);
      }).then(function () {
        applyMember(memberDoc, familyId);
        state.graceMinutes = familyDoc.graceMinutes;
        state.seniorLabel = seniorLabel;
        return { familyId: familyId, role: role };
      }, function (err) {
        throw makeErr((err && err.code) || 'create-failed', (err && err.message) || '가족을 만들지 못했어요.');
      });
    });
  }

  /**
   * 6자리 숫자 초대 코드를 만든다 (24시간 유효, 1회용).
   * @param {{familyId?: string, role?: 'child'|'senior'}} [opts]  role 기본값 'child'
   * @returns {Promise<{code: string, role: string, familyId: string, expiresAt: number}>}
   */
  function generateInviteCode(opts) {
    opts = opts || {};
    return ready().then(function () {
      var familyId = opts.familyId || state.familyId;
      if (!familyId) throw makeErr('no-family', '먼저 가족을 만들거나 초대 코드로 참여해 주세요.');
      return callFn('createInviteCode', {
        familyId: familyId,
        role: opts.role === 'senior' ? 'senior' : 'child'
      }).then(function (res) {
        return {
          code: String(res && res.code ? res.code : ''),
          role: res && res.role ? res.role : 'child',
          familyId: res && res.familyId ? res.familyId : familyId,
          expiresAt: res && res.expiresAt ? res.expiresAt : 0
        };
      });
    });
  }

  /**
   * 초대 코드로 가족에 참여한다.
   * @param {string} code  6자리 숫자(하이픈·공백은 자동 제거)
   * @param {{displayName?: string}} [opts]
   * @returns {Promise<{familyId: string, role: string, displayName: string, familyName: string, alreadyMember: boolean}>}
   */
  function joinFamily(code, opts) {
    opts = opts || {};
    var digits = String(code == null ? '' : code).replace(/[^0-9]/g, '');
    return ready().then(function () {
      if (!/^[0-9]{6}$/.test(digits)) throw makeErr('invalid-argument', '6자리 숫자 초대 코드를 입력해 주세요.');
      return callFn('joinFamilyByCode', {
        code: digits,
        displayName: clip(opts.displayName || '', 20)
      }).then(function (res) {
        var familyId = String(res && res.familyId ? res.familyId : '');
        if (!familyId) throw makeErr('join-failed', '초대 코드를 확인하지 못했어요.');
        applyMember({ role: res.role, displayName: res.displayName || opts.displayName || '' }, familyId);
        return {
          familyId: familyId,
          role: res.role === 'senior' ? 'senior' : 'child',
          displayName: state.displayName,
          familyName: String(res.familyName || ''),
          alreadyMember: !!res.alreadyMember
        };
      });
    });
  }

  /** 이 기기에서 가족 연결을 해제한다(로컬 캐시만 지움 — 서버 기록은 남음, 재참여 가능). */
  function leaveFamilyLocal() {
    unsubscribeAll();
    clearFamilyCache();
    return snapshot();
  }

  /**
   * 서버의 내 구성원 문서(members/{uid})를 지워 가족 연결을 해제한다(v2 · leaveFamily 함수).
   * 성공하면 로컬 캐시·구독도 정리한다. 실패(오프라인·함수 미배포 등)하면 오류를 그대로 던지므로,
   * 호출부에서 leaveFamilyLocal() 로 대체하고 "이 기기 연결만 해제됨"을 정직하게 안내하면 됩니다.
   * @returns {Promise<Object>} snapshot + { left, remainingMembers, familyDeleted }
   */
  function leaveFamily() {
    return ready().then(function () {
      if (!state.familyId) return Object.assign(snapshot(), { left: false, remainingMembers: null, familyDeleted: false });
      var familyId = state.familyId;
      return callFn('leaveFamily', { familyId: familyId }).then(function (res) {
        unsubscribeAll();
        clearFamilyCache();
        return Object.assign(snapshot(), {
          left: true,
          remainingMembers: res && typeof res.remainingMembers === 'number' ? res.remainingMembers : null,
          familyDeleted: !!(res && res.familyDeleted)
        });
      });
    });
  }

  /**
   * 약봉투·처방전 사진을 서버(ocrMedication)로 보내 약 추가 초안을 받는다(v2).
   * 사진은 저장되지 않으며, 돌아온 결과는 "초안"이므로 사용자가 확인·수정한 뒤 저장해야 합니다.
   * @param {string} imageBase64  data:image/...;base64, 접두사가 있어도 됩니다.
   * @param {string} [mimeType]   image/jpeg | image/png | image/webp
   * @returns {Promise<{ok: boolean, meds: Array<Object>, warnings: Array<string>, plan: string, remainingFree: number|null}>}
   */
  function ocrMedication(imageBase64, mimeType) {
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결을 마친 뒤 사진 인식을 사용할 수 있어요.');
      var raw = typeof imageBase64 === 'string' ? imageBase64.trim() : '';
      if (!raw) throw makeErr('invalid-argument', '사진이 비어 있어요.');
      var mime = String(mimeType || '').toLowerCase().trim();
      var dataPrefix = /^data:([^;,]+);base64,/i.exec(raw);
      if (dataPrefix) {
        if (!mime) mime = dataPrefix[1].toLowerCase();
        raw = raw.slice(dataPrefix[0].length);
      }
      if (mime === 'image/jpg') mime = 'image/jpeg';
      if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0) {
        mime = 'image/jpeg';
      }
      raw = raw.replace(/\s+/g, '');
      if (!raw) throw makeErr('invalid-argument', '사진이 비어 있어요.');
      return callFn('ocrMedication', { familyId: state.familyId, imageBase64: raw, mimeType: mime }).then(function (res) {
        var meds = (res && Array.isArray(res.meds)) ? res.meds : [];
        return {
          ok: !!(res && res.ok !== false),
          meds: meds,
          warnings: (res && Array.isArray(res.warnings)) ? res.warnings : [],
          plan: res && res.plan ? res.plan : 'free',
          remainingFree: (res && typeof res.remainingFree === 'number') ? res.remainingFree : null,
          model: res && res.model ? String(res.model) : ''
        };
      });
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 5. 복용 기록 — 오프라인에서도 안전한 "덮어쓰기 병합"                     */
  /* ---------------------------------------------------------------------- */

  /**
   * 복용 기록 1건을 서버에 반영한다. (Firestore 쓰기는 오프라인일 때 자동 대기됐다가 연결되면 전송)
   * 문서 ID: families/{familyId}/doseLogs/{date}__{medId}
   * @param {{date?: string, medId: string, medName?: string, slot?: string,
   *          scheduledTime?: string, status?: 'taken'|'pending',
   *          takenTime?: string, takenAtMs?: number}} entry
   * @returns {Promise<{date: string, medId: string, status: string}>}
   */
  function pushDoseLog(entry) {
    entry = entry || {};
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      var fb = sdk();
      var db = fb.firestore();
      var TS = fb.firestore.Timestamp;
      var medId = String(entry.medId == null ? '' : entry.medId).trim();
      if (!medId) throw makeErr('invalid-argument', '약 ID가 필요해요.');
      var nowMs = Date.now();
      var date = validDateKey(entry.date) ? entry.date : kstDateKey(nowMs);
      var scheduledTime = normalizeHM(entry.scheduledTime, '08:00');
      var scheduledMs = kstMillis(date, scheduledTime);
      var grace = clampInt(state.graceMinutes, 5, 180, DEFAULT_GRACE_MINUTES);

      var doc = {
        familyId: state.familyId,
        date: date,
        medId: medId,
        medName: clip(entry.medName || '약', 40) || '약',
        slot: clip(entry.slot || '', 12),
        scheduledTime: scheduledTime,
        scheduledAt: TS.fromMillis(scheduledMs),
        graceUntil: TS.fromMillis(scheduledMs + grace * 60000),
        updatedAt: TS.fromMillis(nowMs)
      };

      if (entry.status === 'taken') {
        doc.status = 'taken';
        doc.takenTime = normalizeHM(entry.takenTime, kstHm(nowMs));
        doc.takenAt = TS.fromMillis(typeof entry.takenAtMs === 'number' ? entry.takenAtMs : nowMs);
        doc.takenBy = state.uid;
      } else {
        doc.status = 'pending';     // 되돌리기(undo) 포함
        doc.takenTime = null;
        doc.takenAt = null;
        doc.takenBy = null;
      }

      var ref = db.collection('families').doc(state.familyId).collection('doseLogs').doc(doseDocId(date, medId));
      return ref.set(doc, { merge: true }).then(function () {
        return { date: date, medId: medId, status: doc.status };
      });
    });
  }

  /**
   * 오늘의 약 일정을 doseLogs 에 반영한다. **어르신(복용자) 기기에서만** 호출하세요.
   * (자녀 기기에는 오늘의 복용 여부(takenMap)가 없으므로 부르면 안 됩니다.)
   *  - takenMap: 1단계 localStorage 의 오늘 기록 객체 { medId: "08:12" }
   *  - 하루에 한 번(날짜가 바뀌었을 때) + 약 목록을 고친 뒤에만 부르면 충분합니다.
   * @param {Array<Object>} meds  [{id, name, slot, time}]
   * @param {{date?: string, takenMap?: Object}} [opts]
   * @returns {Promise<Array<Object>>}
   */
  function syncTodaySchedule(meds, opts) {
    opts = opts || {};
    var list = Array.isArray(meds) ? meds : [];
    var takenMap = opts.takenMap || {};
    var nowMs = Date.now();
    var date = validDateKey(opts.date) ? opts.date : kstDateKey(nowMs);
    var jobs = list.map(function (med) {
      if (!med || !med.id) return Promise.resolve(null);
      var takenTime = takenMap[med.id];
      var entry = {
        date: date,
        medId: med.id,
        medName: med.name,
        slot: med.slot,
        scheduledTime: med.time,
        status: takenTime ? 'taken' : 'pending'
      };
      if (takenTime) {
        entry.takenTime = takenTime;
        // 1단계 기록은 "HH:MM" 문자열만 있으므로 오늘 날짜의 그 시각으로 계산
        entry.takenAtMs = kstMillis(date, normalizeHM(takenTime, '08:00'));
      }
      return pushDoseLog(entry).catch(function () { return null; });
    });
    return Promise.all(jobs);
  }

  /* ---------------------------------------------------------------------- */
  /* 6. 약 · 건강 수치 · 가족 설정                                            */
  /* ---------------------------------------------------------------------- */

  /** 약 1건 저장(merge). 자녀(role==='child')만 서버 규칙상 쓸 수 있다. */
  function saveMed(med, order) {
    med = med || {};
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      var medId = String(med.id == null ? '' : med.id).trim();
      if (!medId) throw makeErr('invalid-argument', '약 ID가 필요해요.');
      var fb = sdk();
      var db = fb.firestore();
      var nowMs = Date.now();
      var doc = {
        id: medId,
        name: clip(med.name || '약', 40) || '약',
        slot: clip(med.slot || '', 12),
        time: normalizeHM(med.time, '08:00'),
        timing: clip(med.timing || '', 20),
        stockDays: numberOrNull(med.stockDays),
        stockDate: validDateKey(med.stockDate) ? med.stockDate : kstDateKey(nowMs),
        active: med.active !== false,
        order: typeof order === 'number' ? order : (typeof med.order === 'number' ? med.order : 0),
        updatedAt: fb.firestore.Timestamp.fromMillis(nowMs)
      };
      return db.collection('families').doc(state.familyId).collection('meds').doc(medId).set(doc, { merge: true });
    });
  }

  /** 약 1건 삭제(자녀만). */
  function deleteMed(medId) {
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      var id = String(medId == null ? '' : medId).trim();
      if (!id) throw makeErr('invalid-argument', '약 ID가 필요해요.');
      return sdk().firestore().collection('families').doc(state.familyId).collection('meds').doc(id).delete();
    });
  }

  /** 가족 설정 일부 변경: { name?, seniorLabel?, theme?, graceMinutes?, settings? } */
  function setFamilyMeta(patch) {
    patch = patch || {};
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      var fb = sdk();
      var db = fb.firestore();
      var update = { updatedAt: fb.firestore.FieldValue.serverTimestamp() };
      if (typeof patch.name === 'string') update.name = clip(patch.name, 40);
      if (typeof patch.seniorLabel === 'string') update.seniorLabel = clip(patch.seniorLabel, 12);
      if (patch.theme === 'sky' || patch.theme === 'peach' || patch.theme === 'lavender' || patch.theme === 'rose') update.theme = patch.theme;
      if (patch.graceMinutes !== undefined) update.graceMinutes = clampInt(patch.graceMinutes, 5, 180, DEFAULT_GRACE_MINUTES);
      if (patch.settings && typeof patch.settings === 'object') {
        var next = Object.assign({ notifyOnTaken: true, missedAlertEnabled: true }, patch.settings);
        update.settings = {
          notifyOnTaken: next.notifyOnTaken !== false,
          missedAlertEnabled: next.missedAlertEnabled !== false
        };
      }
      var ref = db.collection('families').doc(state.familyId);
      return ref.update(update).then(function () {
        if (update.graceMinutes !== undefined) state.graceMinutes = update.graceMinutes;
        if (update.seniorLabel !== undefined) state.seniorLabel = update.seniorLabel;
        return snapshot();
      });
    });
  }

  /** 혈압·혈당 기록 1건 저장. { id?, date, sys?, dia?, sugar?, atMs? } */
  function pushVital(vital) {
    vital = vital || {};
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      var fb = sdk();
      var db = fb.firestore();
      var nowMs = Date.now();
      var vitalId = clip(vital.id || ('v' + nowMs.toString(36) + Math.floor(Math.random() * 900 + 100)), 64);
      var sys = numberOrNull(vital.sys);
      var dia = numberOrNull(vital.dia);
      var sugar = numberOrNull(vital.sugar);
      if ((sys === null) !== (dia === null)) throw makeErr('invalid-argument', '혈압은 수축기와 이완기를 함께 적어 주세요.');
      if (sys === null && sugar === null) throw makeErr('invalid-argument', '혈압이나 공복 혈당을 하나 이상 입력해 주세요.');

      var doc = {
        id: vitalId,
        date: validDateKey(vital.date) ? vital.date : kstDateKey(nowMs),
        sys: sys,
        dia: dia,
        sugar: sugar,
        at: fb.firestore.Timestamp.fromMillis(typeof vital.atMs === 'number' ? vital.atMs : nowMs),
        createdBy: state.uid,
        updatedAt: fb.firestore.Timestamp.fromMillis(nowMs)
      };
      return db.collection('families').doc(state.familyId).collection('vitals').doc(vitalId).set(doc, { merge: true }).then(function () {
        return { id: vitalId };
      });
    });
  }

  /** 혈압·혈당 기록 1건 삭제 */
  function deleteVital(vitalId) {
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      var id = String(vitalId == null ? '' : vitalId).trim();
      if (!id) throw makeErr('invalid-argument', '기록 ID가 필요해요.');
      return sdk().firestore().collection('families').doc(state.familyId).collection('vitals').doc(id).delete();
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 7. 푸시 토큰 등록 · 기기 상태 보고(하트비트)                             */
  /* ---------------------------------------------------------------------- */

  /**
   * FCM 푸시 토큰을 내 구성원 문서(fcmTokens)에 등록한다. (최대 5개, 같은 토큰은 맨 앞으로)
   * 네이티브 앱에서는 @capacitor/push-notifications 의 'registration' 이벤트로 받은 토큰을,
   * 웹에서는 firebase-messaging 의 getToken() 결과를 넘기면 됩니다.
   * @param {string} token
   * @param {'android'|'ios'|'web'} [platform]
   */
  function registerFcmToken(token, platform) {
    var t = String(token == null ? '' : token).trim();
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      if (!t || t.length > 4096) throw makeErr('invalid-argument', 'FCM 토큰이 올바르지 않아요.');
      var db = sdk().firestore();
      var ref = db.collection('families').doc(state.familyId).collection('members').doc(state.uid);
      return ref.get().then(function (snap) {
        if (!snap.exists) throw makeErr('not-found', '구성원 정보를 찾을 수 없어요.');
        var d = snap.data() || {};
        var list = Array.isArray(d.fcmTokens) ? d.fcmTokens.slice() : [];
        var next = list.filter(function (item) { return item && item.token !== t; });
        next.unshift({ token: t, platform: oneOf(platform, ['android', 'ios', 'web', 'unknown'], 'unknown'), updatedAt: Date.now() });
        next = next.slice(0, MAX_FCM_TOKENS);
        return ref.update({ fcmTokens: next, notificationsEnabled: true });
      });
    });
  }

  /**
   * 기기 상태 보고(하트비트). 어르신 폰은 앱을 열 때마다, 자녀 폰은 가끔 부르면 됩니다.
   * 어르신 폰이 나쁜 상태(알림 권한 꺼짐 / 배터리 최적화 켜짐 / 무음)이면 자녀에게 즉시 알림이 갑니다.
   * 오프라인 등으로 실패해도 앱을 막지 않도록 { ok:false, error } 를 돌려줍니다(throw 하지 않음).
   * @param {{batteryOptimizationIgnored?: boolean|null, notificationPermission?: string,
   *          ringerMode?: string, batteryLevel?: number|null, appVersion?: string,
   *          platform?: string, familyId?: string}} [health]
   * @returns {Promise<{ok: boolean, alertsSent?: number, error?: string}>}
   */
  function reportDeviceHealth(health) {
    health = health || {};
    return ready().then(function () {
      var familyId = health.familyId || state.familyId;
      if (!familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      var payload = {
        familyId: familyId,
        batteryOptimizationIgnored: typeof health.batteryOptimizationIgnored === 'boolean' ? health.batteryOptimizationIgnored : null,
        notificationPermission: oneOf(health.notificationPermission, ['granted', 'denied', 'prompt', 'unknown'], 'unknown'),
        ringerMode: oneOf(health.ringerMode, ['normal', 'silent', 'vibrate', 'unknown'], 'unknown'),
        batteryLevel: (typeof health.batteryLevel === 'number' && isFinite(health.batteryLevel)) ? health.batteryLevel : null,
        appVersion: clip(health.appVersion || '', 20),
        platform: oneOf(health.platform, ['android', 'ios', 'web', 'unknown'], 'unknown')
      };
      return callFn('reportDeviceHealth', payload).then(function (res) {
        return {
          ok: true,
          alertsSent: res && typeof res.alertsSent === 'number' ? res.alertsSent : 0
        };
      }, function (err) {
        return { ok: false, error: (err && err.code) || 'unavailable' };
      });
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 8. 실시간 구독 — 가족·구성원·약·오늘 복용기록·기기 상태                   */
  /* ---------------------------------------------------------------------- */

  function unsubscribeAll() {
    var list = state.unsubs || [];
    for (var i = 0; i < list.length; i++) {
      try { if (typeof list[i] === 'function') list[i](); } catch (e) {}
    }
    state.unsubs = [];
  }

  function callHandler(fn, a, b) {
    if (typeof fn !== 'function') return;
    try {
      var r = fn(a, b);
      if (r && typeof r.catch === 'function') r.catch(function () {});
    } catch (e) {}
  }

  function listenErrorHandler(handlers) {
    return function (err) {
      callHandler(handlers && handlers.onError, err);
    };
  }

  /**
   * 가족 문서·구성원·약·오늘 복용기록(+기기 상태)을 실시간 구독한다.
   * @param {{onFamily?: Function, onMembers?: Function, onMeds?: Function,
   *          onTodayDoses?: Function, onHealth?: Function, onError?: Function}} handlers
   * @param {{date?: string}} [opts]  date: 구독할 복용 날짜(기본: 오늘 KST)
   * @returns {Promise<Function>} unsubscribe 함수
   */
  function subscribeFamilyUpdates(handlers, opts) {
    handlers = handlers || {};
    opts = opts || {};
    return ready().then(function () {
      if (!state.familyId) throw makeErr('no-family', '가족 연결이 필요해요.');
      unsubscribeAll();

      var db = sdk().firestore();
      var famRef = db.collection('families').doc(state.familyId);
      var unsubs = [];
      var onErr = listenErrorHandler(handlers);

      // 1) 가족 문서 (호칭·테마·유예 시간)
      unsubs.push(famRef.onSnapshot(function (snap) {
        var fam = snap && snap.exists ? (snap.data() || {}) : null;
        if (fam) {
          state.graceMinutes = clampInt(fam.graceMinutes, 5, 180, DEFAULT_GRACE_MINUTES);
          if (typeof fam.seniorLabel === 'string' && fam.seniorLabel.trim()) state.seniorLabel = clip(fam.seniorLabel, 12);
        }
        callHandler(handlers.onFamily, fam);
      }, onErr));

      // 2) 구성원
      unsubs.push(famRef.collection('members').onSnapshot(function (snap) {
        var members = [];
        if (snap) snap.forEach(function (doc) {
          var d = doc.data() || {};
          d.uid = doc.id;
          members.push(d);
        });
        callHandler(handlers.onMembers, members);
      }, onErr));

      // 3) 약 목록 (순서 필드가 없는 문서도 빠지지 않도록 orderBy 없이 구독하고 정렬은 호출부에서)
      unsubs.push(famRef.collection('meds').onSnapshot(function (snap) {
        var meds = [];
        if (snap) snap.forEach(function (doc) {
          var d = doc.data() || {};
          d.id = d.id || doc.id;
          meds.push(d);
        });
        callHandler(handlers.onMeds, meds);
      }, onErr));

      // 4) 오늘의 복용 기록 (서버가 'missed'로 바꾸는 것도 여기로 실시간 전달)
      var date = validDateKey(opts.date) ? opts.date : kstDateKey(Date.now());
      unsubs.push(famRef.collection('doseLogs').where('date', '==', date).onSnapshot(function (snap) {
        var doses = [];
        if (snap) snap.forEach(function (doc) {
          var d = doc.data() || {};
          d.id = doc.id;
          doses.push(d);
        });
        callHandler(handlers.onTodayDoses, doses, date);
      }, onErr));

      // 5) (선택) 기기 상태 — onHealth 를 넘겼을 때만 구독
      if (typeof handlers.onHealth === 'function') {
        unsubs.push(famRef.collection('deviceHealth').onSnapshot(function (snap) {
          var list = [];
          if (snap) snap.forEach(function (doc) {
            var d = doc.data() || {};
            d.uid = d.uid || doc.id;
            list.push(d);
          });
          callHandler(handlers.onHealth, list);
        }, onErr));
      }

      state.unsubs = unsubs;
      return function unsubscribe() {
        unsubscribeAll();
      };
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 9. 내보내기                                                             */
  /* ---------------------------------------------------------------------- */

  return {
    FIREBASE_CONFIG: FIREBASE_CONFIG,
    FUNCTIONS_REGION: FUNCTIONS_REGION,
    isConfigured: isConfigured,
    init: init,
    getStatus: snapshot,
    createFamily: createFamily,
    generateInviteCode: generateInviteCode,
    joinFamily: joinFamily,
    leaveFamilyLocal: leaveFamilyLocal,
    leaveFamily: leaveFamily,
    ocrMedication: ocrMedication,
    pushDoseLog: pushDoseLog,
    syncTodaySchedule: syncTodaySchedule,
    saveMed: saveMed,
    deleteMed: deleteMed,
    setFamilyMeta: setFamilyMeta,
    pushVital: pushVital,
    deleteVital: deleteVital,
    registerFcmToken: registerFcmToken,
    reportDeviceHealth: reportDeviceHealth,
    subscribeFamilyUpdates: subscribeFamilyUpdates
  };
});
