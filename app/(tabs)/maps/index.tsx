import {
  getBuildingDetail,
  getBuildings,
  getCategoryPins,
  getMapThemePins,
  getMapThemes,
  getPlaceDetail,
  MAP_CATEGORY_PINS_PAGE_SIZE,
  MAP_THEMES_QUERY_KEY,
  type MapCategoryPin,
  matchMapSymbol,
  type MapSymbolMatch,
} from '@/api/maps';
import { SearchIcon, ThingoLogoSmall } from '@/components/icons';
import MapQuickTooltipArrow from '@/assets/images/map-quick-tooltip-arrow.svg';
import { NaverMap, NaverMapHandle, UserLocationData } from '@/components/naver-map';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Text } from '@/components/ui/text';
import { BUS_STOPS, type BusStopStation } from '@/lib/maps/bus-stops';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import * as React from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BuildingDetailSheet from './_components/sheets/sheet-building-detail';
import BuildingListSheet from './_components/sheets/sheet-building-list';
import BusInfoSheet from './_components/sheets/bus-info';
import CategoryList from './_components/sheets/sheet-category';
import DaedongPlaceListSheet from './_components/sheets/sheet-daedong-place-list';
import PlaceDetailSheet from './_components/sheets/sheet-place-detail';
import PlaceListSheet from './_components/sheets/sheet-place-list';
import SheetHandle from './_components/sheets/sheet-handle';
import SheetStackLayer from './_components/sheet-stack-layer';
import VisitedPlacesButton from './_components/visited-places-button';
import VisitCandidatesSheet from './_components/sheets/sheet-visit-candidates';
import UnknownPlaceSheet from './_components/sheets/sheet-unknown-place';
import VisitGroupSheet from './_components/sheets/sheet-visit-group';
import VisitAreaSheet from './_components/sheets/sheet-visit-area';
import VisitPhotosHeader from './_components/sheets/sheet-visit-photos';
import CATEGORIES from './_constants/category-data';
import { CampusIcon, CurrentLocationIcon, MoreIcon, StarIcon } from '@/components/icons/map';
import { useAuth } from '@/context/auth-context';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import { useMapSearchSelection } from '@/context/map-search-selection';
import { showAlert } from '@/lib/alert';
import {
  CAMPUS_LATITUDE,
  CAMPUS_LONGITUDE,
  CAMPUS_RADIUS_KM,
  getDistanceFromCampusKm,
} from '@/lib/maps/campus';
import { getMapIconKey } from '@/lib/maps/icons';
import { clusterOverlappingPins, zoomToFit, zoomToSplit } from '@/lib/maps/cluster-visits';
import { groupPhotosByDay } from '@/lib/photo-location';
import { findSymbolMatch, type SymbolPoint } from '@/lib/maps/match-symbol';
import { fetchReviewablePlaces } from '@/hooks/use-place-photos';
import { cn } from '@/lib/utils';
import {
  useDismissPlacePhotos,
  useVisitedPlaces,
  type VisitedPlace,
  type VisitedPlaceCandidate,
} from '@/hooks/use-visited-places';
import { useMyPlaceReviews } from '@/hooks/use-my-place-reviews';

const QUICK_CHIP_IDS = ['bus', 'daedong', 'printer', 'lounge', 'bank'];
const QUICK_TOOLTIP_VISIBLE_MS = 4000;
const QUICK_TOOLTIP_FADE_MS = 400;
const QUICK_TOOLTIP_BACKGROUND = '#8BC7FF';

// 헤더 고정 칩(QUICK_CHIPS) 계산과, category 시트에서 고른 임시 칩 조회에 공용으로 쓰는 전체 칩 목록
const ALL_CHIPS = CATEGORIES.flatMap((c) =>
  c.chips.map((chip) => ({ ...chip, iconClassName: c.iconClassName }))
);

const QUICK_CHIPS = ALL_CHIPS.filter((chip) => QUICK_CHIP_IDS.includes(chip.id)).sort(
  (a, b) => QUICK_CHIP_IDS.indexOf(a.id) - QUICK_CHIP_IDS.indexOf(b.id)
);

const SNAP_POINTS = ['10%', '50%', '100%'];
// 장소 시트는 중간 높이를 내용에 맞춘다: 핸들(sheet-handle.tsx의 py-4 + 막대 4px) + "리뷰 N" 영역 바로 위까지.
// 그 위치에 리뷰 영역 위 여백(mt-5)이 포함돼 있어 내 사진 카드 아래가 살짝 남는다
const SHEET_HANDLE_HEIGHT = 36;
const PEEK_BOTTOM_MARGIN = 8;
// 다녀온 곳 묶음 핀의 마커 id 앞에 붙인다 (뒤에 묶인 key들을 쉼표로 잇는다)
const VISIT_GROUP_ID_PREFIX = 'group:';
// 묶음 핀 id 안에서 건물 키를 나누는 글자 (건물 키는 도로명 주소라 쉼표를 쓰지 않는다)
const VISIT_KEY_SEPARATOR = '|';
// 리뷰 한 번에 올릴 수 있는 사진 수 (리뷰 쓰기 화면과 같다)
const MAX_REVIEW_PHOTO_COUNT = 10;
// 지도 위 검색창·칩 영역 높이, 카메라 목표가 오는 높이(naver-map.native.tsx CAMERA_PIVOT과 같다),
// 시트 중간 높이(SNAP_POINTS의 50%), 핀이 화면 가장자리에 붙지 않게 둘 여백
const MAP_TOP_CONTROLS_HEIGHT = 110;
const MAP_CAMERA_PIVOT_Y = 2 / 5;
const VISIT_SHEET_MIDDLE_RATIO = 0.5;
const VISIT_FIT_SIDE_PADDING = 56;
const VISIT_FIT_VERTICAL_PADDING = 24;
// 묶음 핀을 눌러 확대할 때 이 줌보다 크게는 확대하지 않는다 (이때도 안 풀리면 바로 붙은 건물)
const VISIT_GROUP_MAX_ZOOM = 19;
// 캠퍼스 건물 이름이 다 보이는 줌 (처음 열 때, 학교로 돌아가기 버튼). 웹(JS SDK)은 같은 줌 값이 앱보다 한 단계 멀리 보여서 1을 더한다
const CAMPUS_ZOOM = Platform.OS === 'web' ? 17 : 16;
const MAP_CONTROL_SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.18,
  shadowRadius: 8,
  elevation: 5,
};

// base(학교 건물 목록) 시트를 가리키는 키. 스택 레이어들과 동일한 index-복원 로직을 타도록 맞춰둔 값
// 지도 라벨에만 쓰는 짧은 건물 이름. 방목학술정보관은 국제관과 50m 거리라 긴 이름 라벨이 늘 겹쳐 숨겨졌고,
// 그 자리에 네이버 기본 글자("도서관 방목학술정보관")만 보였다. 학생들이 부르는 이름으로 줄여 라벨이 보이게 한다
// (라벨이 덮는 네이버 기본 글자는 isHideCollidedSymbols로 숨는다). 시트·검색은 원래 이름을 쓴다
// 키는 서버 건물 이름이고 값은 화면 언어로 바꿀 번역 키다
const BUILDING_LABEL_SHORT_NAMES: Record<string, 'buildingLabel.library'> = {
  방목학술정보관: 'buildingLabel.library', // i18n-ignore: 서버 건물 이름과 비교
};

// 웹 뒤로가기로 시트를 닫기 위해 쌓는 기록(history.state)의 표시
const SHEET_HISTORY_GUARD = '__thingoMapSheet';
const BASE_LAYER_KEY = '__base__';
const PAGE_TITLE = '명지대 캠퍼스 명지도 | 띵고 Thingo'; // i18n-ignore: 웹 SEO
const PAGE_DESCRIPTION =
  '명지대 캠퍼스를 내 손 안에. 강의실 찾아 헤매는 건 끝, 건물과 층별 안내도를 명지도에서 찾아보세요!'; // i18n-ignore: 웹 SEO

// base(건물 목록) 시트 위에 쌓이는 스택 레이어. 마운트 상태를 유지한 채 index 0으로 접혔다가 복귀하므로
// (places 목록의) 스크롤 위치·페이지네이션이 자동으로 보존된다.
// category(칩 전체보기)도 더보기 버튼을 누르면 이 스택에 push되는 레이어 중 하나다.
// 주의: 현재 UI 흐름상 스택에 동시에 존재하는 places/building/place/category는 각각 최대 1개라 아래 useQuery들도
// 하나씩만 두면 충분하다 — 나중에 같은 종류를 여러 겹 쌓는 흐름이 생기면 레이어별로 쿼리를 분리해야 한다.
type SheetScreenInit =
  | { kind: 'places'; categoryCode: string }
  | { kind: 'theme'; themeId: string }
  | { kind: 'building'; buildingId: number }
  | { kind: 'place'; placeId: number }
  | { kind: 'bus'; station: BusStopStation }
  // 내 사진첩 "내가 찍은 사진 N장" 핀을 눌렀을 때 사진을 날짜별로 보고 가게를 고르는 화면.
  // markerId: 누른 핀(겹쳐서 묶인 핀이면 묶음 id), visitKeys: 그 핀에 든 useVisitedPlaces 결과의 key
  // selectedPhotoIds: 맨 위 사진 줄에서 고른 사진 (사진 줄과 가게 목록이 따로 그려져서 화면 상태로 둔다)
  | { kind: 'visit'; markerId: string; visitKeys: string[]; selectedPhotoIds: string[] }
  // 여러 건물이 묶인 핀을 눌렀을 때 건물마다 내 사진을 보여주고 건물을 고르게 하는 화면 (visitKeys: 묶인 건물 key)
  | { kind: 'visit-area'; markerId: string; visitKeys: string[] }
  // "다녀온 곳 N" 버튼으로 핀을 켰을 때 뜨는 전체 목록 (지도 가운데에서 가까운 순)
  | { kind: 'visit-list' }
  // 네이버 기본 글자를 눌렀는데 우리 DB에 없는 곳
  | { kind: 'symbol'; caption: string; latitude: number; longitude: number }
  | { kind: 'category' };
