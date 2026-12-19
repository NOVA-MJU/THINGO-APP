import { getNews, type NewsCategory, type NewsItem } from '@/api/news';
import { Footer } from '@/components/footer';
import { CategoryFilter } from '@/components/ui/category-filter';
import { Pagination } from '@/components/ui/pagination';
import { Text } from '@/components/ui/text';
import { openLink } from '@/lib/open-link';
import { parseUTCDate } from '@/lib/utils';
import { format } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, ScrollView, TouchableOpacity, View } from 'react-native';
import { useTabBarScroll } from '@/hooks/useTabBarScroll';

// 주소의 category 파라미터 값(param)과 서버에 보내는 값(value). 전체는 파라미터를 비운다
const CATEGORIES = [
  { param: 'ALL', value: null, labelKey: 'newspaper.categories.all' },
  { param: 'REPORT', value: 'REPORT', labelKey: 'newspaper.categories.report' },
  { param: 'SOCIETY', value: 'SOCIETY', labelKey: 'newspaper.categories.society' },
] as const satisfies readonly { param: string; value: NewsCategory; labelKey: string }[];

type CategoryParam = (typeof CATEGORIES)[number]['param'];

// 예전 주소는 category에 한글 이름을 넣었다. 이미 공유된 링크도 같은 분류로 열리게 한다
// i18n-ignore-start
const LEGACY_CATEGORY_PARAMS: Record<string, CategoryParam> = {
  전체: 'ALL',
  보도: 'REPORT',
  사회: 'SOCIETY',
};
// i18n-ignore-end

function findCategory(param: string | undefined) {
  const normalizedParam = LEGACY_CATEGORY_PARAMS[param ?? ''] ?? param;
  return CATEGORIES.find((option) => option.param === normalizedParam) ?? CATEGORIES[0];
}

export default function NewspaperScreen() {
  const { t } = useTranslation('home');
  const router = useRouter();
  const { category, page } = useLocalSearchParams<{ category?: string; page?: string }>();

  const selectedCategory = findCategory(category);
  const currentPage = Number(page ?? '1');

  const scrollRef = React.useRef<ScrollView>(null);
  const { onScroll: onTabBarScroll, bottomSpace: tabBarSpace } = useTabBarScroll();
  const [articles, setArticles] = React.useState<NewsItem[]>([]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(false);

  // 페이지 변경 시 상단으로 스크롤
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [currentPage]);

  // 데이터 조회
  React.useEffect(() => {
    setLoading(true);
    getNews({
      category: selectedCategory.value,
      page: currentPage - 1,
      size: 5,
    })
      .then((res) => {
        setArticles(res.content);
        setTotalPages(res.totalPages);
      })
      .catch(() => setArticles([]))
      .finally(() => setLoading(false));
  }, [selectedCategory, currentPage]);

  const handleCategorySelect = (label: string) => {
    const nextCategory = CATEGORIES.find((option) => t(option.labelKey) === label) ?? CATEGORIES[0];
    router.setParams({ category: nextCategory.param, page: '1' });
  };

  return (
    <ScrollView
      ref={scrollRef}
      onScroll={onTabBarScroll}
      scrollEventThrottle={16}
      className="native:w-screen flex-1 bg-grey-02 web:w-full"
      contentContainerClassName="flex-grow"
    >
      <View className="pt-4">
        <CategoryFilter
          categories={CATEGORIES.map((option) => t(option.labelKey))}
          selected={t(selectedCategory.labelKey)}
          onSelect={handleCategorySelect}
        />
      </View>
      <View className="relative flex-1 gap-2 px-4 pt-2.5">
        {articles.map((article, index) => (
          <TouchableOpacity key={index} onPress={() => openLink(article.link)}>
            <View className="flex-row gap-4 rounded-xl bg-white p-4">
              <Image
                source={
                  article.imageUrl
                    ? { uri: article.imageUrl }
                    : require('@/assets/news-default-thumbnail.jpg')
                }
                className="aspect-square w-[110px] rounded border border-grey-10 bg-white"
              />
              <View className="flex-1">
                <Text className="text-black text-body02" numberOfLines={1}>
                  {article.title}
                </Text>
                <Text className="mt-0.5 text-black text-body05" numberOfLines={2}>
                  {article.summary}
                </Text>
                <Text className="mt-0.5 text-grey-30 text-caption01" numberOfLines={1}>
                  {article.reporter}
                </Text>
                <Text className="text-grey-30 text-caption04" numberOfLines={1}>
                  {format(parseUTCDate(article.date), 'yyyy.MM.dd')}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
        {!loading && articles.length === 0 && (
          <View className="items-center py-16">
            <Text className="text-grey-30 text-body05">{t('newspaper.empty')}</Text>
          </View>
        )}
        {loading && (
          <View className="absolute inset-0 items-center justify-center">
            <ActivityIndicator />
          </View>
        )}
      </View>
      <View className="pb-14 pt-6">
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(p) => router.setParams({ page: String(p) })}
        />
      </View>
      {/* 화면 위에 떠 있는 탭바에 마지막 내용이 가리지 않게 푸터가 그만큼 여백을 둔다 */}
      <Footer bottomSpace={tabBarSpace} />
    </ScrollView>
  );
}
