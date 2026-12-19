import i18n from '@/lib/i18n';
import { getDateFnsLocale } from '@/lib/i18n/date-locale';
import { format } from 'date-fns';

export function formatMapDistance(distanceMeters: number) {
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)}m`;
  return `${(distanceMeters / 1000).toFixed(1)}km`;
}

export function formatMapFloorLabel(floorLabel: string) {
  return floorLabel.replace(/^F(\d+)$/i, '$1');
}

// 층별 안내도 화면(층 선택 리스트, 헤더) 표기: 지상층은 'F1' → '1F'처럼 층수를 앞에 두고 F를 뒤에 붙인다.
// formatMapFloorLabel은 'F1' → '1'만 반환하는 공용 포맷이라 따로 둔다. 지하층('B1' 등)은 그대로 둔다
export function formatFloorPlanLabel(floorLabel: string) {
  return floorLabel.replace(/^F(\d+)$/i, '$1F');
}

// status는 서버가 보내는 한국어 운영 상태 글자라 그 글자로 색을 고른다
export function getOperatingStatusClassName(status: string) {
  // i18n-ignore-start: 서버 운영 상태 글자와 비교
  if (status.includes('휴무')) return 'text-grey-40';
  if (status.includes('종료')) return 'text-error';
  if (status.includes('시작')) return 'text-blue-35';
  if (status.includes('운영중') || status.includes('24시간')) return 'text-[#34AA6F]';
  // i18n-ignore-end
  return 'text-grey-60';
}

// 다녀온 날짜: 올해면 '11월 12일', 지난해 이전이면 '2025년 11월 12일'
export function formatVisitDate(ms: number) {
  const date = new Date(ms);
  const pattern =
    date.getFullYear() === new Date().getFullYear()
      ? i18n.t('maps:dateFormat.visitDateThisYear')
      : i18n.t('maps:dateFormat.visitDateOtherYear');
  return format(date, pattern, { locale: getDateFnsLocale() });
}

// 사진 찍은 날 ('YYYY-MM-DD' 기기 로컬 날짜): 올해면 '11월 12일 (수)', 지난해 이전이면 '2025년 11월 12일 (수)'
export function formatPhotoDay(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  const pattern =
    year === new Date().getFullYear()
      ? i18n.t('maps:dateFormat.photoDayThisYear')
      : i18n.t('maps:dateFormat.photoDayOtherYear');
  return format(new Date(year, month - 1, date), pattern, { locale: getDateFnsLocale() });
}
