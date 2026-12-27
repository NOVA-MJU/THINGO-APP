import { Platform } from 'react-native';
import { detectDeviceLanguage } from './detect-device-language';
import i18n from './index';
import { getStoredLanguage, storeLanguage } from './language-storage';
import { DEFAULT_LANGUAGE, isAppLanguage, type AppLanguage } from './languages';

export function getCurrentLanguage(): AppLanguage {
  return isAppLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;
}

async function applyLanguage(language: AppLanguage) {
  await i18n.changeLanguage(language);
  // 스크린리더와 브라우저 번역 제안이 실제 화면 언어를 알도록 html lang도 맞춘다
  if (Platform.OS === 'web') document.documentElement.lang = language;
}

// 직접 고른 언어가 있으면 그 언어, 없으면 기기 언어로 바꾼다
export async function restoreAppLanguage() {
  const storedLanguage = await getStoredLanguage().catch(() => {
    // 저장소를 못 읽으면 고른 적이 없는 것으로 보고 기기 언어를 쓴다 (다시 고르면 저장된다)
    return null;
  });
  await applyLanguage(storedLanguage ?? detectDeviceLanguage());
}

export async function changeAppLanguage(language: AppLanguage) {
  await applyLanguage(language);
  await storeLanguage(language);
}
