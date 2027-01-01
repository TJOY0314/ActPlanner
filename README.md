# ActPlanner

연극의 막과 장면을 구성하고 무대에 인물과 가림막을 배치하는 오프라인 편집기입니다. 인물을 선택해 대사와 동선 메모를 남기고 재생으로 장면 전환을 확인하세요. 확대율 버튼을 누르면 무대가 화면에 맞춰집니다.

## 웹

저장소 전체를 내려받아 압축을 풀고 `index.html`을 최신 브라우저로 여세요. 웹 파일은 `web/`과 `vendor/`에 있습니다. 서버나 패키지 설치 없이 실행됩니다.

## 저장과 공유

- 편집 내용은 현재 브라우저 또는 앱에 자동 저장됩니다. **저장** 버튼은 별도의 수동 저장본 하나를 갱신합니다. **불러오기**에서 두 버전 중 하나를 선택할 수 있습니다.
- 자동 동기화는 없습니다. 기기를 바꾸거나 앱 데이터를 지우기 전에 **공유**로 복사한 코드를 보관하세요. 다른 기기에서 **불러오기 → 코드 열기**로 가져옵니다. 기존 공유 링크도 지원합니다.
- 공유 코드에는 대사를 포함한 프로젝트 전체가 압축되어 있습니다. 암호화되지 않으므로 공개 범위에 주의하세요.

## Android

[테스트용 APK 다운로드](https://github.com/TJOY0314/ActPlanner/raw/main/apk/ActPlanner-debug.apk) · [Android 소스 코드](android/)

Android Studio에서 `android/`를 열고 SDK 36과 JDK 17 이상을 사용합니다. Android 8.0 이상과 최신 Android System WebView가 필요합니다. 빌드 시 공통 웹 파일이 APK에 포함됩니다. 앱은 인터넷 권한을 요청하지 않습니다.

Windows에서 `cd android` 후 `.\gradlew.bat assembleDebug`를 실행하면 `build/outputs/apk/debug/ActPlanner-debug.apk`가 생성됩니다. 디버그 APK는 테스트용입니다.

## 테스트

Node.js와 Edge가 있는 환경에서 저장소 루트에서 `npm install --no-save --package-lock=false playwright-core@1.55.0` 후 `node tests/smoke.cjs`를 실행합니다.

압축에는 pako 2.1.0을 사용합니다. 라이선스는 [vendor/LICENSE](vendor/LICENSE)에 있습니다.
