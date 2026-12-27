import { ArrowRightIcon } from '@/components/icons';
import { Text } from '@/components/ui/text';
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarScroll } from '@/hooks/useTabBarScroll';

// i18n-ignore-start: 웹 SEO 문구는 한국어 검색 색인을 위해 한국어로 둔다
const PAGE_TITLE = '전체 카테고리 | 띵고 Thingo';
const PAGE_DESCRIPTION = '띵고의 모든 기능을 한눈에. 필요한 정보로 바로 이동해보세요!';
// i18n-ignore-end

export default function CategoryScreen() {
  const { t } = useTranslation('navigation');
  const { onScroll: onTabBarScroll, bottomSpace: tabBarSpace } = useTabBarScroll();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  // 모바일은 홈 탭이 '/' 싱글 페이지 + tab 쿼리파라미터(스와이프 뷰)로 동작하고,
  // 웹은 탭마다 URL이 따로 있어서 플랫폼별로 이동 방식을 분기해야 함
  const goToHomeTab = (tab: string, webPathname: string, extraParams?: Record<string, string>) => {
    if (Platform.OS === 'web') {
      router.navigate({ pathname: webPathname, params: extraParams } as any);
    } else {
      router.navigate({ pathname: '/', params: { tab, ...extraParams } } as any);
    }
  };

  return (
    <>
      {Platform.OS === 'web' && (
        <Head>
          <title>{PAGE_TITLE}</title>
          <meta name="description" content={PAGE_DESCRIPTION} />
          <meta property="og:title" content={PAGE_TITLE} />
          <meta property="og:description" content={PAGE_DESCRIPTION} />
        </Head>
      )}
      <ScrollView
        onScroll={onTabBarScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom, paddingTop: insets.top }}
      >
        <Text className="px-4 pb-2 pt-5 text-black text-title01">
          {t('categoriesScreen.title')}
        </Text>
        <Text className="px-5 py-2.5 text-blue-35 text-body02">Information</Text>
        <View>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => router.navigate('/maps')}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.myongjiMap')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => goToHomeTab('notices', '/notices')}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.notices')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => goToHomeTab('academic-calendar', '/academic-calendar')}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.academicCalendar')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => goToHomeTab('meal', '/meal')}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.meal')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => goToHomeTab('newspaper', '/newspaper')}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.newspaper')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => goToHomeTab('news', '/news')}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.news')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
        </View>
        <View className="my-2 h-[1px] bg-grey-02" />
        <Text className="px-5 py-2.5 text-blue-35 text-body02">Community</Text>
        <View>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => goToHomeTab('board', '/posts', { boardCategory: 'info' })}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.infoBoard')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-row items-center px-5 py-2.5 hover:bg-blue-05"
            onPress={() => goToHomeTab('board', '/posts', { boardCategory: 'free' })}
          >
            <Text className="flex-1 text-black text-body05">{t('menu.freeBoard')}</Text>
            <ArrowRightIcon className="text-grey-20" size={20} />
          </TouchableOpacity>
        </View>
        {/* 화면 위에 떠 있는 탭바에 마지막 내용이 가리지 않게 둔 여백 */}
        <View style={{ height: tabBarSpace }} />
      </ScrollView>
    </>
  );
}
