import { getLocales } from 'expo-localization';
import { isAppLanguage, UNSUPPORTED_DEVICE_FALLBACK, type AppLanguage } from './languages';

// 기기 설정의 선호 언어 순서대로 보고 처음 나오는 지원 언어를 고른다 (웹은 브라우저 언어 설정)
export function detectDeviceLanguage(): AppLanguage {
  return (
    getLocales()
      .map((locale) => locale.languageCode)
      .find(isAppLanguage) ?? UNSUPPORTED_DEVICE_FALLBACK
  );
}
