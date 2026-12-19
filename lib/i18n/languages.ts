// 서버 공지 번역 API도 같은 언어 코드를 쓴다. zh는 간체 중국어다
export const SUPPORTED_LANGUAGES = ['ko', 'en', 'ja', 'zh', 'vi'] as const;

export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = 'ko';

// 기기 언어가 지원 언어가 아니면 한국어 대신 영어로 보여준다 (외국인 학생은 한국어를 못 읽을 수 있다)
export const UNSUPPORTED_DEVICE_FALLBACK: AppLanguage = 'en';

// 언어 선택 목록은 고르는 사람이 읽을 수 있게 각 언어로 쓴 이름을 보여준다
export const LANGUAGE_NATIVE_NAMES: Record<AppLanguage, string> = {
  ko: '한국어', // i18n-ignore: 언어 이름은 그 언어로 쓴다
  en: 'English',
  ja: '日本語',
  zh: '简体中文',
  vi: 'Tiếng Việt',
};

export function isAppLanguage(value: unknown): value is AppLanguage {
  return SUPPORTED_LANGUAGES.some((language) => language === value);
}
