import {
  getBuildings,
  getMapSearchResults,
  getMapSearchSuggestions,
  MAP_SEARCH_PAGE_SIZE,
  type MapSearchItem,
  type MapTheme,
  type MapSearchSuggestion,
} from '@/api/maps';
import { ArrowLeftIcon, SearchIcon, XIcon } from '@/components/icons';
import { Text } from '@/components/ui/text';
import { formatMapDistance, getOperatingStatusClassName } from '@/lib/maps/format';
import { loadAllBuildingFloorPlans, toFloorPlanSearchItems } from '@/lib/maps/floor-plan-buildings';
import { formatPlaceSubtitle, getFloorPlanHref } from '@/lib/maps/floor-plan-href';
import { searchBuildingsFloorPlanTexts } from '@/lib/maps/floor-plan-search';
import { getMapIcon, getMapIconClassName } from '@/lib/maps/icons';
import { contentFadeIn, listItemEnter } from '@/lib/motion';
import { cn } from '@/lib/utils';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMapSearchSelection } from '@/context/map-search-selection';
import ThemeMapList from './_components/theme-map-list';

const MAX_RECENT_SEARCH_COUNT = 10;
const RECENT_SEARCHES_KEY = 'map_recent_searches';
const AUTOCOMPLETE_DEBOUNCE_MS = 250;
// 서버 결과 뒤에 붙이는 층별 안내도 도면 글자 결과 최대 수
const MAX_FLOOR_PLAN_RESULTS = 5;

type SearchCoordinates = {
  latitude: number;
  longitude: number;
};

function useDebouncedValue<T>(value: T, delay: number) {
  const [debouncedValue, setDebouncedValue] = React.useState(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [delay, value]);

  return debouncedValue;
}

