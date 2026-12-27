import { Text } from '@/components/ui/text';
import { openLink, openLinkOrNavigate } from '@/lib/open-link';
import * as React from 'react';
import { Link } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Carousel from 'react-native-reanimated-carousel';
import { CategoryFilter } from '@/components/ui/category-filter';
import { Footer } from '@/components/footer';
import {
  getNotices,
  getHotNotices,
  type Notice,
  type NoticeCategory,
  type HotNotice,
} from '@/api/notices';
import { getBoards, getHotBoards, type Board } from '@/api/posts';
import { Skeleton } from '@/components/ui/skeleton';
import { getBanners, type Banner } from '@/api/banners';
import { getMealRatings, getMenus, type DailyMenu } from '@/api/menus';
import { useAuth } from '@/context/auth-context';
import { cleanMeals } from '@/lib/meal';
import { moveNoticeTitleTagsToEnd } from '@/lib/notice-title';
import {
  getCalendar,
  getCalendarDdays,
  type CalendarDday,
  type CalendarEvent,
} from '@/api/calendar';
import { formatTimeAgo } from '@/lib/utils';
import { getShortWeekdayNames } from '@/lib/i18n/date-locale';
import { useTranslation } from 'react-i18next';
import { FireIcon, StarIcon } from '@/components/icons/home';
import {
  ArrowRightIcon,
  ChatBubbleIcon,
  HeartIcon,
  StarIcon as RatingStarIcon,
} from '@/components/icons';
import { useQuery } from '@tanstack/react-query';
import { useTabBarScroll } from '@/hooks/useTabBarScroll';

const NOTICE_CATEGORIES = [
  { labelKey: 'noticeCategories.all', value: 'all' },
  { labelKey: 'noticeCategories.general', value: 'general' },
  { labelKey: 'noticeCategories.academic', value: 'academic' },
  { labelKey: 'noticeCategories.scholarship', value: 'scholarship' },
  { labelKey: 'noticeCategories.career', value: 'career' },
  { labelKey: 'noticeCategories.activity', value: 'activity' },
  { labelKey: 'noticeCategories.rule', value: 'rule' },
] as const satisfies readonly { labelKey: string; value: NoticeCategory }[];

type Props = {
  onNavigate: (tabIndex: number) => void;
};

const BOARD_CATEGORY_LABEL_KEYS: Record<string, 'boardCategories.free' | 'boardCategories.notice'> =
  {
    FREE: 'boardCategories.free',
    NOTICE: 'boardCategories.notice',
  };

// 학식 카드 제목. 주말엔 다음 주 월요일 조식을 미리 보여준다
const MEAL_LABEL_KEYS = {
  BREAKFAST: 'meal.breakfast',
  LUNCH: 'meal.lunch',
  DINNER: 'meal.dinner',
  MONDAY_BREAKFAST: 'allScreen.mondayBreakfast',
} as const;

const CAROUSEL_PEEK = 12;
const CAROUSEL_GAP = 10;
// 큰 폰(iPhone Pro Max) 배너 카드 폭
const BANNER_MAX_CARD_WIDTH = 400;
const DDAYS_LIMIT = 3;
const HOT_NOTICES_LIMIT = 5;
// 토(6)·일(0)에서 다음 주 월요일까지 남은 날 수
const WEEKEND_DAYS_TO_MONDAY: Record<number, number> = { 6: 2, 0: 1 };

// 홈 디데이는 이미 학생/대학원생 기준으로 걸러 오므로 앞의 [학부]·[대학원] 같은 태그는 빼고 일정 이름만 보여준다.
// 태그는 학사일정 상세 화면에 그대로 남는다. 다 지우면 비는 경우엔 원문을 쓴다
function stripAudienceTags(name: string): string {
  return name.replace(/^\s*(\[[^\]]*\]\s*)+/, '') || name;
}

function formatDdayValue(value: number): string {
  return value === 0 ? 'D-DAY' : `D-${value}`;
}

