import { getBroadcasts, type BroadcastItem, type BroadcastSource } from '@/api/broadcast';
import { Footer } from '@/components/footer';
import { CategoryFilter } from '@/components/ui/category-filter';
import { Pagination } from '@/components/ui/pagination';
import { Text } from '@/components/ui/text';
import { YoutubeEmbed } from '@/components/youtube-embed';
import { openLink } from '@/lib/open-link';
import { formatTimeAgo } from '@/lib/utils';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native';
import { useTabBarScroll } from '@/hooks/useTabBarScroll';

const SOURCE_OPTIONS = [
  { value: 'ALL', labelKey: 'news.sources.all' },
  { value: 'OFFICIAL', labelKey: 'news.sources.official' },
  { value: 'BROADCAST', labelKey: 'news.sources.broadcast' },
] as const satisfies readonly { value: BroadcastSource; labelKey: string }[];

type SourceOptionValue = (typeof SOURCE_OPTIONS)[number]['value'];

// 예전 주소는 source에 한글 이름을 넣었다. 이미 공유된 링크도 같은 출처로 열리게 한다
// i18n-ignore-start
const LEGACY_SOURCE_PARAMS: Record<string, SourceOptionValue> = {
  전체: 'ALL',
  명지대학교: 'OFFICIAL',
  명대방송국: 'BROADCAST',
};
// i18n-ignore-end

function toSourceOptionValue(param: string | undefined): SourceOptionValue {
  const matched = SOURCE_OPTIONS.find((option) => option.value === param)?.value;
  return matched ?? LEGACY_SOURCE_PARAMS[param ?? ''] ?? 'ALL';
}

export default function NewsScreen() {
  const { t } = useTranslation('home');
  const router = useRouter();
  const { source, page } = useLocalSearchParams<{ source?: string; page?: string }>();
  const selectedSource = toSourceOptionValue(source);
  const currentPage = Number(page ?? '1');

  const scrollRef = React.useRef<ScrollView>(null);
  const { onScroll: onTabBarScroll, bottomSpace: tabBarSpace } = useTabBarScroll();
  const [broadcasts, setBroadcasts] = React.useState<BroadcastItem[]>([]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    setLoading(true);
    getBroadcasts({
      source: selectedSource,
      page: currentPage - 1,
      size: 5,
    })
      .then((res) => {
        setBroadcasts(res.content);
        setTotalPages(res.totalPages);
      })
      .catch(() => {
        setBroadcasts([]);
        setTotalPages(1);
      })
      .finally(() => setLoading(false));
  }, [selectedSource, currentPage]);

  function handleSourceSelect(label: string) {
    const nextSource =
      SOURCE_OPTIONS.find((option) => t(option.labelKey) === label)?.value ?? 'ALL';
    router.setParams({ source: nextSource, page: '1' });
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  function handlePageChange(p: number) {
    router.setParams({ page: String(p) });
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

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
          categories={SOURCE_OPTIONS.map((option) => t(option.labelKey))}
          selected={t(
            SOURCE_OPTIONS.find((option) => option.value === selectedSource)?.labelKey ??
              'news.sources.all'
          )}
          onSelect={handleSourceSelect}
        />
      </View>
      <View className="relative flex-1 gap-4 p-5">
        {broadcasts.map((item, index) => {
          const videoId = new URL(item.url).searchParams.get('v') ?? '';
          return (
            <View key={index}>
              <View className="flex-5 overflow-hidden rounded-t-xl">
                <YoutubeEmbed videoId={videoId} height={192} />
              </View>
              <TouchableOpacity onPress={() => openLink(item.url)}>
                <View className="flex-2 gap-0.5 rounded-b-xl bg-white px-4 py-2">
                  <View style={{ minHeight: 48 }}>
                    <Text className="text-black text-body02" numberOfLines={2}>
                      {item.title}
                    </Text>
                  </View>
                  <Text className="text-grey-30 text-caption04" numberOfLines={1}>
                    {formatTimeAgo(item.publishedAt)}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          );
        })}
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
        className="pb-9 pt-1"
      />
      {/* 화면 위에 떠 있는 탭바에 마지막 내용이 가리지 않게 푸터가 그만큼 여백을 둔다 */}
      <Footer bottomSpace={tabBarSpace} />
    </ScrollView>
  );
}
