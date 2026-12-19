import { getCalendar, type CalendarData, type CalendarEvent } from '@/api/calendar';
import { getNotices, type Notice } from '@/api/notices';
import { Footer } from '@/components/footer';
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon } from '@/components/icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Pagination } from '@/components/ui/pagination';
import { Text } from '@/components/ui/text';
import { getDateFnsLocale, getShortWeekdayNames } from '@/lib/i18n/date-locale';
import { openLink } from '@/lib/open-link';
import { cn, parseUTCDate } from '@/lib/utils';
import { format } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import { useTabBarScroll } from '@/hooks/useTabBarScroll';

// 서버 공지 카테고리 값 -> 화면에 보여줄 번역 키
const CATEGORY_LABEL_KEYS = {
  general: 'noticeCategories.general',
  academic: 'noticeCategories.academic',
  scholarship: 'noticeCategories.scholarship',
  career: 'noticeCategories.career',
  activity: 'noticeCategories.activity',
  rule: 'noticeCategories.rule',
} as const;

function isNoticeCategoryWithLabel(category: string): category is keyof typeof CATEGORY_LABEL_KEYS {
  return category in CATEGORY_LABEL_KEYS;
}

// 선택된 날짜를 'MM.DD (요일)' 형식으로 변환
function formatSelectedDate(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const dow = getShortWeekdayNames()[date.getDay()];
  return `${month}.${day} (${dow})`;
}

// 일정의 시작·종료 날짜를 'MM.DD' 또는 'MM.DD - MM.DD' 형식으로 변환
function formatEventDateRange(startDate: string, endDate: string): string {
  const fmt = (d: string) => d.slice(5).replace('-', '.');
  return startDate === endDate ? fmt(startDate) : `${fmt(startDate)} - ${fmt(endDate)}`;
}

type CalendarTab = 'calendar' | 'notice';
const TABS: CalendarTab[] = ['calendar', 'notice'];
const TAB_LABEL_KEYS = {
  calendar: 'academicCalendar.tabs.calendar',
  notice: 'academicCalendar.tabs.notice',
} as const;

type CalendarFilter = 'all' | 'undergrad' | 'graduate' | 'holiday';
const FILTER_OPTIONS: CalendarFilter[] = ['all', 'undergrad', 'graduate', 'holiday'];
const FILTER_LABEL_KEYS = {
  all: 'academicCalendar.filters.all',
  undergrad: 'academicCalendar.filters.undergrad',
  graduate: 'academicCalendar.filters.graduate',
  holiday: 'academicCalendar.filters.holiday',
} as const;
// 예전 주소는 filter에 한글 이름을 넣었다. 이미 공유된 링크도 같은 필터로 열리게 한다
// i18n-ignore-start
const LEGACY_FILTER_PARAMS: Record<string, CalendarFilter> = {
  전체: 'all',
  학부: 'undergrad',
  대학원: 'graduate',
  휴일: 'holiday',
};
// i18n-ignore-end

function isCalendarFilter(value: string): value is CalendarFilter {
  return FILTER_OPTIONS.some((option) => option === value);
}

function toCalendarFilter(param: string | undefined): CalendarFilter {
  const value = param ?? '';
  if (isCalendarFilter(value)) return value;
  return LEGACY_FILTER_PARAMS[value] ?? 'all';
}

// 캘린더 리본 컬러 매핑
const RIBBON_COLOR: Record<string, string> = {
  all: 'bg-blue-35',
  undergrad: 'bg-blue-15',
  graduate: 'bg-blue-05',
  holiday: 'bg-grey-02',
};

type CalendarCell = { date: number; isCurrentMonth: boolean; fullDate: string };

