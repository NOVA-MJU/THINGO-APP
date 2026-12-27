import { NotificationIcon, SearchIcon, ThingoLogoSmall } from '@/components/icons';
import Sidebar from '@/components/sidebar';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Text } from '@/components/ui/text';
import { useAlarmAccess } from '@/hooks/useAlarmAccess';
import { setTabBarHidden } from '@/hooks/useTabBarScroll';
import { Link, router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Dimensions, Keyboard, Platform, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NoticeBoardScreen } from './_components/notice-board-page';
import AllScreen from './_components/all-screen';
import MealScreen from './_components/meal-screen';
import NoticeScreen from './_components/notice-screen';
import AcademicCalendarScreen from './_components/academic-calendar-screen';
import { Button } from '@/components/ui/button';
import { TabBar } from '@/components/ui/tab-bar';
import { useNotificationBadge } from '@/hooks/useNotificationBadge';

const { width } = Dimensions.get('window');
// 명대신문·명대뉴스는 탭에서 뺐다. 화면은 /newspaper, /news 라우트로 남아 있어 주소로는 열린다
const TAB_LABEL_KEYS = [
  'tabs.all',
  'tabs.meal',
  'tabs.board',
  'tabs.notices',
  'tabs.academicCalendar',
] as const;
const TAB_PATHS = ['/', '/meal', '/posts', '/notices', '/academic-calendar'];
// 모바일에서 `tab` 쿼리 파라미터로 넘어오는 값 (TABS와 인덱스 대응). 웹 라우트 슬러그(TAB_PATHS)와
// 별개로 관리하는 이유는 게시판이 이미 'board'라는 값으로 여러 화면(posts/[postId] 등)에서 쓰이고 있어서
const TAB_QUERY_SLUGS = ['', 'meal', 'board', 'notices', 'academic-calendar'];
const HOME_TITLE = '띵고 Thingo - 명지대학교 통합 정보 탐색 플랫폼'; // i18n-ignore: 웹 SEO 제목

