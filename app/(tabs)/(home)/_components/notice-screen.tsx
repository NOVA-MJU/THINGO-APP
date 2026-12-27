import { CategoryFilter } from '@/components/ui/category-filter';
import { Pagination } from '@/components/ui/pagination';
import { Text } from '@/components/ui/text';
import { openLink } from '@/lib/open-link';
import { parseUTCDate } from '@/lib/utils';
import { format } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native';
import { Footer } from '@/components/footer';
import { getNotices, type Notice, type NoticeCategory } from '@/api/notices';
import { useTabBarScroll } from '@/hooks/useTabBarScroll';

const CATEGORIES = [
  { labelKey: 'noticeCategories.all', value: 'all' },
  { labelKey: 'noticeCategories.general', value: 'general' },
  { labelKey: 'noticeCategories.academic', value: 'academic' },
  { labelKey: 'noticeCategories.scholarship', value: 'scholarship' },
  { labelKey: 'noticeCategories.career', value: 'career' },
  { labelKey: 'noticeCategories.activity', value: 'activity' },
  { labelKey: 'noticeCategories.rule', value: 'rule' },
] as const satisfies readonly { labelKey: string; value: NoticeCategory }[];

export default function NoticeScreen() {
  const { t, i18n } = useTranslation('home');
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string; page?: string }>();

  const categoryValue = (params.category as NoticeCategory) ?? 'all';
  const currentPage = Number(params.page ?? '1');
  const categoryLabel = (category: string) => {
    const matched = CATEGORIES.find((option) => option.value === category);
    return matched ? t(matched.labelKey) : category;
  };
  const selectedCategory = categoryLabel(categoryValue);

  const scrollRef = React.useRef<ScrollView>(null);
  const { onScroll: onTabBarScroll, bottomSpace: tabBarSpace } = useTabBarScroll();
  const [notices, setNotices] = React.useState<Notice[]>([]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(false);

  // 페이지 변경 시 상단으로 스크롤
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [currentPage]);

  // 데이터 조회
  React.useEffect(() => {
    setLoading(true);
    getNotices({
      category: categoryValue,
      page: currentPage - 1,
      size: 10,
    })
      .then((res) => {
        setNotices(res.content);
        setTotalPages(res.totalPages);
      })
      .catch(() => setNotices([]))
      .finally(() => setLoading(false));
    // 공지 제목은 고른 언어로 번역돼 오므로 언어를 바꾸면 다시 불러온다
  }, [categoryValue, currentPage, i18n.language]);

  const handleCategorySelect = (label: string) => {
    const value = CATEGORIES.find((option) => t(option.labelKey) === label)?.value ?? 'all';
    router.setParams({ category: value, page: '1' });
  };

  const handlePageChange = (page: number) => {
    router.setParams({ page: String(page) });
  };

  return (
    <ScrollView
      ref={scrollRef}
      onScroll={onTabBarScroll}
      scrollEventThrottle={16}
      className="native:w-screen flex-1 web:w-full"
      contentContainerStyle={{ flexGrow: 1 }}
    >
      <View className="mt-4">
        <CategoryFilter
          categories={CATEGORIES.map((option) => t(option.labelKey))}
          selected={selectedCategory}
          onSelect={handleCategorySelect}
          nestedScrollEnabled
        />
      </View>

      <View className="relative mt-2.5 flex-1 border-t border-grey-02">
        {notices.map((notice, index) => (
          <TouchableOpacity key={index} onPress={() => openLink(notice.link)}>
            <View className="flex w-full flex-col gap-1 border-b border-grey-02 px-4 py-2.5">
              <Text className="text-blue-15 text-caption01">{categoryLabel(notice.category)}</Text>
              <Text className="text-black text-body05">{notice.title}</Text>
              <Text className="text-grey-30 text-caption04">
                {format(parseUTCDate(notice.date), 'yyyy.MM.dd')}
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

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={handlePageChange}
        className="mb-9 mt-6"
      />
      {/* 화면 위에 떠 있는 탭바에 마지막 내용이 가리지 않게 푸터가 그만큼 여백을 둔다 */}
      <Footer bottomSpace={tabBarSpace} />
    </ScrollView>
  );
}
