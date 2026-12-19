import { NotificationIcon, SearchIcon, ThingoLogoSmall } from '@/components/icons';
import Sidebar from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { TabBar } from '@/components/ui/tab-bar';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useNotificationBadge } from '@/hooks/useNotificationBadge';
import { Link, Slot, Stack, router, usePathname } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TAB_LABEL_KEYS = [
  'tabs.all',
  'tabs.meal',
  'tabs.board',
  'tabs.notices',
  'tabs.academicCalendar',
] as const;
const TAB_PATHS = ['/', '/meal', '/posts', '/notices', '/academic-calendar'];
const TAB_SLUGS = ['', 'meal', 'posts', 'notices', 'academic-calendar'];

function WebHomeLayout() {
  const { t } = useTranslation(['home', 'common']);
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [sidebarVisible, setSidebarVisible] = React.useState(false);
  const [notificationDialogVisible, setNotificationDialogVisible] = React.useState(false);
  const hasUnreadNotification = useNotificationBadge();

  // 헤더 알림 버튼 클릭
  const handleNotificationPress = () => {
    if (!user) {
      setNotificationDialogVisible(true);
    } else {
      router.push('/notifications');
    }
  };

  const activeIndex = (() => {
    const slug = pathname.split('/').filter(Boolean).at(-1) ?? '';
    const idx = TAB_SLUGS.indexOf(slug);
    return idx === -1 ? 0 : idx;
  })();

  const tabLabels = React.useMemo(() => TAB_LABEL_KEYS.map((labelKey) => t(labelKey)), [t]);
  const currentTab = tabLabels[activeIndex] ?? tabLabels[0];

  const handleTabPress = (index: number) => {
    router.replace(TAB_PATHS[index] as any);
  };

  return (
    <>
      <Sidebar
        visible={sidebarVisible}
        onClose={() => setSidebarVisible(false)}
        onNavigate={handleTabPress}
      />

      {/* 앱 헤더 */}
      <View style={{ paddingTop: insets.top }}>
        <View className="h-15 flex-row items-center px-3 pb-1 pt-2">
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
      <TabBar tabs={tabLabels} currentTab={currentTab} onTabPress={handleTabPress} />

      {/* 컨텐츠 */}
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />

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

export default function HomeLayout() {
  if (Platform.OS !== 'web') {
    return <Slot />;
  }
  return <WebHomeLayout />;
}
