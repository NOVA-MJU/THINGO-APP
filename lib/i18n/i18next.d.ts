import type { koResources } from '@/locales/resources';
import 'i18next';

// t('namespace:key')의 키를 한국어 번역 파일 기준으로 타입 검사한다. 없는 키를 쓰면 tsc가 잡는다
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: typeof koResources;
  }
}
