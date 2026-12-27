import {
  getFavoriteGroupErrorMessage,
  getFavoriteGroupPlaces,
  removeFavoriteGroupPlace,
  type FavoriteGroupPlace,
  type FavoriteGroupPlaceSort,
} from '@/api/maps-favorites';
import { AppHeader } from '@/components/app-header';
import { ArrowDownIcon } from '@/components/icons';
import { FavoriteIcon, PinIcon } from '@/components/icons/map';
import { Text } from '@/components/ui/text';
import { showAlert } from '@/lib/alert';
import { getMapIcon, getMapIconClassName } from '@/lib/maps/icons';
import { cn } from '@/lib/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// 그룹 상세(장소 목록) 정렬 옵션. 그룹 목록 페이지와 달리 '최신순'은 없다(서버 sort가 place_added/name만 지원).
const SORT_OPTIONS: FavoriteGroupPlaceSort[] = ['place_added', 'name'];

const SORT_OPTION_LABEL_KEYS = {
  place_added: 'sort.placeAdded',
  name: 'sort.name',
} as const satisfies Record<FavoriteGroupPlaceSort, string>;

// 마이페이지 > 명지도 즐겨찾기 > 그룹 상세. app/(tabs)/maps/favorites/[favoriteId]/index.tsx와
// 동일한 화면을 마이페이지 스택에서도 그대로 보여준다(뒤로가기가 지도 탭이 아니라 마이페이지로 돌아가야 하므로
// 별도 라우트로 둠). 목록/필터/삭제 로직은 완전히 동일하다.
export default function ProfileMapsFavoriteDetailScreen() {
  const { t } = useTranslation(['favorites', 'common']);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { favoriteId } = useLocalSearchParams<{ favoriteId: string }>();
  const groupId = Number(favoriteId);

  const [isSortMenuOpen, setSortMenuOpen] = React.useState(false);
  const [sortOption, setSortOption] = React.useState<FavoriteGroupPlaceSort>('place_added');
  // 거리 표시용 현재 위치. 이미 권한이 있을 때만 조용히 가져오고, 없거나 실패해도 거리 없이 정상 동작한다
  // (재요청 안 함 — app/(tabs)/maps/search/index.tsx와 동일한 패턴).
  const [coordinates, setCoordinates] = React.useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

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
        // 위치를 사용할 수 없어도 거리 정보 없이 정상 동작합니다.
      }
    }

    void loadLastKnownLocation();
    return () => {
      active = false;
    };
  }, []);

  const apiSort = sortOption;
  const groupDetailQuery = useQuery({
    queryKey: ['favorite-group-places', groupId, apiSort, coordinates],
    queryFn: () =>
      getFavoriteGroupPlaces({
        groupId,
        sort: apiSort,
        lat: coordinates?.latitude,
        lng: coordinates?.longitude,
      }),
    enabled: Number.isFinite(groupId),
  });
  const group = groupDetailQuery.data?.group;
  const places = groupDetailQuery.data?.places ?? [];

  const queryClient = useQueryClient();
  // 별을 눌러 해제해도 이 화면에 머무는 동안은 카드가 안 사라지게(API 스펙 요구사항) 로컬로만 별 상태를 덮어쓴다.
  // 서버는 "이 그룹에서 제거"만 지원하고 "다시 담기"는 없어서, 별을 다시 누르면 API 호출 없이 로컬 표시만 되돌린다.
  // 실제로는 이미 삭제된 상태라, 목록을 다시 조회하면(화면을 나갔다 들어오면) 카드 자체가 사라진다.
  const [localFavoriteOverrides, setLocalFavoriteOverrides] = React.useState<
    Record<number, boolean>
  >({});

  const { mutate: removeFromGroup } = useMutation({
    mutationFn: (pinId: number) => removeFavoriteGroupPlace(groupId, pinId),
    onSuccess: () => {
      // 그룹 목록 페이지의 placeCount 갱신용. 이 화면 자신의 쿼리(favorite-group-places)는
      // 일부러 무효화하지 않는다 — 하면 카드가 바로 사라져서 "머무는 동안 유지" 요구사항이 깨진다.
      queryClient.invalidateQueries({ queryKey: ['favorite-groups'] });
    },
    onError: (error, pinId) => {
      // 실패했으니 로컬 별 표시를 원래대로 되돌림
      setLocalFavoriteOverrides((prev) => ({ ...prev, [pinId]: true }));
      showAlert(
        t('removePlaceFailed'),
        getFavoriteGroupErrorMessage(error, t('common:errors.tryAgainLater'))
      );
    },
  });

  // 아이템 클릭 → 지도 탭으로 전환해서 해당 핀을 열어 보여준다.
  // 이 화면은 프로필 탭의 중첩 스택 안에 있고 /maps는 지도 탭의 중첩 스택이라 서로 다른 스택이다.
  // dismissTo(POP_TO)는 "현재 떠 있는 스택 안에서" 목표 라우트를 찾아 되돌아가는 동작이라
  // 다른 탭의 스택은 대상이 될 수 없어 아무 반응도 하지 않는다 — app/(tabs)/maps/favorites/[favoriteId]/index.tsx
  // (지도 탭 안에서 지도 탭으로 돌아가는 동일 스택 이동)와 이 화면이 다른 이유.
  // 대신 navigate를 쓴다: 탭 전환 + 그 탭 안의 특정 화면/파라미터 지정은 react-navigation의
  // 표준 중첩 네비게이션 패턴(`navigate(탭, { screen, params })`)이고, expo-router가 이걸
  // 그대로 다이렉트 NAVIGATE 액션으로 변환해준다. 지도 탭 스택이 이전에 다른 화면(검색 등)까지
  // 들어가 있었더라도 index 화면으로 정리되고, params는 병합이 아니라 새 값으로 교체된다.
  // type이 BUILDING/PLACE로 갈리는 이유는 지도 화면의 상세 조회·시트 종류가 서로 달라서다
  // (app/(tabs)/maps/index.tsx의 selectCategoryPin과 동일한 분기 — buildingId는 건물 상세 시트,
  // placeId는 장소 상세 시트를 열고 각각의 좌표로 카메라를 이동시킨다).
  function onItemPress(item: FavoriteGroupPlace) {
    if (item.type === 'BUILDING') {
      router.navigate({ pathname: '/maps', params: { buildingId: String(item.pinId) } });
      return;
    }
    router.navigate({ pathname: '/maps', params: { placeId: String(item.pinId) } });
  }

  function onFavoriteTogglePress(pinId: number, isFavorite: boolean) {
    if (isFavorite) {
      setLocalFavoriteOverrides((prev) => ({ ...prev, [pinId]: false }));
      removeFromGroup(pinId);
    } else {
      // 서버에 재등록 API가 없어서 로컬 표시만 되돌린다 (위 주석 참고)
      setLocalFavoriteOverrides((prev) => ({ ...prev, [pinId]: true }));
    }
  }

  return (
    <View className="flex-1 bg-white">
      {/* 앱 헤더 */}
      <View style={{ paddingTop: insets.top }}>
        <AppHeader
          title={group?.name ?? ''}
          right={
            <View className="flex-row items-center gap-0.5 py-1 pe-3 ps-1.5">
              <PinIcon size={24} className="text-grey-40" />
              <Text className="text-grey-40 text-body05">{group?.placeCount ?? 0}</Text>
            </View>
          }
        />
      </View>

      {/* 즐겨찾기 장소 목록 */}
      <FlatList
        data={places}
        keyExtractor={(item) => String(item.pinId)}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }}
        // 정렬 옵션 버튼
        ListHeaderComponent={
          <View className="items-end p-4">
            <TouchableOpacity
              className="flex-row items-center gap-1"
              hitSlop={4}
              onPress={() => setSortMenuOpen((prev) => !prev)}
            >
              <Text className="text-grey-60 text-caption02">
                {t(SORT_OPTION_LABEL_KEYS[sortOption])}
              </Text>
              <View style={isSortMenuOpen ? { transform: [{ rotate: '180deg' }] } : undefined}>
                <ArrowDownIcon size={14} className="text-grey-40" />
              </View>
            </TouchableOpacity>
          </View>
        }
        // 아이템 구분자
        ItemSeparatorComponent={() => (
          <View className="p-4">
            <View className="h-[1.5px] bg-grey-02" />
          </View>
        )}
        // 리스트 로딩/에러/빈 상태
        ListEmptyComponent={
          <View className="flex-1 items-center justify-center">
            {groupDetailQuery.isLoading ? (
              <ActivityIndicator color="#2587ff" />
            ) : groupDetailQuery.isError ? (
              <Text className="text-grey-30 text-body05">{t('loadError')}</Text>
            ) : (
              <Text className="text-grey-30 text-body05">{t('placeList.empty')}</Text>
            )}
          </View>
        }
        // 아이템
        renderItem={({ item }) => {
          const Icon = getMapIcon(item.iconKey ?? '', item.categoryCode);
          const iconClassName = getMapIconClassName(item.categoryCode);
          const isFavorite = localFavoriteOverrides[item.pinId] ?? item.favorite;

          return (
            <TouchableOpacity className="gap-2.5 px-4" onPress={() => onItemPress(item)}>
              <View className="flex-row items-center gap-3.5">
                <View className="rounded bg-blue-05 p-2">
                  <Icon size={28} className={iconClassName} />
                </View>

                <View className="min-w-0 flex-1">
                  <Text className="text-black text-body02">{item.name}</Text>
                  {(item.classroomCode ?? item.location) && (
                    <Text className="text-grey-80 text-body05">
                      {item.classroomCode ?? item.location}
                    </Text>
                  )}
                </View>

                <TouchableOpacity
                  hitSlop={4}
                  onPress={() => onFavoriteTogglePress(item.pinId, isFavorite)}
                >
                  <FavoriteIcon size={28} active={isFavorite} />
                </TouchableOpacity>
              </View>

              {(item.operatingStatus || item.distanceMeters != null) && (
                <View className="flex-row items-center gap-1.5">
                  {item.operatingStatus && (
                    <Text className="text-blue-35 text-caption01">{item.operatingStatus}</Text>
                  )}
                  {item.operatingStatus && item.distanceMeters != null && (
                    <View className="h-[3px] w-[3px] rounded-full bg-grey-30" />
                  )}
                  {item.distanceMeters != null && (
                    <Text className="text-grey-30 text-caption02">{item.distanceMeters}m</Text>
                  )}
                </View>
              )}

              {/* TODO: 그룹 내 메모(item.memo) 표시 UI 미정 — 디자인 확정되면 추가 */}
            </TouchableOpacity>
          );
        }}
      />

      {/* 정렬 드롭다운 메뉴. ListHeaderComponent 내부는 FlatList가 아이템별로 별도 셀에 감싸 렌더링해서
          absolute + zIndex가 뒤에 오는 리스트 아이템 셀을 넘어서지 못한다 — FlatList 밖의 최상위 형제로
          빼서 항상 리스트 위에 그려지도록 한다. */}
      {isSortMenuOpen && (
        <>
          {/* 바깥 영역 클릭 시 닫히도록 하는 투명 backdrop. 메뉴보다 먼저 렌더링해 메뉴 아래에 깔린다. */}
          <Pressable
            className="absolute inset-0"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            onPress={() => setSortMenuOpen(false)}
          />
          <View
            className="absolute w-[84px] bg-white py-1.5"
            style={{
              top: insets.top + 60 + 42,
              right: 16,
              boxShadow: '0px 2px 6px rgba(23,23,27,0.15), 0px 1px 4px rgba(23,23,27,0.15)',
            }}
          >
            {SORT_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option}
                className={cn(
                  'items-center px-2 py-1',
                  option === sortOption ? 'bg-blue-05' : undefined
                )}
                onPress={() => {
                  setSortOption(option);
                  setSortMenuOpen(false);
                }}
              >
                <Text
                  className={cn(
                    'text-caption02',
                    option === sortOption ? 'text-blue-35' : 'text-grey-30'
                  )}
                >
                  {t(SORT_OPTION_LABEL_KEYS[option])}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
