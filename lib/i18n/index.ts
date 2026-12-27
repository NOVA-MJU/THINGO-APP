import { koResources, resources } from '@/locales/resources';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './languages';

const i18n = createInstance();

// 처음 그릴 때는 항상 한국어로 시작한다. 웹 정적 HTML(검색 색인)이 한국어로 만들어지고, 저장된 언어나 기기 언어는
// app/_layout.tsx가 restoreAppLanguage로 불러와 바꾼다
void i18n.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: SUPPORTED_LANGUAGES,
  ns: Object.keys(koResources),
  defaultNS: 'common',
  // React가 글자를 이스케이프하므로 i18next에서 또 하지 않는다
  interpolation: { escapeValue: false },
  // 번역 파일을 번들에 같이 넣으므로 init을 동기로 끝내 첫 렌더부터 t()가 값을 돌려주게 한다
  initAsync: false,
});

export default i18n;