export default function AllScreen({ onNavigate }: Props) {
  const { t, i18n } = useTranslation('home');
  const { onScroll: onTabBarScroll, bottomSpace: tabBarSpace } = useTabBarScroll();
  const { width: screenWidth } = useWindowDimensions();
  const [containerWidth, setContainerWidth] = React.useState(screenWidth);
  // 배너 이미지는 폰 카드 폭에서 오른쪽 위에 그림이 오도록 만든다. 웹처럼 화면이 넓을 때 카드를 그대로 넓히면
  // 이미지가 커지면서 위아래가 잘리고 그림이 가운데로 몰려 보여서, 카드는 큰 폰 폭까지만 넓히고 양옆에 다음 배너를 더 보여준다
  const cardSlot = Math.min(
    containerWidth - (CAROUSEL_PEEK + CAROUSEL_GAP / 2) * 2,
    BANNER_MAX_CARD_WIDTH + CAROUSEL_GAP
  );
  const carouselOffset = (containerWidth - cardSlot) / 2;

  const [banners, setBanners] = React.useState<Banner[]>([]);
  const [bannersLoading, setBannersLoading] = React.useState(false);
  const [currentBannerIndex, setCurrentBannerIndex] = React.useState(0);
  const isBannerDraggingRef = React.useRef(false);
  const [selectedNoticeCategory, setSelectedNoticeCategory] = React.useState<NoticeCategory>('all');
  const [notices, setNotices] = React.useState<Notice[]>([]);
  const [noticesLoading, setNoticesLoading] = React.useState(false);
  const [hotNotices, setHotNotices] = React.useState<HotNotice[]>([]);
  const [hotNoticesLoading, setHotNoticesLoading] = React.useState(false);
  const [hotBoards, setHotBoards] = React.useState<Board[]>([]);
  const [hotBoardsLoading, setHotBoardsLoading] = React.useState(false);
  const [boards, setBoards] = React.useState<Board[]>([]);
  const [boardsLoading, setBoardsLoading] = React.useState(false);
  const [menus, setMenus] = React.useState<DailyMenu[]>([]);
  const [calendarDdays, setCalendarDdays] = React.useState<CalendarDday[]>([]);
  const [calendarDdaysLoading, setCalendarDdaysLoading] = React.useState(false);
  const [todayEvents, setTodayEvents] = React.useState<
    { dateLabel: string; description: string }[]
  >([]);

  React.useEffect(() => {
    setBannersLoading(true);
    getBanners()
      .then((data) => setBanners(data))
      .catch(() => setBanners([]))
      .finally(() => setBannersLoading(false));
  }, []);

  React.useEffect(() => {
    setNoticesLoading(true);
    getNotices({ category: selectedNoticeCategory, size: 5 })
      .then((res) => setNotices(res.content))
      .catch(() => setNotices([]))
      .finally(() => setNoticesLoading(false));
    // 공지 제목은 고른 언어로 번역돼 오므로 언어를 바꾸면 다시 불러온다
  }, [selectedNoticeCategory, i18n.language]);

  React.useEffect(() => {
    getMenus()
      .then((res) => setMenus(res.data))
      .catch(() => {});
  }, []);

  // 로그인 안 했거나 값이 없으면 대부분인 학생 기준으로 보여준다
  const { user } = useAuth();
  const studentType = user?.studentType ?? 'STUDENT';
  React.useEffect(() => {
    setCalendarDdaysLoading(true);
    getCalendarDdays(DDAYS_LIMIT, studentType)
      .then(setCalendarDdays)
      .catch(() => setCalendarDdays([]))
      .finally(() => setCalendarDdaysLoading(false));
  }, [studentType]);

  React.useEffect(() => {
    setHotNoticesLoading(true);
    getHotNotices({ size: HOT_NOTICES_LIMIT })
      .then((data) => setHotNotices(data))
      .catch(() => setHotNotices([]))
      .finally(() => setHotNoticesLoading(false));
  }, [i18n.language]);

  React.useEffect(() => {
    setBoardsLoading(true);
    getBoards({ size: 5 })
      .then((res) => setBoards(res.boards))
      .catch(() => setBoards([]))
      .finally(() => setBoardsLoading(false));
  }, []);

  React.useEffect(() => {
    setHotBoardsLoading(true);
    getHotBoards({ size: 2 })
      .then((data) => setHotBoards(data))
      .catch(() => setHotBoards([]))
      .finally(() => setHotBoardsLoading(false));
  }, []);

  React.useEffect(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const inRange = (e: CalendarEvent) => e.startDate <= dateStr && dateStr <= e.endDate;
    const toItem = (e: CalendarEvent) => {
      const fmt = (d: string) => d.slice(5).replace('-', '.');
      const dateLabel =
        e.startDate === e.endDate ? fmt(e.startDate) : `${fmt(e.startDate)} - ${fmt(e.endDate)}`;
      return { dateLabel, description: e.description };
    };
    getCalendar(y, m)
      .then((data) => {
        setTodayEvents([
          ...data.all.filter(inRange).map(toItem),
          ...data.undergrad.filter(inRange).map(toItem),
          ...data.graduate.filter(inRange).map(toItem),
          ...data.holiday.filter(inRange).map(toItem),
        ]);
      })
      .catch(() => {});
  }, []);

  // 현재 시각 기준으로 조식(~09:00) / 중식(~14:00) / 석식(14:00~) 결정 및 오늘 날짜 레이블 생성
  // 주말엔 학식이 없으니 다음 주 월요일 조식(다음 끼니)을 보여준다. 학교가 주말 사이 다음 주 식단을 올린다
  const { currentMealLabelKey, currentMealTimeRange, currentMealCategory } = React.useMemo(() => {
    const now = new Date();
    if (WEEKEND_DAYS_TO_MONDAY[now.getDay()]) {
      return {
        currentMealLabelKey: MEAL_LABEL_KEYS.MONDAY_BREAKFAST,
        // 카드 폭에 '월요일'과 시간이 한 줄에 다 안 들어가서 주말엔 시간을 뺀다
        currentMealTimeRange: '',
        currentMealCategory: 'BREAKFAST' as const,
      };
    }
    const hour = now.getHours() * 60 + now.getMinutes();
    let timeRange: string;
    let category: 'BREAKFAST' | 'LUNCH' | 'DINNER';
    if (hour < 9 * 60) {
      timeRange = '(08:00 - 09:00)';
      category = 'BREAKFAST';
    } else if (hour < 14 * 60) {
      timeRange = '(11:30 - 14:00)';
      category = 'LUNCH';
    } else {
      timeRange = '(17:00 - 18:30)';
      category = 'DINNER';
    }
    return {
      currentMealLabelKey: MEAL_LABEL_KEYS[category],
      currentMealTimeRange: timeRange,
      currentMealCategory: category,
    };
  }, []);

  const currentMealLabel = t(currentMealLabelKey);

  // 요일 이름이 화면 언어를 따르므로 렌더마다 만든다 (언어를 바꾸면 useTranslation이 다시 그린다)
  const todayLabel = (() => {
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const day = getShortWeekdayNames()[today.getDay()];
    return `${mm}.${dd} (${day})`;
  })();

  const noticeCategoryLabel = (category: string) => {
    const matched = NOTICE_CATEGORIES.find((option) => option.value === category);
    return matched ? t(matched.labelKey) : category;
  };
  const boardCategoryLabel = (category: string | null | undefined) => {
    const labelKey = BOARD_CATEGORY_LABEL_KEYS[category ?? ''];
    return labelKey ? t(labelKey) : category;
  };

  // menus 배열에서 오늘 날짜 + 현재 식사 카테고리에 해당하는 메뉴 항목 추출
  const todayMeals = React.useMemo(() => {
    const mealDate = new Date();
    mealDate.setDate(mealDate.getDate() + (WEEKEND_DAYS_TO_MONDAY[mealDate.getDay()] ?? 0));
    const mm = String(mealDate.getMonth() + 1).padStart(2, '0');
    const dd = String(mealDate.getDate()).padStart(2, '0');
    const dotDate = `${mm}.${dd}`;
    return (
      menus.find((m) => m.date.startsWith(dotDate) && m.menuCategory === currentMealCategory)
        ?.meals ?? []
    );
  }, [menus, currentMealCategory]);
  const mealItems = cleanMeals(todayMeals);

  // 학식 탭 평점과 같은 queryKey를 써서 캐시를 나눠 쓴다. 평가한 사람이 없으면 평점 자리에 화살표를 둔다
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const { data: currentMealRating } = useQuery({
    queryKey: ['meal-ratings', todayIso, user?.uuid ?? null],
    queryFn: () => getMealRatings(todayIso),
    select: (ratings) => ratings.find((r) => r.menuCategory === currentMealCategory),
    // 주말엔 월요일 식단을 미리 보여주는 것이라 오늘 평점을 붙이지 않는다
    enabled: mealItems.length > 0 && !WEEKEND_DAYS_TO_MONDAY[now.getDay()],
  });

  // 배너 링크가 홈 탭(다른 스와이프 화면)을 가리키는 경우, 모바일에서는 router로 이동하면
  // 헤더·탭바가 없는 화면이 렌더링되므로 onNavigate로 스와이프 전환하고, 웹은 실제 URL이 있어 그대로 이동
  function handleBannerPress(linkUrl: string) {
    // 웹에서 캐러셀 드래그 종료 시 클릭 이벤트도 함께 발생하는 문제 방지
    if (isBannerDraggingRef.current) return;

    if (Platform.OS !== 'web') {
      if (linkUrl === '/') {
        onNavigate(0);
        return;
      }
      if (linkUrl.startsWith('/meal')) {
        onNavigate(1);
        return;
      }
      if (linkUrl.startsWith('/posts')) {
        onNavigate(2);
        return;
      }
      if (linkUrl.startsWith('/notices')) {
        onNavigate(3);
        return;
      }
      if (linkUrl.startsWith('/academic-calendar')) {
        onNavigate(4);
        return;
      }
      // 명대신문(/newspaper)·명대뉴스(/news)는 스와이프 탭에서 빠져 아래에서 해당 라우트로 바로 연다
    }
    openLinkOrNavigate(linkUrl);
  }

  return (
    <ScrollView
      onScroll={onTabBarScroll}
      scrollEventThrottle={16}
      className="native:w-screen flex-1 web:w-full"
    >
      <View className="min-h-screen bg-grey-02">
        <View className="bg-white py-5">
          {(bannersLoading || banners.length > 0) && (
            <View className="items-center">
              {/* 배너 */}
              <View
                onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
                style={{ width: Platform.OS === 'web' ? '100%' : screenWidth, overflow: 'hidden' }}
              >
                <View style={{ marginLeft: carouselOffset }}>
                  {bannersLoading ? (
                    <Skeleton style={{ width: cardSlot, height: 200, borderRadius: 16 }} />
                  ) : (
                    <Carousel
                      width={cardSlot}
                      height={200}
                      style={{ overflow: 'visible' }}
                      data={banners}
                      loop
                      autoPlay
                      autoPlayInterval={3000}
                      onSnapToItem={setCurrentBannerIndex}
                      onScrollStart={() => {
                        isBannerDraggingRef.current = true;
                      }}
                      onScrollEnd={() => {
                        // 클릭 이벤트가 스크롤 종료 직후 발생하므로 약간의 지연 후 해제
                        setTimeout(() => {
                          isBannerDraggingRef.current = false;
                        }, 50);
                      }}
                      renderItem={({ item, index }: { item: Banner; index: number }) => (
                        <TouchableOpacity
                          onPress={() => handleBannerPress(item.linkUrl)}
                          activeOpacity={1}
                          accessibilityRole="button"
                          accessibilityLabel={item.title}
                          style={{
                            flex: 1,
                            marginHorizontal: CAROUSEL_GAP / 2,
                            borderRadius: 16,
                            overflow: 'hidden',
                          }}
                        >
                          <Image
                            source={{ uri: item.imageUrl }}
                            className="absolute bottom-0 left-0 right-0 top-0 z-0"
                            resizeMode="cover"
                          />
                          {/* 배너 이미지는 흰 글자가 읽히는 단색 배경으로 만든다. 위에 어두운 막을 덮으면 그림 속 흰 카드·아이콘이 회색으로 눌려 흐려 보여서 덮지 않는다 */}

                          <View className="absolute bottom-0 left-0 right-0 top-0 z-20 justify-end p-4">
                            <View className="p-2">
                              <View className="self-start rounded-md bg-blue-05 px-1 py-0.5">
                                <Text className="text-blue-35 text-caption01">{item.category}</Text>
                              </View>
                              {/* TODO: 텍스트 스타일 적용해야함 */}
                              <Text
                                className="mt-3 text-[20px] font-bold text-white"
                                numberOfLines={2}
                              >
                                {item.title}
                              </Text>
                              <Text className="mt-0.5 text-blue-05 text-body04" numberOfLines={1}>
                                {item.oneLineIntro}
                              </Text>
                            </View>
                          </View>
                          {/* n/N은 배경 없이 글자와 옅은 그림자만 오른쪽 위에 둔다. 배너 이미지는 이 자리를 비워 두고 그린다 */}
                          <View className="absolute right-4 top-4 z-20 px-2 py-0.5">
                            <Text
                              className="text-white text-caption02"
                              style={{
                                textShadowColor: 'rgba(0, 0, 0, 0.35)',
                                textShadowOffset: { width: 0, height: 1 },
                                textShadowRadius: 3,
                              }}
                            >
                              {index + 1}/{banners.length}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      )}
                    />
                  )}
                </View>
              </View>
              {/* 배너 인디케이터 */}
              {!bannersLoading && (
                <View className="mt-2 flex-row items-center gap-2">
                  {banners.map((_, i) => (
                    <View
                      key={i}
                      className={`h-1 w-1 rounded-full ${i === currentBannerIndex ? 'bg-blue-20' : 'bg-grey-20'}`}
                    />
                  ))}
                </View>
              )}
            </View>
          )}

          <View className="mt-3 flex-row gap-4 px-4">
            {/* 학식 */}
            <TouchableOpacity
              onPress={() => onNavigate(1)}
              className="flex-[4] gap-2.5 rounded-xl bg-blue-02 px-3.5 py-4"
              accessibilityRole="button"
              accessibilityLabel={t('allScreen.viewMealMenu', { meal: currentMealLabel })}
            >
              <View className="flex-row items-center gap-1.5">
                <Text className="text-black text-body04">{currentMealLabel}</Text>
                <Text className="text-grey-60 text-caption02">
                  {currentMealTimeRange.replace(/[()]/g, '')}
                </Text>
                {currentMealRating && currentMealRating.count > 0 ? (
                  <View className="ml-auto flex-row items-center gap-0.5">
                    <RatingStarIcon size={14} className="text-star" />
                    <Text className="text-black text-caption01">
                      {currentMealRating.average.toFixed(1)}
                    </Text>
                  </View>
                ) : (
                  <ArrowRightIcon size={16} className="ml-auto text-grey-40" />
                )}
              </View>
              {mealItems.length > 0 ? (
                // 메뉴는 줄이지 않고 모두 보여준다. 카드 높이는 메뉴 길이를 따르고, 옆 학사일정 카드가 그 높이에 맞춰 펼쳐진다
                <View className="flex-row flex-wrap gap-1.5">
                  {mealItems.map((meal, index) => (
                    <View key={index} className="max-w-full rounded-[6px] bg-white px-[7px] py-1">
                      <Text className="text-[13px] leading-[19.5px] text-black" numberOfLines={1}>
                        {meal}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text className="text-grey-40 text-caption02">{t('meal.noMenu')}</Text>
              )}
            </TouchableOpacity>

            {/* 학사일정: 누르면 학사일정 탭으로. 디데이와 일정 이름을 한 줄에 두고, 줄 간격은 고정한 채 학식 카드 높이 안에서 위아래 가운데에 둔다
                (두 줄씩 쓰면 학식 메뉴가 짧은 날에도 이 카드 때문에 줄 전체가 높아져 학식 카드 아래가 빈다.
                높이에 맞춰 펼치면 메뉴가 많은 날 일정 사이가 크게 벌어져 날마다 모양이 달라진다) */}
            <TouchableOpacity
              onPress={() => onNavigate(4)}
              className="flex-[3] justify-center gap-3 rounded-xl bg-blue-02 px-3.5 py-4"
              accessibilityRole="button"
              accessibilityLabel={t('allScreen.viewAcademicCalendar')}
            >
              {calendarDdaysLoading ? (
                Array.from({ length: DDAYS_LIMIT }).map((_, index) => (
                  <Skeleton key={index} className="h-4 w-full rounded" />
                ))
              ) : calendarDdays.length > 0 ? (
                calendarDdays.map((item, index) => (
                  <Text key={index} className="text-grey-80 text-caption02" numberOfLines={1}>
                    <Text className="text-blue-15 text-caption03">
                      {formatDdayValue(item.ddayValue)}
                    </Text>{' '}
                    {stripAudienceTags(item.eventName)}
                  </Text>
                ))
              ) : (
                <View className="flex-1 justify-center">
                  <Text className="text-grey-40 text-caption02">
                    {t('allScreen.noUpcomingEvents')}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* HOT 공지사항 */}
        <View className="mt-6 flex-row items-center gap-1 px-4">
          <FireIcon />
          <Text className="text-black text-title03">{t('allScreen.hotNotices')}</Text>
        </View>
        <Text className="px-4 text-grey-60 text-caption02">
          {t('allScreen.hotNoticesDescription')}
        </Text>
        <View className="mx-4 mt-3 rounded-xl bg-white py-1">
          {hotNoticesLoading
            ? Array.from({ length: HOT_NOTICES_LIMIT }).map((_, i) => (
                <View key={i} className="flex-row items-center gap-1 px-4 py-3">
                  <Skeleton className="h-4 w-10 rounded" />
                  <Skeleton className="h-4 flex-1 rounded" />
                  <Skeleton className="h-4 w-10 rounded" />
                </View>
              ))
            : hotNotices.map((item, index) => {
                const d = new Date(item.date);
                const dateLabel = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
                return (
                  <TouchableOpacity
                    key={index}
                    className="flex-row items-center gap-1 px-4 py-3"
                    onPress={() => openLink(item.link)}
                  >
                    <Text className="text-black text-body04" numberOfLines={1}>
                      {noticeCategoryLabel(item.category)}
                    </Text>
                    <Text className="flex-1 text-black text-body05" numberOfLines={1}>
                      {moveNoticeTitleTagsToEnd(item.title)}
                    </Text>
                    <Text className="text-grey-30 text-caption04">{dateLabel}</Text>
                  </TouchableOpacity>
                );
              })}
        </View>

        {/* 공지사항 */}
        <View className="mt-8">
          <View className="flex-row items-center justify-between">
            <Text className="ms-4 text-black text-title03">{t('tabs.notices')}</Text>
            <TouchableOpacity
              onPress={() => onNavigate(3)}
              className="me-3.5"
              accessibilityRole="button"
              accessibilityLabel={t('allScreen.moreNotices')}
            >
              <ArrowRightIcon size={20} className="text-grey-60" />
            </TouchableOpacity>
          </View>
          <View className="mt-3">
            <CategoryFilter
              categories={NOTICE_CATEGORIES.map((option) => t(option.labelKey))}
              selected={noticeCategoryLabel(selectedNoticeCategory)}
              onSelect={(label) =>
                setSelectedNoticeCategory(
                  NOTICE_CATEGORIES.find((option) => t(option.labelKey) === label)?.value ?? 'all'
                )
              }
              paddingHorizontal={16}
              nestedScrollEnabled
            />
          </View>
          <View className="relative mx-4 mt-2 rounded-xl bg-white py-1">
            {notices.map((item, index) => (
              <TouchableOpacity
                key={index}
                className="flex-row items-center gap-1 px-4 py-3"
                onPress={() => openLink(item.link)}
              >
                <Text className="text-black text-body04" numberOfLines={1}>
                  {noticeCategoryLabel(item.category)}
                </Text>
                <Text className="flex-1 text-black text-body05" numberOfLines={1}>
                  {moveNoticeTitleTagsToEnd(item.title)}
                </Text>
                <Text className="text-grey-30 text-caption04" numberOfLines={1}>
                  {formatTimeAgo(item.date)}
                </Text>
              </TouchableOpacity>
            ))}
            {noticesLoading && (
              <View className="absolute inset-0 items-center justify-center">
                <ActivityIndicator />
              </View>
            )}
          </View>
        </View>

        {/* 학식 섹션: 상단 학사일정 옆 학식 카드가 대신 보여주고 있어 숨겨 둔다. 이 위치로 되돌릴 수 있어 코드는 남긴다
        <TouchableOpacity
          onPress={() => onNavigate(1)}
          className="mx-4 mt-8 gap-2.5 rounded-xl bg-white px-4 py-5"
        >
          <View className="flex-row items-center gap-2">
            <Text className="text-black text-body02">{currentMealLabel}</Text>
            <Text className="text-grey-60 text-caption02">{currentMealTimeRange}</Text>
          </View>
          <View className="flex-row flex-wrap gap-1.5">
            {todayMeals.length > 0 ? (
              todayMeals.map((meal) => (
                <View key={meal} className="rounded-[6px] bg-grey-02 px-1 py-0.5">
                  <Text className="text-grey-80 text-body05">{meal}</Text>
                </View>
              ))
            ) : (
              <Text className="text-grey-40 text-body05">식단 정보가 없습니다.</Text>
            )}
          </View>
        </TouchableOpacity>
        */}

        {/* 학사일정 */}
        <View className="mt-8">
          <View className="flex-row items-center justify-between">
            <Text className="ms-4 text-black text-title03">{t('tabs.academicCalendar')}</Text>
            <TouchableOpacity
              onPress={() => onNavigate(4)}
              className="me-3.5"
              accessibilityRole="button"
              accessibilityLabel={t('allScreen.moreAcademicCalendar')}
            >
              <ArrowRightIcon size={20} className="text-grey-60" />
            </TouchableOpacity>
          </View>
          <View className="mx-4 mt-3 rounded-xl bg-white">
            <Text className="border-b border-grey-02 px-4 pb-1 pt-2 text-mju-primary text-body02">
              {todayLabel}
            </Text>
            <View>
              {todayEvents.length === 0 ? (
                <Text className="px-5 py-2 text-grey-30 text-caption02">
                  {t('allScreen.noEventsToday')}
                </Text>
              ) : (
                todayEvents.map((item, index) => (
                  <View key={index} className="flex-row items-start gap-2 px-4 py-3">
                    <Text className="w-[80px] text-grey-40 text-caption02">{item.dateLabel}</Text>
                    <Text className="flex-1 text-black text-caption02" numberOfLines={2}>
                      {item.description}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </View>
        </View>

        {/* HOT 게시판 */}
        <View className="mt-8 flex-row items-center gap-1 px-4">
          <StarIcon />
          <Text className="text-black text-title03">{t('allScreen.hotBoard')}</Text>
        </View>
        <Text className="px-4 text-grey-60 text-caption02">
          {t('allScreen.hotBoardDescription')}
        </Text>
        <View className="mx-4 mt-3 rounded-xl bg-white py-1">
          {hotBoardsLoading
            ? Array.from({ length: 2 }).map((_, i) => (
                <View key={i} className="gap-2 px-4 pb-2 pt-3">
                  <View className="flex-row gap-1">
                    <Skeleton className="h-4 w-16 rounded" />
                    <Skeleton className="h-4 flex-1 rounded" />
                  </View>
                  <View className="flex-row items-center gap-1">
                    <Skeleton className="h-3 w-10 rounded" />
                    <Skeleton className="h-3 w-12 rounded" />
                    <Skeleton className="h-3 w-12 rounded" />
                  </View>
                </View>
              ))
            : hotBoards.map((item, index) => {
                const d = new Date(item.createdAt);
                const dateLabel = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
                return (
                  <Link key={index} href={`/posts/${item.uuid}`} asChild>
                    <TouchableOpacity className="gap-2 px-4 pb-2 pt-3">
                      <View className="flex-row gap-1">
                        <Text className="text-black text-body04" numberOfLines={1}>
                          {boardCategoryLabel(item.communityCategory)}
                        </Text>
                        <Text className="flex-1 text-black text-body05" numberOfLines={1}>
                          {item.title}
                        </Text>
                      </View>
                      <View className="flex-row items-center">
                        <Text className="flex-1 text-grey-30 text-caption04">{dateLabel}</Text>
                        <HeartIcon className="text-blue-10" />
                        <Text className="ms-1 text-grey-40 text-caption02">{item.likeCount}</Text>
                        <ChatBubbleIcon className="ms-2 text-blue-10" />
                        <Text className="ms-1 text-grey-40 text-caption02">
                          {item.commentCount}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </Link>
                );
              })}
        </View>

        {/* 게시판 */}
        <View className="mb-9 mt-8">
          <View className="flex-row items-center justify-between">
            <Text className="ms-4 text-black text-title03">{t('tabs.board')}</Text>
            <TouchableOpacity
              onPress={() => onNavigate(2)}
              className="me-3.5"
              accessibilityRole="button"
              accessibilityLabel={t('allScreen.moreBoard')}
            >
              <ArrowRightIcon size={20} className="text-grey-60" />
            </TouchableOpacity>
          </View>
          <View className="mx-4 mt-3 rounded-xl bg-white py-1">
            {boardsLoading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <View key={i} className="gap-2 px-4 pb-2 pt-3">
                    <View className="flex-row gap-1">
                      <Skeleton className="h-4 w-16 rounded" />
                      <Skeleton className="h-4 flex-1 rounded" />
                    </View>
                    <View className="flex-row items-center gap-1">
                      <Skeleton className="h-3 w-10 rounded" />
                      <Skeleton className="h-3 w-12 rounded" />
                      <Skeleton className="h-3 w-12 rounded" />
                    </View>
                  </View>
                ))
              : boards.map((item) => {
                  const d = new Date(item.createdAt);
                  const dateLabel = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
                  return (
                    <Link key={item.uuid} href={`/posts/${item.uuid}`} asChild>
                      <TouchableOpacity className="gap-2 px-4 pb-2 pt-3">
                        <View className="flex-row gap-1">
                          <Text className="text-black text-body04">
                            {boardCategoryLabel(item.communityCategory)}
                          </Text>
                          <Text className="flex-1 text-black text-body05" numberOfLines={1}>
                            {item.title}
                          </Text>
                        </View>
                        <View className="flex-row items-center">
                          <Text className="flex-1 text-grey-30 text-caption04">{dateLabel}</Text>
                          <HeartIcon className="ms-3 text-blue-10" />
                          <Text className="ms-1 text-grey-40 text-caption02">{item.likeCount}</Text>
                          <ChatBubbleIcon className="ms-2 text-blue-10" />
                          <Text className="ms-1 text-grey-40 text-caption02">
                            {item.commentCount}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    </Link>
                  );
                })}
          </View>
        </View>
      </View>
      {/* 화면 위에 떠 있는 탭바에 마지막 내용이 가리지 않게 푸터가 그만큼 여백을 둔다 */}
      <Footer bottomSpace={tabBarSpace} />
    </ScrollView>
  );
}