export default function MapsSearchScreen() {
  const { t } = useTranslation(['maps', 'common']);
  const inset = useSafeAreaInsets();
  const router = useRouter();
  const { selectSearchResult } = useMapSearchSelection();
  const inputRef = React.useRef<TextInput>(null);
  const [query, setQuery] = React.useState('');
  const [submittedKeyword, setSubmittedKeyword] = React.useState('');
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);
  const [coordinates, setCoordinates] = React.useState<SearchCoordinates | null>(null);
  const isRecentSearchesLoaded = React.useRef(false);

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebouncedValue(trimmedQuery, AUTOCOMPLETE_DEBOUNCE_MS);
  const isEditing = !!trimmedQuery && trimmedQuery !== submittedKeyword;

  // 검색어 자동완성 요청
  const suggestionsQuery = useQuery({
    queryKey: ['map-search-suggestions', debouncedQuery],
    queryFn: () => getMapSearchSuggestions({ keyword: debouncedQuery }),
    enabled: !!debouncedQuery && debouncedQuery === trimmedQuery && isEditing,
    staleTime: 30_000,
    // 타이핑할 때마다 목록이 스피너로 바뀌며 깜빡이지 않도록, 새 제안이 올 때까지 직전 제안을 유지한다
    placeholderData: (previous) => previous,
  });

  // 검색 요청
  const searchQuery = useInfiniteQuery({
    queryKey: ['map-search', submittedKeyword, coordinates?.latitude, coordinates?.longitude],
    queryFn: ({ pageParam }) =>
      getMapSearchResults({
        keyword: submittedKeyword,
        lat: coordinates?.latitude,
        lng: coordinates?.longitude,
        page: pageParam,
        size: MAP_SEARCH_PAGE_SIZE,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      lastPage.length < MAP_SEARCH_PAGE_SIZE ? undefined : pages.length,
    enabled: !!submittedKeyword,
    // 검색 직후 현재 위치가 늦게 잡히면 key가 바뀌어 다시 요청한다. 그동안 같은 검색어의 결과를 그대로 보여준다
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === submittedKeyword ? previous : undefined,
  });

  // 층별 안내도 도면 글자 결과에 붙일 건물 이름 (지도 화면과 같은 캐시)
  const { data: buildings = [] } = useQuery({
    queryKey: ['map-buildings', undefined, undefined],
    queryFn: () => getBuildings(),
  });
  const floorPlanBuildings = React.useMemo(() => loadAllBuildingFloorPlans(), []);

  // 페이지별로 나뉜 서버 결과를 하나의 리스트로 평탄화하고, 서버에 없는 도면 글자(예: 코이노니아홀) 결과를 뒤에 붙인다
  const searchResults = React.useMemo(() => {
    const serverItems = searchQuery.data?.pages.flat() ?? [];
    if (!submittedKeyword) return serverItems;
    const buildingNames = Object.fromEntries(
      buildings.map((building) => [String(building.id), building.name])
    );
    const floorPlanItems = toFloorPlanSearchItems(
      searchBuildingsFloorPlanTexts(floorPlanBuildings, submittedKeyword, MAX_FLOOR_PLAN_RESULTS),
      buildingNames,
      serverItems
    );
    return [...serverItems, ...floorPlanItems];
  }, [searchQuery.data, submittedKeyword, buildings, floorPlanBuildings]);

  // 화면 진입 시 검색창에 자동 포커스(레이아웃 완료 후 포커스가 걸리도록 약간 지연)
  React.useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, []);

  // 저장된 최근 검색어 로드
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

  // 최근 검색어가 바뀔 때마다 저장(로드 완료 전에는 빈 배열로 덮어쓰지 않도록 가드)
  React.useEffect(() => {
    if (!isRecentSearchesLoaded.current) return;
    AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(recentSearches)).catch(() => {});
  }, [recentSearches]);

  // 권한이 이미 허용된 경우에만 마지막으로 알려진 위치를 가져와 거리 계산에 사용
  React.useEffect(() => {
    let active = true;

    async function loadLastKnownLocation() {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission.status !== 'granted') return;

        const location = await Location.getLastKnownPositionAsync();
        if (!active || !location) return;

        setCoordinates({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });
      } catch {
        // 위치를 사용할 수 없어도 검색은 거리 정보 없이 정상 동작합니다.
      }
    }

    void loadLastKnownLocation();
    return () => {
      active = false;
    };
  }, []);

  // 최근 검색어 추가
  function addRecentSearch(keyword: string) {
    setRecentSearches((prev) =>
      [keyword, ...prev.filter((recent) => recent !== keyword)].slice(0, MAX_RECENT_SEARCH_COUNT)
    );
  }

  // 검색 결과 조회
  function runSearch(keyword: string) {
    const trimmedKeyword = keyword.trim();
    if (!trimmedKeyword) return;

    setQuery(trimmedKeyword);
    setSubmittedKeyword(trimmedKeyword);
    addRecentSearch(trimmedKeyword);
    Keyboard.dismiss();
  }

  // 입력한 검색어 삭제
  function onClearQueryPress() {
    setQuery('');
    setSubmittedKeyword('');
    inputRef.current?.focus();
  }

  // 검색 결과 클릭: 도면이 있는 교내 장소는 층별 안내도로, 그 외(건물·외부 장소·도면 없는 층)는 지도 핀으로 보여준다
  function onSearchResultPress(item: MapSearchItem) {
    const floorPlanHref = getFloorPlanHref(item);

    if (floorPlanHref) {
      // push로 쌓아서 실내지도의 뒤로가기가 검색 화면으로 돌아오게 한다.
      // replace는 이 화면이 속한 (tabs) 스택 항목을 대신 덮어써서, 뒤로 갈 화면이 없어지는 문제가 생긴다
      router.push(floorPlanHref);
      return;
    }

    selectSearchResult(item);
    router.back();
  }

  // 테마 카드 클릭: 지도로 돌아가 테마에 묶인 장소들을 핀과 목록 시트로 보여준다
  function onThemePress(theme: MapTheme) {
    Keyboard.dismiss();
    router.dismissTo({ pathname: '/maps', params: { theme: theme.id } });
  }

  // 자동완성 항목 클릭: 결과 목록을 거치지 않고 바로 층별 안내도나 지도로 이동한다.
  // 자동완성 응답에는 좌표가 없어 지도는 placeId/buildingId 딥링크로 연다 (지도가 상세를 받아 핀·카메라를 맞춘다)
  function onSuggestionPress(suggestion: MapSearchSuggestion) {
    addRecentSearch(suggestion.name);
    Keyboard.dismiss();

    const floorPlanHref = getFloorPlanHref(suggestion);
    if (floorPlanHref) {
      router.push(floorPlanHref);
      return;
    }

    const params =
      suggestion.type === 'BUILDING'
        ? { buildingId: String(suggestion.id) }
        : { placeId: String(suggestion.id) };
    router.dismissTo({ pathname: '/maps', params });
  }

  // 결과가 하나뿐이면 목록을 보여줄 필요 없이 바로 그 장소로 이동한다.
  // 층별 안내도에서 뒤로 돌아왔을 때 다시 이동하지 않도록 검색어마다 한 번만 처리한다
  const autoOpenedKeywordRef = React.useRef('');
  React.useEffect(() => {
    const pages = searchQuery.data?.pages;
    if (!pages || autoOpenedKeywordRef.current === submittedKeyword) return;

    autoOpenedKeywordRef.current = submittedKeyword;
    if (pages.length === 1 && pages[0].length === 1) onSearchResultPress(pages[0][0]);
    // 결과가 새로 도착했을 때만 판단한다 (검색어·핸들러 변경으로는 다시 실행하지 않음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery.data]);

  return (
    <View style={{ flex: 1, paddingTop: inset.top }} className="bg-white">
      <View className="h-[60px] pt-2">
        <View className="flex-row gap-3 px-3 py-1.5">
          <View className="flex-1 flex-row items-center gap-3 rounded-xl bg-grey-02 px-3 py-2.5">
            <TouchableOpacity onPress={router.back} hitSlop={8}>
              <ArrowLeftIcon className="text-grey-80" />
            </TouchableOpacity>
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={setQuery}
              placeholder={t('search.placeholder')}
              placeholderTextColor="#AEB2B6"
              returnKeyType="search"
              multiline={false}
              onSubmitEditing={() => runSearch(query)}
              style={{ flex: 1, padding: 0, lineHeight: undefined }}
              className="text-black outline-none text-body05"
            />
            {query ? (
              <TouchableOpacity onPress={onClearQueryPress} hitSlop={8}>
                <XIcon size={16} className="text-grey-30" />
              </TouchableOpacity>
            ) : (
              <SearchIcon size={20} className="text-grey-30" />
            )}
          </View>
        </View>
      </View>

      {/* 최근 검색어, 자동완성, 결과 목록이 바뀔 때 툭 바뀌지 않도록 화면마다 페이드인한다.
          Reanimated의 Animated.View에는 NativeWind className이 적용되지 않아 flex는 style로 준다
          (높이가 화면에 맞춰지지 않으면 안쪽 목록이 스크롤되지 않는다) */}
      {!trimmedQuery ? (
        <Animated.View key="recent" entering={contentFadeIn} style={{ flex: 1 }}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: inset.bottom + 24 }}
          >
            <RecentSearches
              recentSearches={recentSearches}
              onClear={() => setRecentSearches([])}
              onPress={runSearch}
              onDelete={(keyword) =>
                setRecentSearches((prev) => prev.filter((recent) => recent !== keyword))
              }
            />
            <ThemeMapList onPress={onThemePress} />
          </ScrollView>
        </Animated.View>
      ) : isEditing ? (
        <Animated.View key="suggestions" entering={contentFadeIn} style={{ flex: 1 }}>
          <SuggestionList
            query={trimmedQuery}
            suggestions={suggestionsQuery.data ?? []}
            isPending={!suggestionsQuery.data}
            isError={suggestionsQuery.isError}
            onPress={onSuggestionPress}
          />
        </Animated.View>
      ) : (
        <Animated.View key="results" entering={contentFadeIn} style={{ flex: 1 }}>
          <SearchResultList
            query={submittedKeyword}
            results={searchResults}
            bottomPadding={inset.bottom}
            isPending={searchQuery.isPending}
            isError={searchQuery.isError}
            isFetchingNextPage={searchQuery.isFetchingNextPage}
            hasNextPage={searchQuery.hasNextPage}
            onEndReached={() => {
              if (searchQuery.hasNextPage && !searchQuery.isFetchingNextPage) {
                void searchQuery.fetchNextPage();
              }
            }}
            onRetry={() => void searchQuery.refetch()}
            onPress={onSearchResultPress}
          />
        </Animated.View>
      )}
    </View>
  );
}