// 주어진 연월의 캘린더 그리드(주 단위 2차원 배열)를 생성
function buildCalendarGrid(year: number, month: number): CalendarCell[][] {
  const firstDow = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const daysInPrevMonth = new Date(prevYear, prevMonth, 0).getDate();
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  const fmt = (y: number, m: number, d: number) =>
    `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const cells: CalendarCell[] = [];

  for (let i = firstDow - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i;
    cells.push({ date: d, isCurrentMonth: false, fullDate: fmt(prevYear, prevMonth, d) });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: d, isCurrentMonth: true, fullDate: fmt(year, month, d) });
  }
  const remaining = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
  for (let d = 1; d <= remaining; d++) {
    cells.push({ date: d, isCurrentMonth: false, fullDate: fmt(nextYear, nextMonth, d) });
  }

  const weeks: CalendarCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

// 특정 날짜에 해당하는 일정 카테고리별 리본 색상 목록을 반환
function getRibbonsForDate(data: CalendarData | null, dateStr: string): string[] {
  if (!data) return [];
  const inRange = (e: CalendarEvent) => e.startDate <= dateStr && dateStr <= e.endDate;
  const ribbons: string[] = [];
  if (data.all.some(inRange)) ribbons.push(RIBBON_COLOR.all);
  if (data.undergrad.some(inRange)) ribbons.push(RIBBON_COLOR.undergrad);
  if (data.graduate.some(inRange)) ribbons.push(RIBBON_COLOR.graduate);
  if (data.holiday.some(inRange)) ribbons.push(RIBBON_COLOR.holiday);
  return ribbons;
}

type EventItem = { dateLabel: string; description: string };

// 선택된 날짜와 필터 조건에 맞는 일정 목록을 반환
function getEventsForDate(
  data: CalendarData | null,
  dateStr: string,
  filter: CalendarFilter
): EventItem[] {
  if (!data) return [];
  const inRange = (e: CalendarEvent) => e.startDate <= dateStr && dateStr <= e.endDate;
  const toItem = (e: CalendarEvent): EventItem => ({
    dateLabel: formatEventDateRange(e.startDate, e.endDate),
    description: e.description,
  });

  const result: EventItem[] = [];
  // '전체', '학부', '대학원' all show joint (all) events
  if (filter !== 'holiday') {
    data.all.filter(inRange).forEach((e) => result.push(toItem(e)));
  }
  if (filter === 'all' || filter === 'undergrad') {
    data.undergrad.filter(inRange).forEach((e) => result.push(toItem(e)));
  }
  if (filter === 'all' || filter === 'graduate') {
    data.graduate.filter(inRange).forEach((e) => result.push(toItem(e)));
  }
  if (filter === 'all' || filter === 'holiday') {
    data.holiday.filter(inRange).forEach((e) => result.push(toItem(e)));
  }
  return result;
}

const today = new Date();
const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

export default function AcademicCalendarScreen() {
  const { t, i18n } = useTranslation('home');
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    year?: string;
    month?: string;
    filter?: string;
    date?: string;
    page?: string;
  }>();

  const currentTab: CalendarTab = params.tab === 'notice' ? 'notice' : 'calendar';
  const currentYear = Number(params.year ?? today.getFullYear());
  const currentMonth = Number(params.month ?? today.getMonth() + 1);
  const selectedFilter = toCalendarFilter(params.filter);
  const selectedDate = params.date ?? todayStr;
  const currentPage = Number(params.page ?? '1');

  const scrollRef = React.useRef<ScrollView>(null);
  const { onScroll: onTabBarScroll, bottomSpace: tabBarSpace } = useTabBarScroll();
  const todayDayIndex = today.getDay();
  const [calendarData, setCalendarData] = React.useState<CalendarData | null>(null);
  const [calendarLoading, setCalendarLoading] = React.useState(false);
  const [academicNotices, setAcademicNotices] = React.useState<Notice[]>([]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(false);

  const isCurrentMonth =
    currentYear === today.getFullYear() && currentMonth === today.getMonth() + 1;

  // 캘린더 데이터 조회
  React.useEffect(() => {
    if (currentTab !== 'calendar') return;
    setCalendarLoading(true);
    getCalendar(currentYear, currentMonth)
      .then(setCalendarData)
      .catch(() => setCalendarData(null))
      .finally(() => setCalendarLoading(false));
  }, [currentTab, currentYear, currentMonth]);

  // 학사공지 데이터 조회
  React.useEffect(() => {
    if (currentTab !== 'notice') return;
    setLoading(true);
    getNotices({ category: 'academic', page: currentPage - 1, size: 10 })
      .then((res) => {
        setAcademicNotices(res.content);
        setTotalPages(res.totalPages);
      })
      .catch(() => setAcademicNotices([]))
      .finally(() => setLoading(false));
    // 공지 제목은 고른 언어로 번역돼 오므로 언어를 바꾸면 다시 불러온다
  }, [currentTab, currentPage, i18n.language]);

  // 페이지 변경 시 화면 상단으로 스크롤
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [currentPage]);

  // 이전 달로 이동
  function handlePrevMonth(): void {
    const newYear = currentMonth === 1 ? currentYear - 1 : currentYear;
    const newMonth = currentMonth === 1 ? 12 : currentMonth - 1;
    const isToday = newYear === today.getFullYear() && newMonth === today.getMonth() + 1;
    const newDate = isToday ? todayStr : `${newYear}-${String(newMonth).padStart(2, '0')}-01`;
    router.setParams({ year: String(newYear), month: String(newMonth), date: newDate });
  }

  // 오늘이 속한 달로 초기화
  function handleResetMonth(): void {
    router.setParams({
      year: String(today.getFullYear()),
      month: String(today.getMonth() + 1),
      date: todayStr,
    });
  }

  // 다음 달로 이동
  function handleNextMonth(): void {
    const newYear = currentMonth === 12 ? currentYear + 1 : currentYear;
    const newMonth = currentMonth === 12 ? 1 : currentMonth + 1;
    const isToday = newYear === today.getFullYear() && newMonth === today.getMonth() + 1;
    const newDate = isToday ? todayStr : `${newYear}-${String(newMonth).padStart(2, '0')}-01`;
    router.setParams({ year: String(newYear), month: String(newMonth), date: newDate });
  }

  const calendarGrid = React.useMemo(
    () => buildCalendarGrid(currentYear, currentMonth),
    [currentYear, currentMonth]
  );

  const scheduleEvents = selectedDate
    ? getEventsForDate(calendarData, selectedDate, selectedFilter)
    : [];

  return (
    <ScrollView
      ref={scrollRef}
      onScroll={onTabBarScroll}
      scrollEventThrottle={16}
      className="native:w-screen web:w-full"
      contentContainerClassName="flex-grow"
    >
      {/* 탭 네비게이션 */}
      <View className="bg-grey-02">
        <View className="mt-2 flex-row">
          {TABS.map((tab) => (
            <Pressable
              key={tab}
              onPress={() => {
                router.setParams({ tab, page: '1' });
              }}
              className={cn(
                'flex-1 border py-2',
                currentTab === tab
                  ? 'rounded-t-sm border-grey-10 border-b-white bg-white'
                  : 'border-grey-02 border-b-grey-10'
              )}
            >
              <Text
                className={cn(
                  'text-center',
                  currentTab === tab ? 'text-black text-body04' : 'text-grey-40 text-body05'
                )}
              >
                {t(TAB_LABEL_KEYS[tab])}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* 본문 */}
      {currentTab === 'calendar' && (
        <View className="flex-1 py-3">
          <View className="px-5">
            {/* 캘린더 */}
            <View className="gap-4 rounded border border-grey-02 px-[7px] py-3">
              {/* 현재날짜 */}
              <View className="flex-row items-center justify-center gap-2">
                <TouchableOpacity onPress={() => handlePrevMonth()}>
                  <View className="p-0.5">
                    <ArrowLeftIcon size={20} className="text-grey-40" />
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleResetMonth()}>
                  <Text className="text-black text-body02">
                    {format(
                      new Date(currentYear, currentMonth - 1, 1),
                      t('academicCalendar.monthTitleFormat'),
                      { locale: getDateFnsLocale() }
                    )}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleNextMonth()}>
                  <View className="p-0.5">
                    <ArrowRightIcon size={20} className="text-grey-40" />
                  </View>
                </TouchableOpacity>
              </View>

              {/* 요일판 */}
              <View className="flex-row items-center gap-1">
                {getShortWeekdayNames().map((day, index) => (
                  <View
                    key={day}
                    className={cn(
                      'flex-1 rounded',
                      isCurrentMonth && index === todayDayIndex ? 'bg-blue-15' : 'bg-grey-02'
                    )}
                  >
                    <Text
                      className={cn(
                        'text-center text-caption03',
                        isCurrentMonth && index === todayDayIndex ? 'text-white' : 'text-grey-30'
                      )}
                    >
                      {day}
                    </Text>
                  </View>
                ))}
              </View>

              {/* 날짜판 */}
              <View className="gap-0.5">
                {calendarGrid.map((week, wi) => (
                  <View key={wi} className="flex-row">
                    {week.map((cell, di) => {
                      const ribbons = getRibbonsForDate(calendarData, cell.fullDate);
                      return (
                        <TouchableOpacity
                          key={di}
                          className="h-[60px] flex-1 gap-1 py-1"
                          onPress={() => router.setParams({ date: cell.fullDate })}
                        >
                          <Text
                            className={cn(
                              'ms-1.5 text-caption04',
                              !cell.isCurrentMonth
                                ? 'text-grey-10'
                                : di === 0
                                  ? 'text-error'
                                  : 'text-black'
                            )}
                          >
                            {cell.date}
                          </Text>
                          {ribbons.map((color, ri) => (
                            <View key={ri} className={cn('h-1 w-full', color)} />
                          ))}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>

              {calendarLoading && (
                <View className="absolute inset-0 items-center justify-center">
                  <ActivityIndicator />
                </View>
              )}
            </View>
          </View>

          {/* 범례 */}
          <View className="mt-3 flex-row items-center justify-end px-5">
            <View className="h-2.5 w-2.5 bg-blue-35" />
            <Text className="ms-1 text-grey-40 text-caption04">
              {t('academicCalendar.legend.all')}
            </Text>
            <View className="ms-4 h-2.5 w-2.5 bg-blue-15" />
            <Text className="ms-1 text-grey-40 text-caption04">
              {t('academicCalendar.filters.undergrad')}
            </Text>
            <View className="ms-4 h-2.5 w-2.5 bg-blue-05" />
            <Text className="ms-1 text-grey-40 text-caption04">
              {t('academicCalendar.filters.graduate')}
            </Text>
            <View className="ms-4 h-2.5 w-2.5 bg-grey-02" />
            <Text className="ms-1 text-grey-40 text-caption04">
              {t('academicCalendar.filters.holiday')}
            </Text>
          </View>

          {/* 세부일정 */}
          <View className="mt-6">
            <View className="flex-row items-center justify-between border-b border-grey-02 py-1 pe-[14px] ps-5">
              <Text className="text-mju-primary text-body02">
                {selectedDate ? formatSelectedDate(selectedDate) : t('academicCalendar.selectDate')}
              </Text>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <TouchableOpacity>
                    <View className="flex-row items-center gap-1 p-1">
                      <Text className="text-grey-30 text-caption02">
                        {t(FILTER_LABEL_KEYS[selectedFilter])}
                      </Text>
                      <ArrowDownIcon size={16} className="text-grey-30" />
                    </View>
                  </TouchableOpacity>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {FILTER_OPTIONS.map((option) => (
                    <DropdownMenuItem
                      key={option}
                      onPress={() => router.setParams({ filter: option })}
                      className={cn(selectedFilter === option && 'bg-blue-05')}
                    >
                      <Text
                        className={cn(
                          'text-caption02',
                          selectedFilter === option ? 'text-blue-35' : 'text-grey-30'
                        )}
                      >
                        {t(FILTER_LABEL_KEYS[option])}
                      </Text>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </View>
            <View className="pb-3 pt-2">
              {scheduleEvents.length === 0 && selectedDate && (
                <Text className="px-5 py-2 text-grey-30 text-caption02">
                  {t('academicCalendar.noEvents')}
                </Text>
              )}
              {scheduleEvents.map((item, index) => (
                <View key={index} className="flex-row items-start gap-2 px-5 py-2">
                  <Text className="w-[80px] text-grey-40 text-caption02">{item.dateLabel}</Text>
                  <Text className="flex-1 text-black text-caption02" numberOfLines={2}>
                    {item.description}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {currentTab === 'notice' && (
        <View className="flex-1">
          {/* 학사공지 목록 */}
          <View className="relative flex-1 py-3">
            {academicNotices.map((item, index) => (
              <TouchableOpacity key={index} onPress={() => openLink(item.link)}>
                <View className="gap-[3px] border-b border-grey-02 px-4 py-2.5">
                  <Text className="text-blue-15 text-caption01" numberOfLines={1}>
                    {isNoticeCategoryWithLabel(item.category)
                      ? t(CATEGORY_LABEL_KEYS[item.category])
                      : item.category}
                  </Text>
                  <Text className="text-black text-body05" numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text className="text-grey-30 text-caption04" numberOfLines={1}>
                    {format(parseUTCDate(item.date), 'yyyy.MM.dd')}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
            {loading && (
              <View className="absolute inset-0 items-center justify-center">
                <ActivityIndicator />
              </View>
            )}
          </View>

          {/* 페이지네이션 */}
          <View className="pb-9 pt-6">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={(p) => router.setParams({ page: String(p) })}
            />
          </View>
        </View>
      )}

      {/* 화면 위에 떠 있는 탭바에 마지막 내용이 가리지 않게 푸터가 그만큼 여백을 둔다 */}
      <Footer bottomSpace={tabBarSpace} />
    </ScrollView>
  );
}
