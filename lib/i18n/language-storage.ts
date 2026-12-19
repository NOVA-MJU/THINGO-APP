import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAppLanguage, type AppLanguage } from './languages';

// 사용자가 마이페이지에서 직접 고른 언어. 고른 적이 없으면 기기 언어를 따른다
const APP_LANGUAGE_KEY = 'thingo.appLanguage.v1';

export async function getStoredLanguage(): Promise<AppLanguage | null> {
  const stored = await AsyncStorage.getItem(APP_LANGUAGE_KEY);
  return isAppLanguage(stored) ? stored : null;
}

export async function storeLanguage(language: AppLanguage) {
  await AsyncStorage.setItem(APP_LANGUAGE_KEY, language);
}