type SheetScreen = SheetScreenInit & { key: string; initialIndex: number };

// 테마지도 핀 아이콘. 테마마다 장소 종류가 섞여 있어 테마 성격에 맞는 아이콘 하나로 통일한다
const THEME_MARKER_ICONS: Record<string, string> = {
  'budget-meal': 'RestaurantIcon',
  'work-cafe': 'CafeIcon',
  'campus-walk': 'PinIcon',
  'senior-cafe': 'CafeIcon',
  'group-dining': 'RestaurantIcon',
};

function MapQuickTooltip({
  children,
  left,
  width,
  arrowLeft,
}: {
  children: React.ReactNode;
  left: number;
  width: number;
  arrowLeft: number;
}) {
  return (
    <View style={{ position: 'absolute', left, top: 0, width }}>
      <MapQuickTooltipArrow
        width={9.17361}
        height={9.24537}
        style={{ marginLeft: arrowLeft, transform: [{ rotate: '180deg' }] }}
      />
      <View
        className="rounded px-2.5 py-1"
        style={{
          width,
          minHeight: 38,
          marginTop: -1,
          backgroundColor: QUICK_TOOLTIP_BACKGROUND,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.12,
          shadowRadius: 4,
          elevation: 3,
        }}
      >
        <Text
          className="font-semibold text-blue-02"
          numberOfLines={2}
          style={{ fontSize: 10, lineHeight: 15 }}
        >
          {children}
        </Text>
      </View>
    </View>
  );
}

function MapQuickTooltips({ opacity }: { opacity: Animated.Value }) {
  const { t } = useTranslation(['maps', 'common']);
  return (
    <Animated.View
      needsOffscreenAlphaCompositing
      pointerEvents="none"
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={{ opacity, position: 'relative', height: 45, width: '100%' }}
    >
      <View style={{ position: 'relative', height: 45 }}>
        <MapQuickTooltip left={20} width={146} arrowLeft={125}>
          {t('quickTooltip.food')}
        </MapQuickTooltip>
        <MapQuickTooltip left={185} width={134} arrowLeft={115}>
          {t('quickTooltip.rest')}
        </MapQuickTooltip>
      </View>
    </Animated.View>
  );
}

// 거리 기준 좌표를 소수 3자리로 맞춘다 (약 100m 단위, 쿼리 키 안정화용)
function roundCoordinate(value: number) {
  return Math.round(value * 1000) / 1000;
}