export default function Screen() {
  const { t } = useTranslation(['home', 'common']);
  const { tab, scrollToAll } = useLocalSearchParams<{
    tab?: string | string[];
    scrollToAll?: string | string[];
  }>();

  const targetTab = Array.isArray(tab) ? tab[0] : tab;

  const insets = useSafeAreaInsets();
  const { canUseAlarms } = useAlarmAccess();
  const scrollRef = React.useRef<ScrollView>(null);
  const [currentTabIndex, setCurrentTabIndex] = React.useState(0);
  const tabLabels = React.useMemo(() => TAB_LABEL_KEYS.map((labelKey) => t(labelKey)), [t]);
  const [sidebarVisible, setSidebarVisible] = React.useState(false);
  const [notificationDialogVisible, setNotificationDialogVisible] = React.useState(false);
  const hasUnreadNotification = useNotificationBadge();

  // 헤더 알림 버튼 클릭
  const handleNotificationPress = () => {
    if (!canUseAlarms) {
      setNotificationDialogVisible(true);
    } else {
      router.push('/notifications');
    }
  };

  const handleTabPress = (index: number) => {
    setCurrentTabIndex(index);
    scrollRef.current?.scrollTo({ x: width * index, animated: true });
  };

  const handleScroll = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    const page = Math.round(e.nativeEvent.contentOffset.x / width);
    if (TAB_LABEL_KEYS[page]) setCurrentTabIndex(page);
  };

  React.useEffect(() => {
    if (!targetTab) return;

    const tabIndex = TAB_QUERY_SLUGS.indexOf(targetTab);
    if (tabIndex === -1) return;

    setCurrentTabIndex(tabIndex);
    scrollRef.current?.scrollTo({ x: width * tabIndex, animated: false });
  }, [targetTab]);

  // 홈 안에서 다른 탭(학식, 공지사항 등)으로 넘기면 그 화면은 맨 위에서 시작하니 숨은 탭바를 다시 보여준다
  React.useEffect(() => {
    setTabBarHidden(false);
  }, [currentTabIndex]);

  // 하단 네비게이션의 홈 탭을 다시 눌렀을 때 신호로 쓰는 값(매번 새 타임스탬프이므로
  // 이미 ALL 화면에 있어도 재클릭할 때마다 effect가 다시 실행된다)
  React.useEffect(() => {
    if (!scrollToAll) return;
    setCurrentTabIndex(0);
    scrollRef.current?.scrollTo({ x: 0, animated: true });
  }, [scrollToAll]);

  // web: 헤더·TabBar는 _layout.tsx 제공, AllScreen만 렌더링
  if (Platform.OS === 'web') {
    return (
      <>
        <Head>
          <title>{HOME_TITLE}</title>
          <meta property="og:title" content={HOME_TITLE} />
        </Head>
        <AllScreen onNavigate={(index) => router.replace(TAB_PATHS[index] as any)} />
      </>
    );
  }

  return (
    <>
      <Sidebar
        visible={sidebarVisible}
        onClose={() => setSidebarVisible(false)}
        onNavigate={handleTabPress}
      />
      {/* 앱 헤더 */}
      <View style={{ paddingTop: insets.top }}>
        <View className="h-15 w-screen flex-row items-center px-3 pb-1 pt-2">
          <TouchableOpacity
            onPress={() => handleTabPress(0)}
            accessibilityRole="button"
            accessibilityLabel={t('header.goToAllTab')}
          >
            <ThingoLogoSmall />
          </TouchableOpacity>
          <View className="flex-1 p-1.5">
            <Link href="/search" asChild>
              <TouchableOpacity className="flex-1 flex-row items-center gap-2 rounded-full bg-grey-02 px-3 py-1.5">
                <SearchIcon className="text-grey-30" />
                <Text className="text-grey-40 text-body06">{t('header.searchPlaceholder')}</Text>
              </TouchableOpacity>
            </Link>
          </View>
          <TouchableOpacity
            className="h-fit p-1"
            onPress={handleNotificationPress}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t('header.notifications')}
          >
            <NotificationIcon className="text-grey-80" showBadge={hasUnreadNotification} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 탭 네비게이션 */}
      <TabBar
        tabs={tabLabels}
        currentTab={tabLabels[currentTabIndex]}
        onTabPress={handleTabPress}
      />

      {/* 스와이프 페이지 */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        onScrollBeginDrag={Keyboard.dismiss}
        style={{ flex: 1 }}
      >
        {/* ALL */}
        <AllScreen onNavigate={handleTabPress} />

        {/* 학식 */}
        <MealScreen />

        {/* 게시판 */}
        <NoticeBoardScreen />

        {/* 공지사항 */}
        <NoticeScreen />

        {/* 학사일정 */}
        <AcademicCalendarScreen />

        {/* 명대신문 */}
        {/* 탭에서 뺐다. 화면은 /newspaper 라우트(newspaper.tsx)에 남아 있다 */}

        {/* 명대뉴스 */}
        {/* 탭에서 뺐다. 화면은 /news 라우트(news.tsx)에 남아 있다 */}
      </ScrollView>

      {/* 로그인 유도 dialog */}
      <Dialog open={notificationDialogVisible} onOpenChange={setNotificationDialogVisible}>
        <DialogContent className="w-80 items-center gap-4 p-5" showCloseButton={false}>
          <DialogTitle className="text-grey-80 text-body04">
            {t('loginRequiredDialog.message')}
          </DialogTitle>
          <View className="w-full flex-row items-center gap-2">
            <Button
              className="flex-1 py-[7.5px]"
              variant="outline"
              onPress={() => setNotificationDialogVisible(false)}
            >
              <Text>{t('common:actions.cancel')}</Text>
            </Button>
            <Button
              className="flex-1 py-[7.5px]"
              onPress={() => {
                setNotificationDialogVisible(false);
                router.push('/login');
              }}
            >
              <Text>{t('common:actions.login')}</Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </>
  );
}
