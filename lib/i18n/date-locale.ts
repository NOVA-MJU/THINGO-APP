import type { Day, Locale } from 'date-fns';
import { enUS } from 'date-fns/locale/en-US';
import { ja } from 'date-fns/locale/ja';
import { ko } from 'date-fns/locale/ko';
import { vi } from 'date-fns/locale/vi';
import { zhCN } from 'date-fns/locale/zh-CN';
import { getCurrentLanguage } from './app-language';
import type { AppLanguage } from './languages';

const DATE_FNS_LOCALES: Record<AppLanguage, Locale> = { ko, en: enUS, ja, zh: zhCN, vi };

const WEEK_DAYS: Day[] = [0, 1, 2, 3, 4, 5, 6];

// date-fns format의 locale 옵션에 넘긴다. 요일·월 이름이 지금 화면 언어로 나온다
export function getDateFnsLocale(): Locale {
  return DATE_FNS_LOCALES[getCurrentLanguage()];
}

// 일요일부터 시작하는 짧은 요일 이름 (ko 일·월, en Su·Mo, ja 日·月, zh 日·一, vi CN·Th 2)
export function getShortWeekdayNames(): string[] {
  const locale = getDateFnsLocale();
  return WEEK_DAYS.map((day) => locale.localize.day(day, { width: 'short' }));
}