export default function MapsScreen() {
  const { t } = useTranslation(['maps', 'common']);
  const router = useRouter();
  const { exactMatch, expanded, placeId, buildingId, theme } = useLocalSearchParams<{
    exactMatch?: string;
    expanded?: string;
    placeId?: string;
    buildingId?: string;
    // 명지도 검색 화면의 테마지도 카드에서 넘어온 테마 id
    theme?: string;
  }>();
  // 딥링크 진입 식별자. 즐겨찾기 목록 등 다른 화면에서 지도로 돌아올 때 이 값으로
  // place/building 레이어를 바로 열고 카메라·핀을 맞춘다 (아래 딥링크 useEffect들 참고).
  const rawPlaceId = Array.isArray(placeId) ? placeId[0] : placeId;
  const numericPlaceId = rawPlaceId ? Number(rawPlaceId) : NaN;
  const rawBuildingId = Array.isArray(buildingId) ? buildingId[0] : buildingId;
  const numericBuildingId = rawBuildingId ? Number(rawBuildingId) : NaN;
  const { selectedSearchResult, clearSearchResult } = useMapSearchSelection();
  const insets = useSafeAreaInsets();
  const [sheetStack, setSheetStack] = React.useState<SheetScreen[]>([]);
  const [userLocation, setUserLocation] = React.useState<UserLocationData | null>(null);
  // 현위치가 캠퍼스 중심에서 CAMPUS_RADIUS_KM를 벗어난 경우 안내 다이얼로그 표시 여부
  const [isOutOfCampusRange, setIsOutOfCampusRange] = React.useState(false);
  const [showQuickTooltips, setShowQuickTooltips] = React.useState(true);
  const quickTooltipOpacity = React.useRef(new Animated.Value(1)).current;
  const quickTooltipDismissedRef = React.useRef(false);
  const quickTooltipTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mapRef = React.useRef<NaverMapHandle>(null);
  const bottomSheetRef = React.useRef<BottomSheet>(null);
  const locationSubscriptionRef = React.useRef<Location.LocationSubscription | null>(null);
  const headingSubscriptionRef = React.useRef<Location.LocationSubscription | null>(null);

  // 스택 레이어별 ref/현재 index/가려지기 전 index 를 추적 (렌더링 없이 즉시 스냅해야 해서 state가 아닌 ref로 관리)
  const layerRefsRef = React.useRef(new Map<string, React.RefObject<BottomSheet | null>>());
  const layerIndexRef = React.useRef(new Map<string, number>([[BASE_LAYER_KEY, 0]]));
  const restoreIndexRef = React.useRef(new Map<string, number>());
  // close()로 완전히 숨긴 레이어의 key. close()는 index -1에 도달하면 항상 onClose를 발생시키는데,
  // 위에 새 레이어가 덮여서 숨겨진 것도 실제 pop과 똑같이 onClose가 발생하므로 이 표시로 구분해서
  // handleLayerClosed가 "덮여서 숨겨진 것"은 스택에서 제거하지 않고 그냥 무시하도록 한다.
  const suppressCloseRef = React.useRef(new Set<string>());

  function getLayerRef(key: string): React.RefObject<BottomSheet | null> {
    if (key === BASE_LAYER_KEY) return bottomSheetRef;
    let ref = layerRefsRef.current.get(key);
    if (!ref) {
      ref = React.createRef<BottomSheet>();
      layerRefsRef.current.set(key, ref);
    }
    return ref;
  }

  function updateLayerIndex(key: string, index: number) {
    layerIndexRef.current.set(key, index);
  }

  // 지도에서 핀을 다시 누르면 내려 둔 시트(10%)를 절반까지 올려 내용이 보이게 한다 (더 올려 둔 경우는 그대로)
  function raiseLayer(key: string) {
    if ((layerIndexRef.current.get(key) ?? 1) >= 1) return;
    getLayerRef(key).current?.snapToIndex(1);
  }

  const hideQuickTooltips = React.useCallback(
    (animated = false) => {
      if (quickTooltipDismissedRef.current) return;

      quickTooltipDismissedRef.current = true;
      if (quickTooltipTimerRef.current) {
        clearTimeout(quickTooltipTimerRef.current);
        quickTooltipTimerRef.current = null;
      }
      quickTooltipOpacity.stopAnimation();

      if (!animated) {
        quickTooltipOpacity.setValue(0);
        setShowQuickTooltips(false);
        return;
      }

      Animated.timing(quickTooltipOpacity, {
        toValue: 0,
        duration: QUICK_TOOLTIP_FADE_MS,
        useNativeDriver: true,
      }).start(() => {
        setShowQuickTooltips(false);
      });
    },
    [quickTooltipOpacity]
  );

  React.useEffect(() => {
    if (!showQuickTooltips) return;

    quickTooltipOpacity.setValue(1);
    quickTooltipTimerRef.current = setTimeout(() => {
      hideQuickTooltips(true);
    }, QUICK_TOOLTIP_VISIBLE_MS);

    return () => {
      if (quickTooltipTimerRef.current) {
        clearTimeout(quickTooltipTimerRef.current);
        quickTooltipTimerRef.current = null;
      }
    };
  }, [hideQuickTooltips, quickTooltipOpacity, showQuickTooltips]);

  // 새 레이어를 스택 맨 위에 push. 지금 맨 위에 있던 레이어(또는 base)는 애니메이션 없이 즉시 완전히 숨긴다(close)
  function pushSheet(screen: SheetScreenInit, initialIndex = 1) {
    const belowKey = sheetStack.length > 0 ? sheetStack[sheetStack.length - 1].key : BASE_LAYER_KEY;
    restoreIndexRef.current.set(belowKey, layerIndexRef.current.get(belowKey) ?? 1);
    if (belowKey !== BASE_LAYER_KEY) suppressCloseRef.current.add(belowKey);
    getLayerRef(belowKey).current?.close({ duration: 0 });

    const key = `${screen.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setSheetStack((prev) => [...prev, { ...screen, key, initialIndex }]);
  }

  // 맨 위 레이어를 pop (닫힘 애니메이션이 끝나면 handleLayerClosed에서 실제로 스택/아래 레이어 복원 처리)
  function popSheet() {
    if (sheetStack.length === 0) return;
    const top = sheetStack[sheetStack.length - 1];
    getLayerRef(top.key).current?.close({ duration: 0 });
  }

  // 레이어 하나의 닫힘이 끝났을 때: 위에 새 레이어가 덮여서 숨겨진 것이면 무시하고,
  // 실제로 pop된 것이면 스택에서 제거하고 가려져 있던 아래 레이어를 원래 index로 즉시 복원
  function handleLayerClosed(key: string, belowKey: string) {
    if (suppressCloseRef.current.has(key)) {
      suppressCloseRef.current.delete(key);
      return;
    }

    setSheetStack((prev) => {
      const index = prev.findIndex((s) => s.key === key);
      return index === -1 ? prev : prev.slice(0, index);
    });
    layerRefsRef.current.delete(key);

    const restoreIndex = restoreIndexRef.current.get(belowKey) ?? 1;
    restoreIndexRef.current.delete(belowKey);
    getLayerRef(belowKey).current?.snapToIndex(restoreIndex, { duration: 0 });
  }

  // 스택을 모두 닫고 base(건물 목록)를 원래 높이로 되돌린다 (켜진 칩을 다시 눌러 해제할 때)
  function closeAllLayers() {
    const baseIndex = restoreIndexRef.current.get(BASE_LAYER_KEY) ?? 1;
    resetStack();
    bottomSheetRef.current?.snapToIndex(baseIndex, { duration: 0 });
  }

  // 스택을 통째로 비움 (애니메이션 없이 즉시 언마운트 — bus/칩 재선택처럼 완전히 다른 컨텍스트로 전환할 때 사용)
  function resetStack() {
    setSheetStack([]);
    layerRefsRef.current.clear();
    restoreIndexRef.current.clear();
    suppressCloseRef.current.clear();
  }

  // 뒤로가기(안드로이드 하드웨어, 웹 브라우저)로 맨 위 시트부터 하나씩 닫는다. 막지 않으면 명지도를 떠나 이전 페이지(홈)로 간다.
  // 리스너는 한 번만 달고, 최신 스택은 ref로 읽는다
  const sheetDepth = sheetStack.length;
  const sheetDepthRef = React.useRef(sheetDepth);
  sheetDepthRef.current = sheetDepth;
  const popSheetRef = React.useRef(popSheet);
  popSheetRef.current = popSheet;

  React.useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheetDepthRef.current === 0) return false;
      popSheetRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  // 웹: 시트가 떠 있는 동안 같은 주소의 기록을 하나 더 쌓아 두고(가드), 뒤로가기로 가드에서 빠져나오면 시트를 하나 닫는다.
  // 시트가 남아 있으면 가드를 다시 쌓는다. 가드는 현재 기록 상태를 복사해 expo-router가 같은 화면으로 인식한다.
  // 다른 화면(층별 안내도 등)에서 뒤로 와서 가드에 도착한 경우는 시트를 닫지 않는다
  React.useEffect(() => {
    if (Platform.OS !== 'web' || sheetDepth === 0) return;
    if (window.history.state?.[SHEET_HISTORY_GUARD]) return;
    window.history.pushState({ ...window.history.state, [SHEET_HISTORY_GUARD]: true }, '');
  }, [sheetDepth]);

  React.useEffect(() => {
    if (Platform.OS !== 'web') return;
    function onPopState(event: PopStateEvent) {
      if (event.state?.[SHEET_HISTORY_GUARD]) return;
      if (sheetDepthRef.current > 0) popSheetRef.current();
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // 스택에서 각 종류별 활성 식별자 도출 (현재는 종류당 최대 1개만 존재하므로 find로 충분)
  const selectedCategoryCode = React.useMemo(
    () =>
      sheetStack.find((s): s is Extract<SheetScreen, { kind: 'places' }> => s.kind === 'places')
        ?.categoryCode ?? null,
    [sheetStack]
  );
  const selectedThemeId = React.useMemo(
    () =>
      sheetStack.find((s): s is Extract<SheetScreen, { kind: 'theme' }> => s.kind === 'theme')
        ?.themeId ?? null,
    [sheetStack]
  );
  const selectedBuildingId = React.useMemo(
    () =>
      sheetStack.find((s): s is Extract<SheetScreen, { kind: 'building' }> => s.kind === 'building')
        ?.buildingId ?? null,
    [sheetStack]
  );
  const selectedPlaceId = React.useMemo(
    () =>
      sheetStack.find((s): s is Extract<SheetScreen, { kind: 'place' }> => s.kind === 'place')
        ?.placeId ?? null,
    [sheetStack]
  );
  const selectedBusStation = React.useMemo(
    () =>
      sheetStack.find((s): s is Extract<SheetScreen, { kind: 'bus' }> => s.kind === 'bus')
        ?.station ?? null,
    [sheetStack]
  );

  // 정류장(station A/B)과 버스 마커 id는 1:1 대응이라(BUS_STOPS), station에서 마커 id를 그대로 도출한다.
  const selectedBusStopId = React.useMemo(
    () => BUS_STOPS.find((s) => s.station === selectedBusStation)?.id,
    [selectedBusStation]
  );

  // category 시트에서 고른 칩이 헤더 고정 목록(QUICK_CHIPS)에 없으면, 그 칩을 헤더 맨 앞(bus보다도 앞)에
  // 임시로 끼워 넣어 보여준다. 별도 state 없이 selectedCategoryCode에서 파생시키므로, 다른 칩을 선택해
  // selectedCategoryCode가 바뀌는 순간 자동으로 사라진다(누적되지 않음).
  const displayChips = React.useMemo(() => {
    if (!selectedCategoryCode || QUICK_CHIP_IDS.includes(selectedCategoryCode)) return QUICK_CHIPS;

    const extraChip = ALL_CHIPS.find((c) => c.id === selectedCategoryCode);
    if (!extraChip) return QUICK_CHIPS;

    return [extraChip, ...QUICK_CHIPS];
  }, [selectedCategoryCode]);

  // 검색 결과 마커 (place marker 스타일 재사용)
  const searchResultMarkers = React.useMemo(
    () =>
      selectedSearchResult
        ? [
            {
              id: `search:${selectedSearchResult.type}:${selectedSearchResult.id}`,
              latitude: selectedSearchResult.latitude,
              longitude: selectedSearchResult.longitude,
              name: selectedSearchResult.name,
            },
          ]
        : [],
    [selectedSearchResult]
  );

  const searchResultMarkerIcon = React.useMemo(
    () =>
      selectedSearchResult
        ? getMapIconKey(selectedSearchResult.iconKey, selectedSearchResult.categoryCode)
        : undefined,
    [selectedSearchResult]
  );

  // 거리 기준점은 기기 현위치다. 현위치를 모르면 좌표를 보내지 않고, 서버가 거리 없이(null) 응답하므로
  // 화면은 distanceMeters가 null인 곳의 거리 표시를 숨긴다.
  // 좌표는 소수 3자리(약 100m)로 맞춰서, 걸을 때마다 쿼리 키가 바뀌어 다시 불러와지는 것을 줄인다
  const originLatitude = userLocation ? roundCoordinate(userLocation.latitude) : undefined;
  const originLongitude = userLocation ? roundCoordinate(userLocation.longitude) : undefined;

  // 건물 목록 조회
  const { data: buildings = [], isPending: isBuildingsPending } = useQuery({
    queryKey: ['map-buildings', originLatitude, originLongitude],
    queryFn: () => getBuildings(originLatitude, originLongitude),
  });

  // 건물 상세 조회
  // placeholderData(keepPreviousData)를 쓰지 않는다: 스택 레이어는 building이 바뀌면 새로 push되는데,
  // 이전 건물의 데이터를 placeholder로 유지하면 renderStackScreenContent의 로딩 스피너 분기가
  // 건너뛰어져서 새 레이어에 이전 건물 정보가 잠깐 그대로 보이는 버그가 생긴다.
  const { data: selectedBuildingDetail } = useQuery({
    queryKey: ['map-building-detail', selectedBuildingId, originLatitude, originLongitude],
    queryFn: () => getBuildingDetail(selectedBuildingId!, originLatitude, originLongitude),
    enabled: selectedBuildingId !== null,
  });

  // 장소(비건물) 상세 조회 (건물 상세와 동일한 이유로 placeholderData 미사용)
  const { data: selectedPlaceDetail } = useQuery({
    queryKey: ['map-place-detail', selectedPlaceId, originLatitude, originLongitude],
    queryFn: () => getPlaceDetail(selectedPlaceId!, originLatitude, originLongitude),
    enabled: selectedPlaceId !== null,
  });

  // placeId/buildingId 딥링크로 연 상세가 로드되면 그 좌표로 카메라를 맞춘다.
  // 클릭으로 연 경우(onBuildingMarkerPress/selectCategoryPin)는 이미 클릭 시점에 자체적으로
  // animateCameraTo를 호출하므로 이 두 effect는 딥링크로 연 경우에만(카테고리/검색 마커가 없는 상태) 동작한다.
  // *IdRef로 같은 상세에 대해 한 번만 이동시킨다 — refetch로 selectedPlaceDetail/selectedBuildingDetail
  // 참조가 바뀔 때마다 카메라가 다시 튀는 것을 막기 위함.
  const focusedPlaceIdRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!selectedPlaceDetail || selectedPlaceId !== numericPlaceId) return;
    if (focusedPlaceIdRef.current === selectedPlaceDetail.id) return;
    focusedPlaceIdRef.current = selectedPlaceDetail.id;
    mapRef.current?.animateCameraTo(selectedPlaceDetail.latitude, selectedPlaceDetail.longitude);
  }, [selectedPlaceDetail, selectedPlaceId, numericPlaceId]);

  const focusedBuildingIdRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!selectedBuildingDetail || selectedBuildingId !== numericBuildingId) return;
    if (focusedBuildingIdRef.current === selectedBuildingDetail.id) return;
    focusedBuildingIdRef.current = selectedBuildingDetail.id;
    mapRef.current?.animateCameraTo(
      selectedBuildingDetail.latitude,
      selectedBuildingDetail.longitude
    );
  }, [selectedBuildingDetail, selectedBuildingId, numericBuildingId]);

  // 카테고리 밖에서 연 장소(딥링크, 검색 결과·자동완성 선택)의 핀. 건물은 buildingMarkers가 항상(검색/카테고리 미선택 시)
  // 전체 목록으로 그려지고 있어 이미 핀이 보이지만, 장소는 카테고리를 선택해야만 categoryMarkers가 채워지므로
  // 별도로 핀 하나를 그려줘야 한다. 검색 선택은 selectedSearchResult가 시트를 연 직후 지워지므로 상세 데이터 기준으로 그린다
  const focusedPlaceMarkers = React.useMemo(
    () =>
      selectedPlaceDetail && selectedPlaceDetail.id === selectedPlaceId
        ? [
            {
              id: String(selectedPlaceDetail.id),
              latitude: selectedPlaceDetail.latitude,
              longitude: selectedPlaceDetail.longitude,
              name: selectedPlaceDetail.name,
            },
          ]
        : [],
    [selectedPlaceDetail, selectedPlaceId]
  );

  const focusedPlaceMarkerIcon = React.useMemo(
    () =>
      selectedPlaceDetail
        ? getMapIconKey(selectedPlaceDetail.iconKey ?? '', selectedPlaceDetail.categoryCode)
        : undefined,
    [selectedPlaceDetail]
  );

  // 칩 클릭 시 장소/건물 목록 조회 (무한 스크롤 페이지네이션)
  const {
    data: categoryPinsPages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isPending: isCategoryPinsLoading,
  } = useInfiniteQuery({
    queryKey: ['map-category-pins', selectedCategoryCode, originLatitude, originLongitude],
    queryFn: ({ pageParam }) =>
      getCategoryPins(selectedCategoryCode!, originLatitude, originLongitude, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < MAP_CATEGORY_PINS_PAGE_SIZE ? undefined : allPages.length,
    enabled: selectedCategoryCode !== null,
    placeholderData: keepPreviousData,
  });

  const categoryPins = React.useMemo(
    () => categoryPinsPages?.pages.flat() ?? [],
    [categoryPinsPages]
  );

  function onCategoryPinsEndReached() {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }

  // places 스택 레이어 스크롤이 하단에 가까워지면 다음 페이지 로드
  function onPlacesScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    const isCloseToBottom = contentOffset.y + layoutMeasurement.height >= contentSize.height - 100;
    if (isCloseToBottom) onCategoryPinsEndReached();
  }

  // 테마지도 장소 목록 (테마당 10곳 안팎이라 한 번에 받는다)
  const {
    data: themePinsData,
    isPending: isThemePinsLoading,
    isPlaceholderData: isThemePinsPlaceholder,
  } = useQuery({
    queryKey: ['map-theme-pins', selectedThemeId, originLatitude, originLongitude],
    queryFn: () => getMapThemePins(selectedThemeId!, originLatitude, originLongitude),
    enabled: selectedThemeId !== null,
    placeholderData: keepPreviousData,
  });
  // 데이터가 없을 때 매 렌더 새 배열이 생기면 마커가 계속 다시 그려지므로 같은 참조를 유지한다
  const themePins = React.useMemo(() => themePinsData ?? [], [themePinsData]);
  // 시트 제목용. 검색 화면에서 이미 받은 캐시를 그대로 쓴다
  const { data: mapThemes = [] } = useQuery({
    queryKey: MAP_THEMES_QUERY_KEY,
    queryFn: getMapThemes,
    enabled: selectedThemeId !== null,
    staleTime: 60 * 60 * 1000,
  });
  const selectedTheme = mapThemes.find((item) => item.id === selectedThemeId);

  // 테마를 열면 첫 장소로 카메라를 옮긴다. 지도가 다른 곳을 보고 있으면 테마 핀이 화면 밖에 있을 수 있어서다
  // (다른 테마로 바꾸는 동안 이전 테마 결과가 잠깐 남아 있으므로 placeholder일 때는 기다린다)
  const focusedThemeIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!selectedThemeId) {
      focusedThemeIdRef.current = null;
      return;
    }
    const firstPin = themePinsData?.[0];
    if (!firstPin || isThemePinsPlaceholder || focusedThemeIdRef.current === selectedThemeId)
      return;
    focusedThemeIdRef.current = selectedThemeId;
    mapRef.current?.animateCameraTo(firstPin.latitude, firstPin.longitude, 16);
  }, [selectedThemeId, themePinsData, isThemePinsPlaceholder]);

  const themeMarkers = React.useMemo(
    () =>
      themePins.map((pin) => ({
        id: String(pin.id),
        latitude: pin.latitude,
        longitude: pin.longitude,
        name: pin.name,
      })),
    [themePins]
  );

  // 내 사진첩 기준 "다녀온 곳"(리뷰 남길 곳) 핀. iOS에서 사진 권한이 있을 때만 생긴다
  const visitedPlaces = useVisitedPlaces();
  // 내가 리뷰를 남긴 곳. 다녀온 곳 핀을 켰을 때 가는 파란 핀으로 같이 띄워 어디에 리뷰를 남겼는지 보여준다
  const myReviews = useMyPlaceReviews();
  const myReviewMarkers = React.useMemo(
    () => [
      ...new Map(
        myReviews.map((item) => [
          item.placeId,
          { id: String(item.placeId), latitude: item.latitude, longitude: item.longitude },
        ])
      ).values(),
    ],
    [myReviews]
  );
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const dismissVisitPhotos = useDismissPlacePhotos();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // 장소 시트 레이어별로 잰 "리뷰 N 영역 바로 위까지" 높이 (layerSnapPoints)
  const [placePeekHeights, setPlacePeekHeights] = React.useState<Record<string, number>>({});
  // 다녀온 곳 핀은 기본으로 숨기고, 왼쪽 아래 버튼을 눌렀을 때만 띄운다 (앱을 다시 열면 다시 숨김)
  const [visitedPinsShown, setVisitedPinsShown] = React.useState(false);
  // 지도 가운데와 줌 (이동·확대가 끝났을 때). 다녀온 곳 핀 묶음과 목록 순서를 지금 보는 곳에 맞추는 데 쓴다
  const [mapCamera, setMapCamera] = React.useState({
    latitude: CAMPUS_LATITUDE,
    longitude: CAMPUS_LONGITUDE,
    zoom: CAMPUS_ZOOM,
  });
  // 다녀온 곳 목록에서 눌러 지도를 옮긴 곳. 그 핀을 진하게, 맨 위로 그린다
  const [focusedVisitKey, setFocusedVisitKey] = React.useState<string | null>(null);
  // 지금 보고 있는 다녀온 곳 핀 (후보 고르기 시트, 또는 그 핀에서 연 가게 상세). 그 핀을 진하게, 맨 위로 그린다
  const selectedVisitKey = React.useMemo(() => {
    const visitScreen = sheetStack.find(
      (s): s is Extract<SheetScreen, { kind: 'visit' }> => s.kind === 'visit'
    );
    if (visitScreen) return visitScreen.markerId;
    if (focusedVisitKey) return focusedVisitKey;
    if (selectedPlaceId === null) return undefined;
    return visitedPlaces.places.find((visit) =>
      visit.candidates.some((candidate) => candidate.id === selectedPlaceId)
    )?.key;
  }, [sheetStack, focusedVisitKey, selectedPlaceId, visitedPlaces.places]);

  // 다녀온 곳 핀 = 건물 하나. 사진 위치로 가게를 정확히 가릴 수 없어서 가게 이름 없이 "내가 찍은 사진 N장"(아직 리뷰에 안 올린 사진)만 띄우고,
  // 누르면 사진을 보고 그 건물 가게를 고르게 한다. 화면에서 알약끼리 겹치는 핀을 하나로 묶고(사진 수 합계, lib/maps/cluster-visits.ts),
  // 지금 보고 있는 곳은 묶지 않고 따로 띄운다. 묶음은 줌으로만 정해져서 지도를 조금 옮겨도 핀이 튀지 않는다.
  // 묶음 핀은 묶인 곳들의 가운데에 두고, 누르면 지도를 확대해 건물별 핀으로 풀어 준다
  const reviewSuggestionMarkers = React.useMemo(() => {
    const visitMarkers = visitedPlaces.places.map((visit) => ({
      id: visit.key,
      latitude: visit.latitude,
      longitude: visit.longitude,
      // 이름 없이 사진 수만 ("내가 찍은 사진 N장", components/naver-map/building-label.ts reviewPinText)
      name: '',
      photoCount: visit.photos.length,
    }));
    const selectedMarkers = visitMarkers.filter((marker) => marker.id === selectedVisitKey);
    const groupedMarkers = clusterOverlappingPins(
      visitMarkers.filter((marker) => marker.id !== selectedVisitKey),
      mapCamera.zoom
    ).map(({ representative, members, position }) =>
      members.length === 1
        ? representative
        : {
            ...representative,
            ...position,
            id:
              VISIT_GROUP_ID_PREFIX + members.map((member) => member.id).join(VISIT_KEY_SEPARATOR),
            photoCount: members.reduce((sum, member) => sum + member.photoCount, 0),
          }
    );
    return [...selectedMarkers, ...groupedMarkers];
  }, [visitedPlaces.places, selectedVisitKey, mapCamera.zoom]);

  // "다녀온 곳 N" 버튼: 켜면 핀과 함께 전체 목록 시트를 띄우고, 끄면 둘 다 내린다
  function showVisitedPins() {
    setVisitedPinsShown(true);
    pushSheet({ kind: 'visit-list' });
  }

  function hideVisitedPins() {
    setVisitedPinsShown(false);
    setFocusedVisitKey(null);
    const top = sheetStack[sheetStack.length - 1] as SheetScreen | undefined;
    if (top?.kind === 'visit-list') popSheet();
  }

  // 목록에서 고른 가게로 지도를 옮기고 그 다녀온 곳 핀을 강조한다 (핀을 다시 누르면 그 곳 화면이 열린다)
  // 목록 시트는 가장 낮게 내려 지도를 넓게 보여준다 (아니다 싶으면 사용자가 다시 끌어올려 다른 곳을 찾는다)
  function focusVisitedPlace(visit: VisitedPlace) {
    setFocusedVisitKey(visit.key);
    mapRef.current?.animateCameraTo(visit.latitude, visit.longitude, 18);
    const top = sheetStack[sheetStack.length - 1] as SheetScreen | undefined;
    if (top?.kind === 'visit-list') getLayerRef(top.key).current?.snapToIndex(0);
  }

  // "내가 찍은 사진 N장" 핀을 누르면.
  // - 건물 하나: 그 건물 사진과 가게를 고르는 시트(visit)를 연다
  // - 여러 건물이 묶인 핀: 묶음이 처음 나뉘는 줌까지만 확대하고(zoomToSplit, 어느 정도 확대된 상태면 한 단계만) 건물마다 사진을
  //   보여주는 시트(visit-area)를 연다. 거기서 건물을 고르거나 지도에서 풀린 건물 핀을 누르면 visit 시트로 간다
  function onVisitedMarkerPress(markerId: string) {
    const isGroup = markerId.startsWith(VISIT_GROUP_ID_PREFIX);
    const visitKeys = isGroup
      ? markerId.slice(VISIT_GROUP_ID_PREFIX.length).split(VISIT_KEY_SEPARATOR)
      : [markerId];
    const visits = visitedPlaces.places.filter((visit) => visitKeys.includes(visit.key));
    if (!visits.length) return;
    hideQuickTooltips();
    clearSearchResult();
    // 묶음이면 처음 나뉘는 줌까지 확대하되, 풀린 핀이 시트에 가리지 않고 다 보이는 줌을 넘지 않는다. 건물 하나면 줌은 그대로
    const center = {
      latitude:
        (Math.max(...visits.map((visit) => visit.latitude)) +
          Math.min(...visits.map((visit) => visit.latitude))) /
        2,
      longitude:
        (Math.max(...visits.map((visit) => visit.longitude)) +
          Math.min(...visits.map((visit) => visit.longitude))) /
        2,
    };
    mapRef.current?.animateCameraTo(
      center.latitude,
      center.longitude,
      isGroup
        ? Math.min(
            zoomToSplit(visits, mapCamera.zoom, VISIT_GROUP_MAX_ZOOM),
            zoomToFit(
              visits,
              windowWidth - VISIT_FIT_SIDE_PADDING * 2,
              visibleMapHeightAroundPivot() - VISIT_FIT_VERTICAL_PADDING * 2,
              VISIT_GROUP_MAX_ZOOM
            )
          )
        : undefined
    );
    // 건물 시트는 처음에 가장 최근에 간 날 사진을 골라 둔다 (보통 한 가게에서 찍은 사진이다)
    const nextScreen: SheetScreenInit = isGroup
      ? { kind: 'visit-area', markerId, visitKeys }
      : {
          kind: 'visit',
          markerId,
          visitKeys,
          selectedPhotoIds: (
            groupPhotosByDay(visits.flatMap((visit) => visit.photos))[0]?.photos ?? []
          )
            .slice(0, MAX_REVIEW_PHOTO_COUNT)
            .map((photo) => photo.id),
        };
    const top = sheetStack[sheetStack.length - 1] as SheetScreen | undefined;
    if (top?.kind === nextScreen.kind) {
      setSheetStack((prev) => [
        ...prev.slice(0, -1),
        { ...nextScreen, key: top.key, initialIndex: top.initialIndex },
      ]);
      raiseLayer(top.key);
      return;
    }
    pushSheet(nextScreen);
  }

  // 묶음 핀을 확대할 때 풀린 핀이 다 보여야 하는 높이. 카메라 목표는 지도 위에서 2/5 지점에 온다(naver-map.native.tsx CAMERA_PIVOT,
  // 아래를 덮는 시트 때문). 그 지점에서 위로는 검색창·칩 아래까지, 아래로는 중간 높이(50%) 시트 위까지 중 짧은 쪽의 두 배다
  function visibleMapHeightAroundPivot() {
    const pivotY = windowHeight * MAP_CAMERA_PIVOT_Y;
    return (
      2 *
      Math.min(
        pivotY - insets.top - MAP_TOP_CONTROLS_HEIGHT,
        windowHeight * VISIT_SHEET_MIDDLE_RATIO - pivotY
      )
    );
  }

  // 건물 시트 맨 위 사진 줄에서 고른 사진을 바꾼다
  function changeVisitSelection(layerKey: string, selectedPhotoIds: string[]) {
    setSheetStack((prev) =>
      prev.map((screen) =>
        screen.key === layerKey && screen.kind === 'visit'
          ? { ...screen, selectedPhotoIds }
          : screen
      )
    );
  }

  // 건물 시트에서 스크롤해도 위에 붙어 있는 사진 줄. 다른 화면은 없다
  function renderStackScreenHeader(screen: SheetScreen) {
    if (screen.kind !== 'visit') return undefined;
    const visits = visitedPlaces.places.filter((visit) => screen.visitKeys.includes(visit.key));
    if (!visits.length) return undefined;
    return (
      <VisitPhotosHeader
        visits={visits}
        selectedIds={screen.selectedPhotoIds}
        onChangeSelection={(photoIds) => changeVisitSelection(screen.key, photoIds)}
        onClose={popSheet}
      />
    );
  }

  // 네이버 기본 글자(심벌)를 누르면 이름·위치로 우리 건물·가게를 찾아 그 시트를 연다. 없으면 가게 종류를 골라 바로 리뷰를 쓰는 시트.
  // 서버(모든 카테고리, 전수조사로 추가한 가게 포함)에 먼저 묻고, 서버에 API가 없거나 실패하면 앱 안 목록으로 대조한다
  async function onSymbolPress(symbol: SymbolPoint) {
    const match = await matchMapSymbol(symbol.caption, symbol.latitude, symbol.longitude).catch(
      () => findSymbolMatchInApp(symbol)
    );
    if (match?.type === 'BUILDING') {
      onBuildingMarkerPress(String(match.id));
      return;
    }
    if (match) {
      selectCategoryPin({
        id: match.id,
        type: 'FACILITY',
        latitude: match.latitude,
        longitude: match.longitude,
      });
      return;
    }

    hideQuickTooltips();
    clearSearchResult();
    mapRef.current?.animateCameraTo(symbol.latitude, symbol.longitude);
    const top = sheetStack[sheetStack.length - 1] as SheetScreen | undefined;
    if (top?.kind === 'symbol') {
      setSheetStack((prev) => [
        ...prev.slice(0, -1),
        {
          kind: 'symbol',
          caption: symbol.caption,
          latitude: symbol.latitude,
          longitude: symbol.longitude,
          key: top.key,
          initialIndex: top.initialIndex,
        },
      ]);
      raiseLayer(top.key);
      return;
    }
    pushSheet({
      kind: 'symbol',
      caption: symbol.caption,
      latitude: symbol.latitude,
      longitude: symbol.longitude,
    });
  }

  // 네이버 글자 시트에서 리뷰 쓰기로 띵고 장소가 생기면 같은 레이어를 그 장소 상세로 바꾼다
  function replaceSymbolWithPlace(layerKey: string, placeId: number) {
    setSheetStack((prev) =>
      prev.map((screen) =>
        screen.key === layerKey
          ? { kind: 'place', placeId, key: screen.key, initialIndex: screen.initialIndex }
          : screen
      )
    );
  }

  // 서버 대조를 못 쓸 때: 캠퍼스 건물 → 대동명지도 가게 순으로 앱이 가진 목록에서 찾는다
  async function findSymbolMatchInApp(symbol: SymbolPoint): Promise<MapSymbolMatch> {
    const building = findSymbolMatch(symbol, buildings);
    if (building) {
      return {
        id: building.id,
        type: 'BUILDING',
        latitude: building.latitude,
        longitude: building.longitude,
      };
    }
    // 가게 목록은 다녀온 곳 찾기와 같은 캐시라 보통 이미 받아 둔 상태다. 실패하면 없는 곳으로 보여준다
    const places = await fetchReviewablePlaces(queryClient).catch(() => []);
    const place = findSymbolMatch(
      symbol,
      places.map((reviewablePlace) => ({ ...reviewablePlace, name: reviewablePlace.title }))
    );
    return place
      ? { id: place.id, type: 'PLACE', latitude: place.latitude, longitude: place.longitude }
      : null;
  }

  // "내가 찍은 사진 N장" 핀 시트에서 가게를 고르면 고른 사진이 붙은 리뷰 쓰기 화면으로 바로 간다
  // (sheet-place-detail.tsx의 openWriteReview와 같은 경로·파라미터)
  function writeVisitReview(candidate: VisitedPlaceCandidate, photoIds: string[]) {
    if (!user) {
      showLoginRequiredModal();
      return;
    }
    router.push({
      pathname: '/maps/reviews/write',
      params: {
        placeId: String(candidate.id),
        placeName: candidate.name,
        categoryCode: candidate.categoryCode,
        latitude: String(candidate.latitude),
        longitude: String(candidate.longitude),
        ...(photoIds.length ? { photoIds: photoIds.join(',') } : {}),
      },
    });
  }

  // 검색·칩·테마·버스·장소 핀이 하나도 떠 있지 않은 기본 지도 상태
  const isMapOverlayFree =
    !selectedSearchResult &&
    !selectedCategoryCode &&
    !selectedThemeId &&
    !selectedBusStation &&
    focusedPlaceMarkers.length === 0;

  // 캠퍼스 건물 마커
  const buildingMarkers = React.useMemo(
    () =>
      buildings.map((building) => ({
        id: String(building.id),
        latitude: building.latitude,
        longitude: building.longitude,
        name: BUILDING_LABEL_SHORT_NAMES[building.name]
          ? t(BUILDING_LABEL_SHORT_NAMES[building.name])
          : building.name,
      })),
    [buildings, t]
  );

  // 건물 시트 호실 검색이 다른 건물에서 찾았을 때 붙일 이름
  const buildingNames = React.useMemo(
    () => Object.fromEntries(buildings.map((building) => [String(building.id), building.name])),
    [buildings]
  );

  // 칩 조회 결과 마커
  const categoryMarkers = React.useMemo(
    () =>
      categoryPins.map((pin) => ({
        id: String(pin.id),
        latitude: pin.latitude,
        longitude: pin.longitude,
        name: pin.name,
      })),
    [categoryPins]
  );

  // 칩 조회 결과 마커에 표시할 아이콘 (선택된 칩의 아이콘 사용, 대동명지도는 RestaurantIcon 고정)
  const categoryMarkerIcon = React.useMemo(() => {
    if (selectedCategoryCode === 'daedong') return 'RestaurantIcon';

    for (const category of CATEGORIES) {
      const chip = category.chips.find((c) => c.id === selectedCategoryCode);
      if (chip) return chip.iconKey;
    }
    return 'BuildingIcon';
  }, [selectedCategoryCode]);

  // 검색 화면의 테마지도 카드로 진입한 경우: 테마 장소 목록 레이어를 바로 push
  const rawThemeId = Array.isArray(theme) ? theme[0] : theme;
  React.useEffect(() => {
    if (!rawThemeId) return;
    clearSearchResult();
    resetStack();
    pushSheet({ kind: 'theme', themeId: rawThemeId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearSearchResult, rawThemeId]);

  // 딥링크(placeId/buildingId 쿼리 파라미터)로 진입한 경우: place/building 레이어를 바로 push
  // (expanded=true는 place에서만 씀 — 즐겨찾기 목록 등 buildingId로 들어오는 경로는 항상 기본 높이로 연다)
  React.useEffect(() => {
    if (!Number.isNaN(numericPlaceId)) {
      clearSearchResult();
      resetStack();
      pushSheet({ kind: 'place', placeId: numericPlaceId }, expanded === 'true' ? 2 : 1);
      return;
    }

    if (!Number.isNaN(numericBuildingId)) {
      clearSearchResult();
      resetStack();
      pushSheet({ kind: 'building', buildingId: numericBuildingId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearSearchResult, expanded, exactMatch, placeId, buildingId]);

  React.useEffect(() => {
    if (!selectedSearchResult) return;

    const searchResult = selectedSearchResult;
    resetStack();
    // 카메라는 여기서 한 번만 옮긴다. camera prop으로도 같은 위치를 주면 시트 높이 보정(pivot)이 다른 이동이
    // 동시에 걸리고, 곧바로 검색 결과를 지우며 camera가 풀려 이동이 끊기면서 지도가 덜 그려진 채 보인다
    mapRef.current?.animateCameraTo(searchResult.latitude, searchResult.longitude, 17);

    if (searchResult.type === 'BUILDING') {
      pushSheet({ kind: 'building', buildingId: searchResult.id });
    } else {
      pushSheet({ kind: 'place', placeId: searchResult.id });
    }
    clearSearchResult();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSearchResult]);

  // 캠퍼스 건물 마커 클릭 → building 레이어를 base 위에 바로 push
  function onBuildingMarkerPress(id: string) {
    const building = buildings.find((b) => String(b.id) === id);
    if (!building) return;
    const top = sheetStack[sheetStack.length - 1] as SheetScreen | undefined;
    // 이미 선택돼있는 건물 핀을 또 클릭한 경우 - 내려 둔 시트만 다시 올린다
    if (selectedBuildingId === building.id) {
      if (top?.kind === 'building') raiseLayer(top.key);
      return;
    }

    hideQuickTooltips();
    clearSearchResult();
    mapRef.current?.animateCameraTo(building.latitude, building.longitude);

    // 건물 상세가 이미 맨 위에 떠 있는 상태에서 다른 건물 핀을 클릭한 경우
    // resetStack()으로 스택을 지우면 base가 close()된 상태 그대로 복귀 index 정보(restoreIndexRef)가
    // 유실돼 나중에 스택을 닫을 때 base가 엉뚱한 위치로 스냅되는 버그가 있었다.
    // selectCategoryPin과 동일하게 top을 새 내용으로 교체만 해서 base를 건드리지 않는다.
    if (top && top.kind === 'building') {
      setSheetStack((prev) => [
        ...prev.slice(0, -1),
        { kind: 'building', buildingId: building.id, key: top.key, initialIndex: top.initialIndex },
      ]);
      raiseLayer(top.key);
      return;
    }

    resetStack();
    pushSheet({ kind: 'building', buildingId: building.id });
  }

  // 칩 조회 결과 핀 선택 (건물 핀이면 건물 상세, 그 외는 장소 상세로 조회) - places 목록 위에 push
  // 마커 클릭과 리스트 항목 클릭에서 공통으로 사용
  function selectCategoryPin(pin: Pick<MapCategoryPin, 'id' | 'type' | 'latitude' | 'longitude'>) {
    const nextScreen: SheetScreenInit =
      pin.type === 'BUILDING'
        ? { kind: 'building', buildingId: pin.id }
        : { kind: 'place', placeId: pin.id };

    const top = sheetStack[sheetStack.length - 1] as SheetScreen | undefined;
    const isSameAsTop =
      (top?.kind === 'building' &&
        nextScreen.kind === 'building' &&
        top.buildingId === nextScreen.buildingId) ||
      (top?.kind === 'place' && nextScreen.kind === 'place' && top.placeId === nextScreen.placeId);
    // 이미 선택돼있는 핀을 또 클릭한 경우 - 내려 둔 시트만 다시 올린다
    if (isSameAsTop) {
      if (top) raiseLayer(top.key);
      return;
    }

    hideQuickTooltips();
    clearSearchResult();
    mapRef.current?.animateCameraTo(pin.latitude, pin.longitude);

    // 같은 종류의 상세 레이어가 이미 맨 위에 있으면 그 위에 또 쌓지 않고 내용만 교체한다
    // (지도 위 다른 핀을 연속으로 클릭할 때 상세 시트가 계속 쌓이는 것을 방지)
    if (top && top.kind === nextScreen.kind) {
      setSheetStack((prev) => [
        ...prev.slice(0, -1),
        { ...nextScreen, key: top.key, initialIndex: top.initialIndex },
      ]);
      raiseLayer(top.key);
      return;
    }

    pushSheet(nextScreen);
  }

  // 검색 결과 및 칩 조회 결과 마커 클릭
  function onPlaceMarkerPress(id: string) {
    hideQuickTooltips();

    if (
      selectedSearchResult &&
      id === `search:${selectedSearchResult.type}:${selectedSearchResult.id}`
    ) {
      mapRef.current?.animateCameraTo(
        selectedSearchResult.latitude,
        selectedSearchResult.longitude,
        17
      );
      bottomSheetRef.current?.snapToIndex(1);
      return;
    }

    const pin = [...categoryPins, ...themePins].find((p) => String(p.id) === id);
    if (!pin) return;

    selectCategoryPin(pin);
  }

  // 버스 정류장 마커 클릭 → bus 레이어를 base 위에 바로 push
  function onBusStopMarkerPress(id: string) {
    const busStop = BUS_STOPS.find((s) => s.id === id);
    if (!busStop) return;
    // 이미 선택돼있는 정류장 핀을 또 클릭한 경우 - 내려 둔 시트만 다시 올린다
    if (selectedBusStopId === id) {
      const top = sheetStack[sheetStack.length - 1];
      if (top) raiseLayer(top.key);
      return;
    }

    hideQuickTooltips();
    clearSearchResult();
    resetStack();
    mapRef.current?.animateCameraTo(busStop.latitude, busStop.longitude);
    pushSheet({ kind: 'bus', station: busStop.station });
  }

  // 검색 버튼 클릭
  function onSearchButtonPress() {
    hideQuickTooltips();

    router.push('/maps/search');
  }

  // 즐겨찾기 버튼 클릭
  function onFavoritesButtonPress() {
    hideQuickTooltips();

    router.push('/maps/favorites');
  }

  // 칩 클릭 동작 정의
  function onQuickChipPress(chipId: string) {
    hideQuickTooltips();

    // 이미 켜진 칩을 다시 누르면 선택을 해제하고 기본 화면(건물 목록)으로 돌아간다
    const isActiveChip =
      chipId === 'bus' ? selectedBusStation !== null : selectedCategoryCode === chipId;
    if (isActiveChip) {
      closeAllLayers();
      return;
    }

    // 버스 정류장 칩 클릭 → bus 레이어를 base 위에 바로 push
    if (chipId === 'bus') {
      clearSearchResult();
      resetStack();
      const stationA = BUS_STOPS.find((s) => s.station === 'A');
      if (stationA) mapRef.current?.animateCameraTo(stationA.latitude, stationA.longitude);
      pushSheet({ kind: 'bus', station: 'A' });
      return;
    }

    // 그 외 칩 클릭 시 해당 카테고리의 장소/건물 목록 조회
    clearSearchResult();
    resetStack();
    pushSheet({ kind: 'places', categoryCode: chipId });
  }

  // 사용자 위치 추적 시작 (native 전용, 지도의 현위치 오버레이 표시용)
  // heading은 여기서 다루지 않는다 - GPS 진행 방향은 정지 상태에서 부정확하므로
  // startWatchingUserHeading의 나침반 값을 덮어쓰지 않게 기존 heading을 그대로 유지한다
  async function startWatchingUserLocation() {
    if (Platform.OS === 'web' || locationSubscriptionRef.current) return;

    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) return;

    locationSubscriptionRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5 },
      (location) => {
        setUserLocation((prev) => ({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          heading: prev?.heading,
        }));
      }
    );
  }

  // 기기 나침반(자기장 센서) 방향 추적 시작 (native 전용)
  // GPS 진행 방향(coords.heading)과 달리 정지 상태에서도 실제 기기가 향한 방향을 반영한다
  async function startWatchingUserHeading() {
    if (Platform.OS === 'web' || headingSubscriptionRef.current) return;

    headingSubscriptionRef.current = await Location.watchHeadingAsync((heading) => {
      // trueHeading은 위치 권한이 없으면 -1이 오므로 이 경우 자기 방위(magHeading)로 대체
      const value = heading.trueHeading >= 0 ? heading.trueHeading : heading.magHeading;
      setUserLocation((prev) => (prev ? { ...prev, heading: value } : prev));
    });
  }

  // 이미 위치 권한이 허용된 경우, 화면 진입 시 바로 위치/방향 추적 시작
  React.useEffect(() => {
    if (Platform.OS === 'web') return;

    Location.getForegroundPermissionsAsync().then(({ status }) => {
      if (status === 'granted') {
        startWatchingUserLocation();
        startWatchingUserHeading();
      }
    });

    return () => {
      locationSubscriptionRef.current?.remove();
      locationSubscriptionRef.current = null;
      headingSubscriptionRef.current?.remove();
      headingSubscriptionRef.current = null;
    };
  }, []);

  // 학교로 돌아가기 버튼: 지도를 돌아다니다가 처음 열었을 때 화면(캠퍼스 중심, 건물 이름이 다 보이는 줌)으로 돌아간다.
  // 줌도 처음 값으로 되돌린다. 멀리 축소했거나 크게 확대한 채로 위치만 옮기면 캠퍼스가 한눈에 안 들어오기 때문
  function onCampusPress() {
    hideQuickTooltips();
    mapRef.current?.animateCameraTo(CAMPUS_LATITUDE, CAMPUS_LONGITUDE, CAMPUS_ZOOM);
  }

  // 현위치 찾기 버튼 클릭
  async function onCurrentLocationPress() {
    hideQuickTooltips();

    if (Platform.OS === 'web') {
      const geolocation = globalThis.navigator?.geolocation;

      if (!geolocation) {
        showAlert(t('location.errorTitle'), t('location.browserUnsupported'));
        return;
      }

      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 30000,
          });
        });

        if (
          getDistanceFromCampusKm(position.coords.latitude, position.coords.longitude) >
          CAMPUS_RADIUS_KM
        ) {
          setIsOutOfCampusRange(true);
          return;
        }

        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          heading: position.coords.heading ?? undefined,
        });
        mapRef.current?.animateCameraTo(position.coords.latitude, position.coords.longitude, 16);
      } catch {
        showAlert(t('location.errorTitle'), t('location.unavailable'));
      }

      return;
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;

    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      showAlert(t('location.servicesDisabledTitle'), t('location.servicesDisabledMessage'));
      return;
    }

    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      if (
        getDistanceFromCampusKm(location.coords.latitude, location.coords.longitude) >
        CAMPUS_RADIUS_KM
      ) {
        setIsOutOfCampusRange(true);
        return;
      }

      startWatchingUserLocation();
      startWatchingUserHeading();
      mapRef.current?.animateCameraTo(location.coords.latitude, location.coords.longitude, 16);
    } catch {
      showAlert(t('location.errorTitle'), t('location.unavailable'));
    }
  }

  // 더보기 버튼 클릭 (카테고리 시트를 base 위에 스택 레이어로 표시)
  function handleMoreCategories() {
    hideQuickTooltips();

    clearSearchResult();
    resetStack();
    pushSheet({ kind: 'category' });
  }

  // 스택 레이어 하나의 콘텐츠 렌더링 (상세 데이터 로딩 중에는 스피너 표시)
  // 레이어별 시트 높이. 장소 시트는 내용("리뷰 N" 영역 바로 위까지)을 재서 중간 높이로 쓰고, 화면의 30~85% 안으로 맞춘다
  function layerSnapPoints(screen: SheetScreen) {
    const peek = screen.kind === 'place' ? placePeekHeights[screen.key] : undefined;
    if (!peek) return SNAP_POINTS;
    const height = SHEET_HANDLE_HEIGHT + peek + PEEK_BOTTOM_MARGIN;
    return ['10%', Math.min(Math.max(height, windowHeight * 0.3), windowHeight * 0.85), '100%'];
  }

  function renderStackScreenContent(screen: SheetScreen) {
    if (screen.kind === 'category') {
      return <CategoryList onChipPress={onQuickChipPress} onClose={popSheet} />;
    }

    if (screen.kind === 'places') {
      if (screen.categoryCode === 'daedong') {
        return (
          <DaedongPlaceListSheet
            places={categoryPins}
            onPlacePress={selectCategoryPin}
            isFetchingNextPage={isFetchingNextPage}
            isLoading={isCategoryPinsLoading}
            onClose={popSheet}
          />
        );
      }
      return (
        <PlaceListSheet
          places={categoryPins}
          onPlacePress={selectCategoryPin}
          isFetchingNextPage={isFetchingNextPage}
          isLoading={isCategoryPinsLoading}
          onClose={popSheet}
        />
      );
    }

    if (screen.kind === 'theme') {
      return (
        <PlaceListSheet
          title={selectedTheme?.title}
          subtitle={selectedTheme?.subtitle}
          places={themePins}
          onPlacePress={selectCategoryPin}
          isLoading={isThemePinsLoading}
          onClose={popSheet}
        />
      );
    }

    if (screen.kind === 'building') {
      if (!selectedBuildingDetail) {
        return (
          <View className="items-center py-8">
            <ActivityIndicator />
          </View>
        );
      }
      return (
        <BuildingDetailSheet
          building={selectedBuildingDetail}
          buildingNames={buildingNames}
          onClose={popSheet}
        />
      );
    }

    if (screen.kind === 'bus') {
      return <BusInfoSheet station={screen.station} onClose={popSheet} />;
    }

    if (screen.kind === 'symbol') {
      return (
        <UnknownPlaceSheet
          caption={screen.caption}
          latitude={screen.latitude}
          longitude={screen.longitude}
          onClose={popSheet}
          onPlaceCreated={(placeId) => replaceSymbolWithPlace(screen.key, placeId)}
        />
      );
    }

    if (screen.kind === 'visit-list') {
      return (
        <VisitGroupSheet
          visits={visitedPlaces.places}
          title={t('visitList.title', { count: visitedPlaces.places.length })}
          description={t('visitList.description')}
          center={mapCamera}
          onSelect={focusVisitedPlace}
          onClose={hideVisitedPins}
        />
      );
    }

    if (screen.kind === 'visit-area') {
      const visits = visitedPlaces.places.filter((visit) => screen.visitKeys.includes(visit.key));
      return (
        <VisitAreaSheet
          visits={visits}
          onSelectBuilding={onVisitedMarkerPress}
          onClose={popSheet}
        />
      );
    }

    if (screen.kind === 'visit') {
      const visits = visitedPlaces.places.filter((visit) => screen.visitKeys.includes(visit.key));
      if (!visits.length) {
        return (
          <View className="items-center py-8">
            <Text className="text-grey-40 text-body05">{t('visitList.allReviewed')}</Text>
          </View>
        );
      }
      return (
        <VisitCandidatesSheet
          visits={visits}
          selectedIds={screen.selectedPhotoIds}
          onSelect={(candidate) => writeVisitReview(candidate, screen.selectedPhotoIds)}
          onDismissPhotos={(photoIds) => {
            dismissVisitPhotos.mutate({
              placeIds: visits.flatMap((visit) =>
                visit.candidates.map((candidate) => candidate.id)
              ),
              photoIds,
            });
            changeVisitSelection(screen.key, []);
          }}
        />
      );
    }

    if (!selectedPlaceDetail) {
      return (
        <View className="items-center py-8">
          <ActivityIndicator />
        </View>
      );
    }
    return (
      <PlaceDetailSheet
        place={selectedPlaceDetail}
        onClose={popSheet}
        onPeekHeightChange={(height) =>
          setPlacePeekHeights((prev) =>
            prev[screen.key] === height ? prev : { ...prev, [screen.key]: height }
          )
        }
      />
    );
  }

  return (
    <View
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={() => {
        hideQuickTooltips();
        return false;
      }}
    >
      {Platform.OS === 'web' && (
        <Head>
          <title>{PAGE_TITLE}</title>
          <meta name="description" content={PAGE_DESCRIPTION} />
          <meta property="og:title" content={PAGE_TITLE} />
          <meta property="og:description" content={PAGE_DESCRIPTION} />
        </Head>
      )}
      {/* 네이버 지도 */}
      <NaverMap
        ref={mapRef}
        initialLatitude={CAMPUS_LATITUDE}
        initialLongitude={CAMPUS_LONGITUDE}
        initialZoom={CAMPUS_ZOOM}
        // 버스 정류장 마커는 bus 레이어가 떠 있을 때만 노출 (카테고리/검색 화면에서는 지도가 혼잡해지는 것을 방지)
        busStopMarkers={selectedBusStation ? BUS_STOPS : []}
        // 장소 핀이 떠 있으면(검색·딥링크로 연 장소) 건물 번호 핀을 숨겨 찾은 위치만 눈에 띄게 한다 (지금은 번호 대신 건물 이름 라벨)
        buildingMarkers={isMapOverlayFree ? buildingMarkers : []}
        // 다녀온 곳 핀도 건물 라벨과 같이, 검색·칩·테마·버스로 다른 핀을 볼 때는 숨긴다
        reviewSuggestionMarkers={
          isMapOverlayFree && visitedPinsShown ? reviewSuggestionMarkers : []
        }
        onReviewSuggestionMarkerPress={onVisitedMarkerPress}
        myReviewMarkers={isMapOverlayFree && visitedPinsShown ? myReviewMarkers : []}
        onMyReviewMarkerPress={(id) => {
          const marker = myReviewMarkers.find((item) => item.id === id);
          if (!marker) return;
          selectCategoryPin({
            id: Number(id),
            type: 'FACILITY',
            latitude: marker.latitude,
            longitude: marker.longitude,
          });
        }}
        selectedReviewSuggestionId={selectedVisitKey}
        placeMarkers={
          selectedSearchResult
            ? searchResultMarkers
            : selectedCategoryCode
              ? categoryMarkers
              : selectedThemeId
                ? themeMarkers
                : focusedPlaceMarkers
        }
        placeMarkerIcon={
          selectedSearchResult
            ? searchResultMarkerIcon
            : selectedCategoryCode
              ? categoryMarkerIcon
              : selectedThemeId
                ? (THEME_MARKER_ICONS[selectedThemeId] ?? 'PinIcon')
                : focusedPlaceMarkerIcon
        }
        userLocation={userLocation}
        selectedBusStopId={selectedBusStopId}
        selectedBuildingId={selectedBuildingId !== null ? String(selectedBuildingId) : undefined}
        selectedPlaceId={selectedPlaceId !== null ? String(selectedPlaceId) : undefined}
        onInteraction={hideQuickTooltips}
        onBusStopMarkerPress={onBusStopMarkerPress}
        onBuildingMarkerPress={onBuildingMarkerPress}
        onPlaceMarkerPress={onPlaceMarkerPress}
        onSymbolPress={onSymbolPress}
        onCameraSettle={setMapCamera}
      />

      {/* 플로팅 헤더 */}
      <View
        style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 8 }}
        className="gap-2"
      >
        <View className="h-[60px]">
          {/* 검색바 행 */}
          <View className="flex-row gap-2 px-4 pb-2 pt-4">
            {/* 검색바 */}
            <View
              className="flex-1 flex-row items-center gap-1 rounded-xl bg-white px-3 py-[5px]"
              style={{
                boxShadow: '0px 2px 6px rgba(23,23,27,0.15), 0px 1px 4px rgba(23,23,27,0.15)',
              }}
            >
              <TouchableOpacity onPress={router.back} hitSlop={4}>
                <ThingoLogoSmall size={32} />
              </TouchableOpacity>
              <TouchableOpacity className="flex-1" onPress={onSearchButtonPress} hitSlop={4}>
                <Text className="text-grey-20 text-body05">{t('header.searchPlaceholder')}</Text>
              </TouchableOpacity>
              <SearchIcon size={24} className="text-grey-40" />
            </View>

            {/* 즐겨찾기 버튼 */}
            <View
              className="rounded-md bg-blue-35"
              style={{
                boxShadow: '0px 2px 6px rgba(23,23,27,0.15), 0px 1px 4px rgba(23,23,27,0.15)',
              }}
            >
              <TouchableOpacity
                className="items-center gap-[1px] px-1.5 py-[2.5px]"
                hitSlop={4}
                onPress={onFavoritesButtonPress}
              >
                <StarIcon size={24} className="text-blue-05" />
                <Text className="text-blue-05 text-caption05" style={{ fontSize: 9 }}>
                  {t('header.favorites')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 필터 칩 */}
        <View className="flex-row items-center">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="flex-row gap-1 py-2 px-4"
            className="flex-1"
          >
            {displayChips.map((chip) => {
              // 버스 칩은 selectedBusStation으로, 나머지 칩은 selectedCategoryCode로 활성 여부 판단
              const isActive =
                chip.id === 'bus' ? selectedBusStation !== null : selectedCategoryCode === chip.id;

              return (
                <View
                  key={chip.id}
                  className={cn(
                    'rounded-full border',
                    isActive ? 'border-blue-10 bg-blue-02' : 'border-white bg-white'
                  )}
                  style={{
                    shadowColor: '#17171B',
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.1,
                    shadowRadius: 4,
                    elevation: 2,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => onQuickChipPress(chip.id)}
                    className="flex-row items-center gap-0.5 py-1.5 pe-2 ps-1.5"
                    hitSlop={2}
                  >
                    <chip.Icon size={20} className={chip.iconClassName} />
                    <Text className="text-black text-caption02">{t(chip.labelKey)}</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </ScrollView>

          {/* 더보기 버튼 */}
          <View className="py-2 pe-4 ps-1.5">
            <View
              className="rounded-full bg-blue-02"
              style={{
                boxShadow: '0px 2px 6px rgba(23,23,27,0.15), 0px 1px 4px rgba(23,23,27,0.15)',
              }}
            >
              <TouchableOpacity onPress={handleMoreCategories} hitSlop={8} className="p-1">
                <MoreIcon size={24} className="text-blue-15" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {/* 지도 컨트롤 버튼 */}
      {showQuickTooltips &&
        sheetStack.length === 0 &&
        !selectedSearchResult &&
        Number.isNaN(numericPlaceId) &&
        Number.isNaN(numericBuildingId) && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: insets.top + 125,
              left: 0,
              right: 0,
            }}
          >
            <MapQuickTooltips opacity={quickTooltipOpacity} />
          </View>
        )}

      {isMapOverlayFree && (
        <VisitedPlacesButton
          status={visitedPlaces.status}
          count={visitedPlaces.places.length}
          isFetching={visitedPlaces.isFetching}
          pinsShown={visitedPinsShown}
          onTogglePins={visitedPinsShown ? hideVisitedPins : showVisitedPins}
          bottom={insets.bottom + 64}
          onFind={async () => {
            const response = await visitedPlaces.requestPermission();
            if (response.granted) showVisitedPins();
          }}
        />
      )}

      <View className="absolute right-4 items-center gap-2" style={{ bottom: insets.bottom + 64 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('controls.backToCampus')}
          onPress={onCampusPress}
          className="h-12 w-12 items-center justify-center rounded-full bg-white active:bg-grey-02 active:opacity-80"
          style={MAP_CONTROL_SHADOW}
        >
          <CampusIcon size={20} className="text-grey-80" />
          <Text className="-mt-0.5 text-grey-80 text-caption05">{t('controls.campus')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('controls.currentLocation')}
          onPress={onCurrentLocationPress}
          className="h-12 w-12 items-center justify-center rounded-full bg-white active:bg-grey-02 active:opacity-80"
          style={MAP_CONTROL_SHADOW}
        >
          <CurrentLocationIcon size={28} className="text-blue-35" />
        </Pressable>
      </View>

      {/* 바텀시트 (base: 학교 건물 목록 담당. 카테고리 시트는 더보기 버튼으로 스택 레이어에 push됨) */}
      <BottomSheet
        ref={bottomSheetRef}
        index={0}
        snapPoints={SNAP_POINTS}
        handleComponent={SheetHandle}
        topInset={insets.top}
        onChange={(index) => updateLayerIndex(BASE_LAYER_KEY, index)}
      >
        <BottomSheetScrollView>
          <BuildingListSheet
            buildings={buildings}
            isLoading={isBuildingsPending}
            onBuildingPress={(building) => onBuildingMarkerPress(String(building.id))}
          />
        </BottomSheetScrollView>
      </BottomSheet>

      {/* base 위에 쌓이는 스택 레이어 (bus, places → building/place 드릴다운) */}
      {sheetStack.map((screen, i) => {
        const belowKey = i === 0 ? BASE_LAYER_KEY : sheetStack[i - 1].key;
        return (
          <SheetStackLayer
            key={screen.key}
            sheetRef={getLayerRef(screen.key)}
            initialIndex={screen.initialIndex}
            snapPoints={layerSnapPoints(screen)}
            topInset={insets.top}
            onChange={(index) => updateLayerIndex(screen.key, index)}
            onClose={() => handleLayerClosed(screen.key, belowKey)}
            // 건물 시트는 닫기 X가 붙어 있는 사진 줄에 늘 보여서 떠 있는 닫기 버튼을 따로 두지 않는다
            onDismiss={screen.kind === 'visit' ? undefined : popSheet}
            onScroll={screen.kind === 'places' ? onPlacesScroll : undefined}
            stickyHeader={renderStackScreenHeader(screen)}
          >
            {renderStackScreenContent(screen)}
          </SheetStackLayer>
        );
      })}

      {/* 현위치가 캠퍼스 중심에서 CAMPUS_RADIUS_KM를 벗어난 경우 안내 */}
      <Dialog open={isOutOfCampusRange} onOpenChange={setIsOutOfCampusRange}>
        <DialogContent showCloseButton={false} className="min-w-80 p-5">
          <View className="gap-4">
            <View>
              <DialogTitle className="text-center leading-normal text-grey-80 text-body04">
                {t('outOfCampus.title')}
              </DialogTitle>
              <Text className="text-center text-grey-80 text-caption02">
                {t('outOfCampus.message')}
              </Text>
            </View>
            <Button className="h-9 py-0" onPress={() => setIsOutOfCampusRange(false)}>
              <Text>{t('common:actions.confirm')}</Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
