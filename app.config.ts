import { ExpoConfig } from 'expo/config';

// iOS 구글 로그인은 iOS 클라이언트 ID를 뒤집은 URL 스킴으로 앱에 돌아온다 (예: com.googleusercontent.apps.123-abc)
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const googleSignInPlugins: [string, { iosUrlScheme: string }][] = googleIosClientId
  ? [
      [
        '@react-native-google-signin/google-signin',
        {
          iosUrlScheme: `com.googleusercontent.apps.${googleIosClientId.replace('.apps.googleusercontent.com', '')}`,
        },
      ],
    ]
  : [];

// expo-image-picker와 expo-media-library가 같은 iOS 권한 문구(NSPhotoLibraryUsageDescription)를 쓰므로 하나로 맞춘다
const PHOTOS_PERMISSION =
  '리뷰를 쓸 때 그 장소에서 찍은 사진을 찾아 보여주고, 프로필·게시글·리뷰에 사진을 올리기 위해 사진 보관함 접근 권한이 필요합니다.';

const config: ExpoConfig = {
  name: 'Thingo',
  slug: 'thingo-app',
  // EAS 프로젝트 소유 Expo 계정. 빌드·서명 인증서가 이 계정의 프로젝트(extra.eas.projectId)에 묶인다
  owner: 'thingo_mju',
  version: '1.0.15',
  // iOS 권한 안내 문구를 언어별로 둔다 (Expo가 <언어>.lproj/InfoPlist.strings로 만든다). 화면 글자 번역은 locales/<언어>/*.json
  // ko가 비어 있으면 Expo가 뒤 언어 파일을 만들지 않고 멈춰서 ko에도 같은 문구를 둔다. 중국어는 iOS 간체 폴더 이름(zh-Hans)을 쓴다
  locales: {
    ko: './locales/native/ko.json',
    en: './locales/native/en.json',
    ja: './locales/native/ja.json',
    'zh-Hans': './locales/native/zh-Hans.json',
    vi: './locales/native/vi.json',
  },
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'thingo-app',
  userInterfaceStyle: 'automatic',
  splash: {
    image: './assets/images/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#1778ff',
  },
  assetBundlePatterns: ['**/*'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.mju.thingo',
    googleServicesFile: './GoogleService-Info.plist',
    infoPlist: {
      CFBundleDevelopmentRegion: 'ko',
      // 앱 안 언어 선택과 같은 언어 목록. 여기 있어야 iOS가 기기 언어에 맞는 권한 안내 문구와 시스템 버튼 글자를 쓴다
      CFBundleLocalizations: ['ko', 'en', 'ja', 'zh-Hans', 'vi'],
      // HTTPS 같은 표준 암호화만 쓴다. 비워 두면 빌드 때마다 묻고, 답을 app.config.ts(동적 설정)에 쓰지 못해 빌드가 실패한다
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.mju.thingo',
    googleServicesFile: './google-services.json',

    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#1778ff',
    },
    blockedPermissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
    ],
  },
  web: {
    bundler: 'metro',
    output: 'static',
  },
  plugins: [
    'expo-router',
    'expo-notifications',
    [
      '@react-native-firebase/app',
      {
        // SPM(dynamic 링크 강제)을 켜면 네이버 지도 SDK(static XCFramework)가 링크 안 됨.
        // CocoaPods 경로로 받아서 기존 static 링크 방식을 그대로 유지
        ios: { disableSPM: true },
      },
    ],
    '@react-native-firebase/messaging',
    'expo-font',
    'expo-secure-store',
    'expo-video',
    'expo-web-browser',
    [
      'expo-image-picker',
      {
        photosPermission: PHOTOS_PERMISSION,
        microphonePermission: false,
      },
    ],
    [
      'expo-media-library',
      {
        // 리뷰 작성 시 iOS에서만 사진첩을 읽어 장소 근처 사진을 추천한다.
        // 안드로이드는 Google Play 사진 권한 정책 때문에 아래 android.blockedPermissions로 READ_MEDIA_* 를 계속 막는다
        photosPermission: PHOTOS_PERMISSION,
        savePhotosPermission: false,
        granularPermissions: ['photo'],
        // 선택한 사진만 허용한 사용자에게 앱을 켤 때마다 iOS가 사진 추가 팝업을 띄우지 않게 한다
        preventAutomaticLimitedAccessAlert: true,
      },
    ],
    [
      '@mj-studio/react-native-naver-map',
      {
        client_id: process.env.EXPO_PUBLIC_NAVER_MAP_CLIENT_ID,
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          // 네이버 지도 SDK Maven 저장소
          extraMavenRepos: ['https://repository.map.naver.com/archive/maven'],
          // Google Play가 DEX 난독화 비율이 낮으면 게시를 제한하므로 릴리스 빌드에서 R8 축소·난독화를 켠다
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
        ios: {
          // Firebase(Swift pod)는 static framework 형태로만 static 링크 가능 (SPM은 위에서 disableSPM으로 끔)
          useFrameworks: 'static',
          // iOS 27 SDK(Xcode 27)는 UIAction.subtitle 등을 iOS 16 이상으로 표시해서, 15.x를 최소로 두면
          // expo-router·react-native-ios-context-menu가 컴파일되지 않는다. 그래서 최소 지원 버전을 16으로 둔다
          deploymentTarget: '16.0',
        },
      },
    ],
    // iOS 클라이언트 ID가 없는 빌드는 구글 로그인 버튼을 숨기므로 URL 스킴도 등록하지 않는다
    ...googleSignInPlugins,
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          '사용자 주변의 학교 시설을 안내하기 위해 위치 정보가 필요합니다.',
        locationAlwaysAndWhenInUsePermission:
          '사용자 주변의 학교 시설을 안내하기 위해 위치 정보가 필요합니다.',
        locationAlwaysPermission: '사용자 주변의 학교 시설을 안내하기 위해 위치 정보가 필요합니다.',
      },
    ],
    // iOS 27 SDK(Xcode 27)로 빌드해도 iOS 27에서 꺼지지 않게 UIScene 생명주기로 실행한다
    './plugins/with-ios-scene-lifecycle.js',
    // Xcode 27이 최소 iOS 15 미만 Pod 타깃을 거부해서 앱 최소 버전까지 올린다
    './plugins/with-ios-pod-deployment-target.js',
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    eas: {
      projectId: '053311cf-ac45-4701-b485-efb167de8fe5',
    },
  },
};

export default config;