// 최근 검색어
function RecentSearches({
  recentSearches,
  onClear,
  onPress,
  onDelete,
}: {
  recentSearches: string[];
  onClear: () => void;
  onPress: (keyword: string) => void;
  onDelete: (keyword: string) => void;
}) {
  const { t } = useTranslation(['maps', 'common']);
  // 최근 검색어가 없으면 영역 자체를 숨기고 테마지도가 바로 보이게 한다
  if (recentSearches.length === 0) return null;

  return (
    <View className="mt-8 gap-2.5">
      <View className="flex-row items-end justify-between px-4">
        <Text className="text-black text-body02">{t('search.recentSearches')}</Text>
        <TouchableOpacity onPress={onClear} hitSlop={6}>
          <Text className="text-grey-60 text-caption02">{t('search.clearAll')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {recentSearches.map((keyword) => (
          <TouchableOpacity
            key={keyword}
            className="flex-row rounded-full border border-grey-10 bg-white"
            onPress={() => onPress(keyword)}
            hitSlop={4}
          >
            <Text className="my-1.5 me-[3px] ms-3 text-grey-60 text-body05">{keyword}</Text>
            <TouchableOpacity onPress={() => onDelete(keyword)} hitSlop={4}>
              <XIcon size={12} className="my-[10.5px] me-[11px] ms-[3px] text-grey-20" />
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

function SuggestionList({
  query,
  suggestions,
  isPending,
  isError,
  onPress,
}: {
  query: string;
  suggestions: MapSearchSuggestion[];
  isPending: boolean;
  isError: boolean;
  onPress: (suggestion: MapSearchSuggestion) => void;
}) {
  const { t } = useTranslation(['maps', 'common']);
  if (isPending) {
    return <LoadingState />;
  }

  if (isError) {
    return <MessageState message={t('search.suggestionsError')} />;
  }

  if (suggestions.length === 0) {
    return (
      <MessageState
        message={t('search.noSuggestions', { query })}
        description={t('search.noSuggestionsHint')}
      />
    );
  }

  return (
    <FlatList
      className="flex-1"
      data={suggestions}
      keyboardShouldPersistTaps="handled"
      keyExtractor={(item) => `${item.type}:${item.id}`}
      // 자동완성은 결과 목록과 구분되도록 이름만 가볍게 보여준다 (누르면 바로 해당 장소로 이동)
      renderItem={({ item }) => (
        <Animated.View entering={contentFadeIn}>
          <TouchableOpacity onPress={() => onPress(item)} activeOpacity={0.7}>
            <Text className="px-4 py-3 text-black text-body04" numberOfLines={1}>
              {item.name}
            </Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    />
  );
}

function SearchResultList({
  query,
  results,
  bottomPadding,
  isPending,
  isError,
  isFetchingNextPage,
  hasNextPage,
  onEndReached,
  onRetry,
  onPress,
}: {
  query: string;
  results: MapSearchItem[];
  bottomPadding: number;
  isPending: boolean;
  isError: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  onEndReached: () => void;
  onRetry: () => void;
  onPress: (item: MapSearchItem) => void;
}) {
  const { t } = useTranslation(['maps', 'common']);
  if (isPending) return <LoadingState />;

  if (isError) {
    return (
      <View className="items-center gap-3 px-4 pt-8">
        <Text className="text-grey-60 text-body05">{t('search.resultsError')}</Text>
        <TouchableOpacity onPress={onRetry} className="rounded-lg bg-blue-05 px-4 py-2">
          <Text className="text-blue-35 text-body05">{t('common:actions.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (results.length === 0) {
    return (
      <MessageState
        message={t('search.noResults', { query })}
        description={t('search.noResultsHint')}
      />
    );
  }

  return (
    <FlatList
      className="flex-1"
      data={results}
      keyboardShouldPersistTaps="handled"
      keyExtractor={(item) => `${item.type}:${item.id}`}
      contentContainerStyle={{ paddingTop: 8, paddingBottom: bottomPadding + 16 }}
      onEndReached={hasNextPage ? onEndReached : undefined}
      onEndReachedThreshold={0.4}
      renderItem={({ item, index }) => (
        <Animated.View entering={listItemEnter(index)}>
          <SearchResultItem item={item} onPress={() => onPress(item)} />
        </Animated.View>
      )}
      ListFooterComponent={
        isFetchingNextPage ? (
          <View className="items-center py-4">
            <ActivityIndicator />
          </View>
        ) : null
      }
    />
  );
}

function SearchResultItem({ item, onPress }: { item: MapSearchItem; onPress: () => void }) {
  const Icon = getMapIcon(item.iconKey, item.categoryCode);
  const subtitle = item.classroomCode || formatPlaceSubtitle(item);

  return (
    <TouchableOpacity activeOpacity={0.75} onPress={onPress}>
      <View className="flex-row items-center gap-3 px-4 py-3">
        {item.imageUrl ? (
          <Image
            source={{ uri: item.imageUrl }}
            className="bg-grey-05 h-[60px] w-[60px] rounded-lg"
          />
        ) : (
          <View className="h-[60px] w-[60px] items-center justify-center rounded-lg bg-blue-05">
            <Icon size={28} className={getMapIconClassName(item.categoryCode)} />
          </View>
        )}

        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row items-center gap-1.5">
            {/* 사진이 없으면 왼쪽 큰 칸이 이미 같은 아이콘이라, 이름 옆 작은 아이콘은 사진이 있을 때만 둔다 */}
            {item.imageUrl && (
              <View className="rounded bg-blue-05 p-1">
                <Icon size={16} className={getMapIconClassName(item.categoryCode)} />
              </View>
            )}
            <Text className="flex-1 text-black text-body02" numberOfLines={1}>
              {item.name}
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            {item.operatingStatus && (
              <Text
                className={cn(
                  'font-medium text-caption02',
                  getOperatingStatusClassName(item.operatingStatus)
                )}
                numberOfLines={1}
              >
                {item.operatingStatus}
              </Text>
            )}
            {item.operatingStatus && subtitle && <View className="h-2.5 w-px bg-grey-10" />}
            {subtitle && (
              <Text className="min-w-0 flex-1 text-grey-40 text-caption02" numberOfLines={1}>
                {subtitle}
              </Text>
            )}
            {item.distanceMeters != null && (
              <Text className="text-grey-40 text-caption02">
                {formatMapDistance(item.distanceMeters)}
              </Text>
            )}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function LoadingState() {
  return (
    <View className="items-center py-8">
      <ActivityIndicator />
    </View>
  );
}

function MessageState({ message, description }: { message: string; description?: string }) {
  return (
    <View className="px-4 pt-6">
      <View className="rounded-xl bg-grey-02 px-4 py-5">
        <Text className="text-grey-80 text-body05">{message}</Text>
        {description && <Text className="mt-1 text-grey-40 text-caption02">{description}</Text>}
      </View>
    </View>
  );
}
