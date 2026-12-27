import {
  ArrowRightIcon,
  ChatBubbleIcon,
  CloseIcon,
  HeartIcon,
  LinkIcon,
  SearchIcon,
  XIcon,
} from '@/components/icons';
import ArrowLeft from '@/components/icons/arrow-left';
import { Skeleton } from '@/components/ui/skeleton';
import AiSummaryText from './_components/ai-summary-text';
import PlaceSection from './_components/place-section';
import { TabBar } from '@/components/ui/tab-bar';
import { Text } from '@/components/ui/text';
import {
  getAiSummary,
  getSearchAutocomplete,
  getTopSearchKeywords,
  searchAll,
  type SearchResults,
} from '@/api/search';
import { contentFadeIn } from '@/lib/motion';
import { openLink } from '@/lib/open-link';
import { parseUTCDate } from '@/lib/utils';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { YoutubeEmbed } from '@/components/youtube-embed';
import {
  ActivityIndicator,
  Image,
  FlatList,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// 탭 id는 검색 결과 키와 같다. 주소(tab 파라미터)에도 이 id가 들어가고 화면에는 TAB_LABEL_KEYS로 번역한 이름을 보여준다
type SearchTab = 'ALL' | keyof SearchResults;
const TABS: SearchTab[] = [
  'ALL',
  'communities',
  'notices',
  'calendars',
  'newspapers',
  'broadcasts',
];
const TAB_LABEL_KEYS = {
  ALL: 'tabs.all',
  communities: 'tabs.communities',
  notices: 'tabs.notices',
  calendars: 'tabs.calendars',
  newspapers: 'tabs.newspapers',
  broadcasts: 'tabs.broadcasts',
} as const satisfies Record<SearchTab, string>;
const MAX_RECENT_SEARCH_COUNT = 10;
const RECENT_SEARCHES_KEY = 'recent_searches';
const AUTOCOMPLETE_DEBOUNCE_MS = 250;
const EMPTY_RESULTS: SearchResults = {
  notices: [],
  communities: [],
  newspapers: [],
  broadcasts: [],
  calendars: [],
};

// 서버 공지 카테고리 값 -> 화면에 보여줄 이름의 번역 키
type NoticeCategoryLabelKey = `noticeCategories.${
  | 'all'
  | 'general'
  | 'academic'
  | 'scholarship'
  | 'career'
  | 'activity'
  | 'rule'}`;
const NOTICE_CATEGORY_LABEL_KEYS: Record<string, NoticeCategoryLabelKey | undefined> = {
  all: 'noticeCategories.all',
  general: 'noticeCategories.general',
  academic: 'noticeCategories.academic',
  scholarship: 'noticeCategories.scholarship',
  career: 'noticeCategories.career',
  activity: 'noticeCategories.activity',
  rule: 'noticeCategories.rule',
};

// 학교 글이 한국어라 추천 검색어는 언어와 상관없이 한국어로 검색해야 결과가 나온다
// i18n-ignore-start
const SUGGESTED_SEARCHES_BY_MONTH: Record<number, string[]> = {
  1: ['휴학', '복학', '장학금'],
  2: ['휴학', '복학', '장학금'],
  3: ['와이파이', '유고결석계', '수강정정', '등록금', '장학금'],
  7: ['휴학', '복학', '장학금'],
  8: ['휴학', '복학', '장학금'],
  9: ['와이파이', '유고결석계', '수강정정', '등록금', '장학금'],
};
// i18n-ignore-end

function useDebouncedValue<T>(value: T, delay: number) {
  const [debouncedValue, setDebouncedValue] = React.useState(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [delay, value]);

  return debouncedValue;
}

function isSearchTab(value: string | undefined): value is SearchTab {
  return TABS.some((searchTab) => searchTab === value);
}

export default function SearchScreen() {
  const { t } = useTranslation(['search', 'common']);
  const router = useRouter();
  const { q, tab } = useLocalSearchParams<{ q?: string; tab?: string }>();

  const submittedQuery = (q ?? '').trim();
  const currentTab: SearchTab = isSearchTab(tab) ? tab : TABS[0];

  const insets = useSafeAreaInsets();
  const [query, setQuery] = React.useState(submittedQuery);
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);
  const [popularSearches, setPopularSearches] = React.useState<string[]>([]);
  const [results, setResults] = React.useState<SearchResults>(EMPTY_RESULTS);
  const [isLoading, setIsLoading] = React.useState(false);
  const [hasSearchError, setHasSearchError] = React.useState(false);
  const isRecentSearchesLoaded = React.useRef(false);

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebouncedValue(trimmedQuery, AUTOCOMPLETE_DEBOUNCE_MS);
  const shouldShowAutocomplete = !!trimmedQuery && trimmedQuery !== submittedQuery;
  const shouldShowEmptyState = !trimmedQuery;
  const shouldShowSearchResults = !!submittedQuery && trimmedQuery === submittedQuery;
  const autocompleteQuery = useQuery({
    queryKey: ['search-autocomplete', debouncedQuery],
    queryFn: () => getSearchAutocomplete(debouncedQuery),
    enabled: !!debouncedQuery && debouncedQuery === trimmedQuery && shouldShowAutocomplete,
    staleTime: 30_000,
    // 타이핑할 때마다 목록이 스피너로 바뀌며 깜빡이지 않도록, 새 제안이 올 때까지 직전 제안을 유지한다
    placeholderData: (previous) => previous,
  });
  // AI 서버가 같은 검색어 요약을 30분 캐시하므로 앱도 그동안은 다시 요청하지 않는다.
  // Gemini가 일시적으로 실패하는 경우가 있어 한 번은 자동으로 다시 시도한다
  const aiSummaryQuery = useQuery({
    queryKey: ['ai-summary', submittedQuery],
    queryFn: () => getAiSummary(submittedQuery),
    enabled: !!submittedQuery,
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });
  const aiSummary = aiSummaryQuery.data;

  const suggestedSearchKeywords = SUGGESTED_SEARCHES_BY_MONTH[new Date().getMonth() + 1] ?? [];
  const hasResults =
    results.notices.length > 0 ||
    results.communities.length > 0 ||
    results.newspapers.length > 0 ||
    results.broadcasts.length > 0 ||
    results.calendars.length > 0;

  const availableTabs = TABS.filter(
    (searchTab) => searchTab === 'ALL' || results[searchTab].length > 0
  );

  React.useEffect(() => {
    getTopSearchKeywords(10)
      .then(setPopularSearches)
      .catch(() => setPopularSearches([]));
  }, []);

  React.useEffect(() => {
    AsyncStorage.getItem(RECENT_SEARCHES_KEY)
      .then((stored) => {
        if (stored) setRecentSearches(JSON.parse(stored));
      })
      .catch(() => {})
      .finally(() => {
        isRecentSearchesLoaded.current = true;
      });
  }, []);

  React.useEffect(() => {
    if (!isRecentSearchesLoaded.current) return;
    AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(recentSearches)).catch(() => {});
  }, [recentSearches]);

  React.useEffect(() => {
    let isActive = true;

    if (!submittedQuery) {
      setResults(EMPTY_RESULTS);
      setIsLoading(false);
      setHasSearchError(false);
      return;
    }

    setIsLoading(true);
    setHasSearchError(false);

    searchAll(submittedQuery)
      .then((nextResults) => {
        if (isActive) setResults(nextResults);
      })
      .catch(() => {
        if (!isActive) return;
        setResults(EMPTY_RESULTS);
        setHasSearchError(true);
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [submittedQuery]);

  function submitSearch(keyword: string): void {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    addRecentSearch(trimmed);
    setQuery(trimmed);
    router.setParams({ q: trimmed, tab: TABS[0] });
  }

  function addRecentSearch(keyword: string): void {
    const trimmedKeyword = keyword.trim();
    if (!trimmedKeyword) return;

    setRecentSearches((prev) =>
      [trimmedKeyword, ...prev.filter((item) => item !== trimmedKeyword)].slice(
        0,
        MAX_RECENT_SEARCH_COUNT
      )
    );
  }

  function onClearRecentSearchHistoryPress(): void {
    setRecentSearches([]);
  }

  function onRecentSearchPress(keyword: string): void {
    submitSearch(keyword);
  }

  function onDeleteRecentSearchPress(keyword: string): void {
    setRecentSearches((prev) => prev.filter((k) => k !== keyword));
  }

  function onSuggestedSearchPress(keyword: string): void {
    submitSearch(keyword);
  }

  function onPopularSearchPress(keyword: string): void {
    submitSearch(keyword);
  }

  function onNoticeMorePress(): void {
    router.setParams({ tab: 'notices' });
  }

  function onCommunityMorePress(): void {
    router.setParams({ tab: 'communities' });
  }

  function onNewspaperMorePress(): void {
    router.setParams({ tab: 'newspapers' });
  }

  function onBroadcastMorePress(): void {
    router.setParams({ tab: 'broadcasts' });
  }

  function onCalendarMorePress(): void {
    router.setParams({ tab: 'calendars' });
  }

  function shouldShowSection(sectionTab: keyof SearchResults) {
    const hasItems = results[sectionTab].length > 0;
    return hasItems && (currentTab === 'ALL' || currentTab === sectionTab);
  }

  // 모르는 카테고리는 서버 값을 그대로 보여준다
  function getNoticeCategoryLabel(category: string) {
    const labelKey = NOTICE_CATEGORY_LABEL_KEYS[category];
    return labelKey ? t(labelKey) : category;
  }

  function getSectionItems<T>(items: T[]) {
    return currentTab === 'ALL' ? items.slice(0, 3) : items;
  }

  function formatSearchDate(date: string) {
    try {
      const parsedDate = date.includes('T') ? new Date(date) : parseUTCDate(date);
      return format(parsedDate, 'yyyy.MM.dd');
    } catch {
      return date;
    }
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom, flexGrow: 1 }}
    >
      <View className="flex-1">
        <View className="flex-row items-center gap-3 pb-2 pe-5 ps-3 pt-3.5">
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          >
            <ArrowLeft className="text-black" />
          </TouchableOpacity>

          {/* 검색바 */}
          <View className="h-[36px] flex-1 flex-row items-center gap-2 rounded-full bg-grey-02 px-3">
            <SearchIcon className="text-grey-30" />
            <TextInput
              placeholder={t('placeholder')}
              placeholderTextColor="#cdd0d4"
              multiline={false}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              onSubmitEditing={() => submitSearch(query)}
              style={{ padding: 0, lineHeight: undefined }}
              className="flex-1 font-pretendard text-black outline-none text-body06"
            />
            {!!query && (
              <TouchableOpacity
                onPress={() => {
                  setQuery('');
                  router.setParams({ q: '', tab: TABS[0] });
                }}
              >
                <CloseIcon />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {shouldShowAutocomplete && (
          <AutocompleteList
            query={trimmedQuery}
            suggestions={autocompleteQuery.data ?? []}
            isPending={!autocompleteQuery.data}
            isError={autocompleteQuery.isError}
            onPress={submitSearch}
          />
        )}

        {/* 검색어 미입력 */}
        {shouldShowEmptyState && (
          <Animated.View entering={contentFadeIn}>
            {/* 최근 검색어 */}
            <View className="mt-8 gap-2.5">
              <View className="flex-row items-end justify-between px-4">
                <Text className="text-black text-body02">{t('recent.title')}</Text>
                <TouchableOpacity onPress={() => onClearRecentSearchHistoryPress()}>
                  <Text className="text-grey-60 text-caption02">{t('recent.clearAll')}</Text>
                </TouchableOpacity>
              </View>
              {recentSearches.length === 0 ? (
                <Text className="px-4 text-grey-30 text-body05">{t('recent.empty')}</Text>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                >
                  {recentSearches.map((keyword) => (
                    <View key={keyword} className="flex-row rounded-full border border-grey-10">
                      <TouchableOpacity onPress={() => onRecentSearchPress(keyword)}>
                        <Text className="my-1.5 me-[3px] ms-3 text-grey-40 text-body05">
                          {keyword}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => onDeleteRecentSearchPress(keyword)}>
                        <XIcon size={12} className="my-[10.5px] me-[11px] ms-[3px] text-grey-20" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* 추천 검색어 */}
            {suggestedSearchKeywords.length > 0 && (
              <View className="mt-8 gap-2.5">
                <Text className="ms-4 text-black text-body02">{t('suggested.title')}</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                >
                  {suggestedSearchKeywords.map((keyword) => (
                    <TouchableOpacity key={keyword} onPress={() => onSuggestedSearchPress(keyword)}>
                      <View className="rounded-full bg-blue-05 px-3 py-1.5">
                        <Text className="text-blue-35 text-body05">{keyword}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* 인기 검색어 */}
            <View className="mt-8 gap-3">
              <Text className="ms-4 text-black text-body02">{t('popular.title')}</Text>
              <FlatList
                data={popularSearches}
                numColumns={2}
                scrollEnabled={false}
                keyExtractor={(_, index) => String(index)}
                contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                columnWrapperStyle={{ gap: 4 }}
                renderItem={({ item, index }) => (
                  <TouchableOpacity className="flex-1" onPress={() => onPopularSearchPress(item)}>
                    <View className="flex-row">
                      <Text className="text-blue-35 text-body04">{index + 1}</Text>
                      <Text className="ms-1.5 text-grey-40 text-body05">{item}</Text>
                    </View>
                  </TouchableOpacity>
                )}
              />
            </View>
          </Animated.View>
        )}

        {/* 검색 결과 */}
        {shouldShowSearchResults && (
          <View>
            {!isLoading && (
              <TabBar
                tabs={availableTabs.map((searchTab) => t(TAB_LABEL_KEYS[searchTab]))}
                currentTab={t(TAB_LABEL_KEYS[currentTab])}
                onTabPress={(i) => router.setParams({ tab: availableTabs[i] })}
              />
            )}

            {isLoading && (
              <Animated.View entering={contentFadeIn}>
                <View className="gap-3.5 px-4 py-5">
                  <Skeleton className="h-4 w-32" />
                  <View className="gap-2">
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3.5 w-5/6" />
                    <Skeleton className="h-3.5 w-4/6" />
                    <View className="mt-1 gap-1">
                      <Skeleton className="h-7 w-full" />
                      <Skeleton className="h-7 w-full" />
                      <Skeleton className="h-7 w-full" />
                    </View>
                  </View>
                </View>
                <View className="h-2 w-full bg-grey-02" />
                <View className="py-5">
                  <View className="flex-row items-center justify-between px-4">
                    <Skeleton className="h-4 w-16" />
                  </View>
                  {[0, 1, 2].map((i) => (
                    <View key={i} className="gap-[3px] border-b border-grey-02 px-4 py-2.5">
                      <Skeleton className="h-3 w-10" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-4/5" />
                      <Skeleton className="h-3 w-20" />
                    </View>
                  ))}
                </View>
                <View className="py-5">
                  <View className="px-4">
                    <Skeleton className="h-4 w-16" />
                  </View>
                  {[0, 1, 2].map((i) => (
                    <View key={i} className="border-b border-grey-02 px-4 py-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="mt-1 h-3.5 w-full" />
                      <Skeleton className="mt-0.5 h-3.5 w-4/5" />
                      <View className="mt-2 flex-row justify-between">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-3 w-16" />
                      </View>
                    </View>
                  ))}
                </View>
                <View className="py-5">
                  <View className="px-4">
                    <Skeleton className="h-4 w-16" />
                  </View>
                  <View className="mt-2">
                    {[0, 1, 2].map((i) => (
                      <View key={i} className="flex-row items-center gap-4 px-4 py-3">
                        <Skeleton className="w-25 aspect-square rounded-sm" />
                        <View className="flex-1 gap-1">
                          <Skeleton className="h-4 w-4/5" />
                          <Skeleton className="h-3.5 w-full" />
                          <Skeleton className="h-3.5 w-3/4" />
                          <Skeleton className="h-3 w-20" />
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              </Animated.View>
            )}

            {/* 장소를 찾는 검색이면 공지보다 위치가 답이라 결과 맨 위에 명지도 장소를 먼저 보여준다 */}
            {!isLoading && currentTab === 'ALL' && <PlaceSection query={submittedQuery} />}

            {!isLoading && hasSearchError && (
              <Text className="py-10 text-center text-grey-40 text-body05">{t('loadError')}</Text>
            )}

            {!isLoading && !hasSearchError && !hasResults && (
              <Text className="py-10 text-center text-grey-40 text-body05">{t('noResults')}</Text>
            )}

            {!isLoading && !hasSearchError && hasResults && (
              // 탭을 바꿀 때도 결과가 자연스럽게 바뀌도록 탭마다 새로 페이드인한다
              <Animated.View key={currentTab} entering={contentFadeIn}>
                {/* ai 요약 검색 결과 */}
                {currentTab === 'ALL' && (
                  <>
                    <View className="gap-3.5 px-4 py-5">
                      <Text className="text-black text-body02">
                        <Trans
                          t={t}
                          i18nKey="aiSummary.title"
                          components={{ highlight: <Text className="text-mju-primary" /> }}
                        />
                      </Text>
                      {aiSummaryQuery.isPending ? (
                        <View className="gap-2">
                          <Text className="text-grey-40 text-caption02">
                            {t('aiSummary.loading')}
                          </Text>
                          <Skeleton className="h-3.5 w-full" />
                          <Skeleton className="h-3.5 w-5/6" />
                          <Skeleton className="h-3.5 w-4/6" />
                          <View className="mt-1 gap-1">
                            <Skeleton className="h-7 w-full" />
                            <Skeleton className="h-7 w-full" />
                            <Skeleton className="h-7 w-full" />
                          </View>
                        </View>
                      ) : aiSummary ? (
                        <Animated.View entering={contentFadeIn} style={{ gap: 14 }}>
                          <AiSummaryText summary={aiSummary.summary} />
                          <View>
                            {aiSummary.sources.map((source, index) => (
                              <View
                                key={index}
                                className="flex-row items-center gap-1 border-b border-grey-02 py-1"
                              >
                                <Text className="flex-1 text-grey-30 text-body05">
                                  {source.title}
                                </Text>
                                <TouchableOpacity onPress={() => openLink(source.url)}>
                                  <LinkIcon />
                                </TouchableOpacity>
                              </View>
                            ))}
                          </View>
                        </Animated.View>
                      ) : (
                        <View className="flex-row items-center justify-between">
                          <Text className="text-grey-40 text-body05">
                            {aiSummaryQuery.isError
                              ? t('aiSummary.loadError')
                              : t('aiSummary.empty')}
                          </Text>
                          {aiSummaryQuery.isError && (
                            <TouchableOpacity onPress={() => aiSummaryQuery.refetch()}>
                              <Text className="text-mju-primary text-body05">
                                {t('common:actions.retry')}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                    <View className="h-2 w-full bg-grey-02" />
                  </>
                )}

                {/* 공지사항 검색 결과*/}
                {shouldShowSection('notices') && (
                  <View className="py-5">
                    <View className="flex-row items-center justify-between px-4">
                      <Text className="text-black text-body02">{t('tabs.notices')}</Text>
                      <TouchableOpacity onPress={() => onNoticeMorePress()}>
                        <ArrowRightIcon size={20} className="text-grey-60" />
                      </TouchableOpacity>
                    </View>
                    {getSectionItems(results.notices).map((item) => (
                      <TouchableOpacity key={item.id} onPress={() => openLink(item.url)}>
                        <View className="gap-[3px] border-b border-grey-02 px-4 py-2.5">
                          <Text className="text-blue-15 text-caption01">
                            {getNoticeCategoryLabel(item.category)}
                          </Text>
                          <Text className="text-black text-body05" numberOfLines={2}>
                            {item.title}
                          </Text>
                          <Text className="text-grey-30 text-caption04">
                            {formatSearchDate(item.date)}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* 커뮤니티 검색 결과*/}
                {shouldShowSection('communities') && (
                  <View className="py-5">
                    <View className="flex-row items-center justify-between px-4">
                      <Text className="text-black text-body02">{t('sections.community')}</Text>
                      <TouchableOpacity onPress={() => onCommunityMorePress()}>
                        <ArrowRightIcon size={20} className="text-grey-60" />
                      </TouchableOpacity>
                    </View>
                    {getSectionItems(results.communities).map((item) => (
                      <Link key={item.id} href={`/posts/${item.id}`} asChild>
                        <TouchableOpacity>
                          <View className="border-b border-grey-02 px-4 py-2">
                            <Text className="text-grey-80 text-body04">{item.title}</Text>
                            <Text className="mt-1 text-black text-body05" numberOfLines={2}>
                              {item.preview}
                            </Text>
                            <View className="mt-2 flex-row items-center justify-between">
                              <View className="flex-row items-center">
                                <HeartIcon className="text-blue-10" />
                                <Text className="ms-1 text-grey-40 text-caption02">
                                  {item.likes}
                                </Text>
                                <ChatBubbleIcon className="ms-2 text-blue-10" />
                                <Text className="ms-1 text-grey-40 text-caption02">
                                  {item.comments}
                                </Text>
                              </View>
                              <Text className="text-grey-40 text-caption02">
                                {formatSearchDate(item.date)}
                              </Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      </Link>
                    ))}
                  </View>
                )}

                {/* 학사일정 검색 결과*/}
                {shouldShowSection('calendars') && (
                  <View className="py-5">
                    <View className="flex-row items-center justify-between px-4">
                      <Text className="text-black text-body02">{t('tabs.calendars')}</Text>
                      <TouchableOpacity onPress={() => onCalendarMorePress()}>
                        <ArrowRightIcon size={20} className="text-grey-60" />
                      </TouchableOpacity>
                    </View>
                    {getSectionItems(results.calendars).map((item) => (
                      <View key={item.id} className="gap-[3px] border-b border-grey-02 px-4 py-2.5">
                        <Text className="text-black text-body05" numberOfLines={2}>
                          {item.title}
                        </Text>
                        <Text className="text-grey-30 text-caption04">
                          {formatSearchDate(item.date)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* 명대신문 검색 결과*/}
                {shouldShowSection('newspapers') && (
                  <View className="py-5">
                    <View className="flex-row items-center justify-between px-4">
                      <Text className="text-black text-body02">{t('tabs.newspapers')}</Text>
                      <TouchableOpacity onPress={() => onNewspaperMorePress()}>
                        <ArrowRightIcon size={20} className="text-grey-60" />
                      </TouchableOpacity>
                    </View>
                    <View className="mt-2">
                      {getSectionItems(results.newspapers).map((item) => (
                        <TouchableOpacity key={item.id} onPress={() => openLink(item.url)}>
                          <View className="flex-row items-center gap-4 px-4 py-3">
                            <Image
                              source={
                                item.imageUrl
                                  ? { uri: item.imageUrl }
                                  : require('@/assets/news-default-thumbnail.jpg')
                              }
                              className="rounded-sm border border-grey-10"
                              style={{ width: 100, height: 100 }}
                            />
                            <View className="flex-1">
                              <Text className="text-black text-body02" numberOfLines={1}>
                                {item.title}
                              </Text>
                              <Text className="mt-0.5 text-black text-body05" numberOfLines={2}>
                                {item.preview}
                              </Text>
                              <Text
                                className="mt-0.5 text-grey-30 text-caption01"
                                numberOfLines={1}
                              >
                                {item.author}
                              </Text>
                              <Text className="text-grey-30 text-caption04" numberOfLines={1}>
                                {formatSearchDate(item.date)}
                              </Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {/* 명대뉴스 검색 결과*/}
                {shouldShowSection('broadcasts') && (
                  <View className="py-5">
                    <View className="flex-row items-center justify-between px-4">
                      <Text className="text-black text-body02">{t('tabs.broadcasts')}</Text>
                      <TouchableOpacity onPress={() => onBroadcastMorePress()}>
                        <ArrowRightIcon size={20} className="text-grey-60" />
                      </TouchableOpacity>
                    </View>
                    <View className="mt-2 gap-4 px-4">
                      {getSectionItems(results.broadcasts).map((item) => {
                        const videoId = new URL(item.url).searchParams.get('v') ?? '';
                        return (
                          <View key={item.id}>
                            <View className="overflow-hidden rounded-t-xl">
                              <YoutubeEmbed videoId={videoId} height={192} />
                            </View>
                            <TouchableOpacity onPress={() => openLink(item.url)}>
                              <View className="gap-0.5 rounded-b-xl bg-white px-4 py-2">
                                <Text className="text-black text-body02" numberOfLines={2}>
                                  {item.title}
                                </Text>
                                <Text className="text-grey-30 text-caption04" numberOfLines={1}>
                                  {formatSearchDate(item.date)}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}
              </Animated.View>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function AutocompleteList({
  query,
  suggestions,
  isPending,
  isError,
  onPress,
}: {
  query: string;
  suggestions: string[];
  isPending: boolean;
  isError: boolean;
  onPress: (keyword: string) => void;
}) {
  const { t } = useTranslation('search');

  if (isPending) {
    return (
      <View className="items-center py-8">
        <ActivityIndicator />
      </View>
    );
  }

  if (isError) {
    return (
      <Text className="px-4 py-6 text-grey-40 text-body05">{t('autocomplete.loadError')}</Text>
    );
  }

  if (suggestions.length === 0) {
    return (
      <Text className="px-4 py-6 text-grey-40 text-body05">
        {t('autocomplete.empty', { query })}
      </Text>
    );
  }

  return (
    <View className="pt-2">
      {suggestions.map((suggestion, index) => (
        <Animated.View key={`${suggestion}:${index}`} entering={contentFadeIn}>
          <TouchableOpacity activeOpacity={0.7} onPress={() => onPress(suggestion)}>
            <View className="flex-row items-center gap-3 border-b border-grey-02 px-4 py-3">
              <SearchIcon size={20} className="text-grey-30" />
              <Text className="min-w-0 flex-1 text-black text-body04" numberOfLines={1}>
                {suggestion}
              </Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      ))}
    </View>
  );
}
