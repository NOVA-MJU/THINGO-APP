import { Text } from '@/components/ui/text';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import { ArrowDownIcon, ArrowRightIcon, XIcon } from '@/components/icons';
import {
  BankIcon,
  BreakRoomIcon,
  BuildingIcon,
  BuildingEntranceIcon,
  BusIcon,
  CafeIcon,
  CafeteriaIcon,
  CampusIcon,
  CampusEntranceIcon,
  CartIcon,
  CertificateKioskIcon,
  ClubRoomIcon,
  ConvenienceStoreIcon,
  CorridorIcon,
  CurrentLocationIcon,
  DaedongIcon,
  FavoriteIcon,
  GymIcon,
  InfoIcon,
  LoungeIcon,
  MailIcon,
  MapIcon,
  MoreIcon,
  MyeongwolIcon,
  ParkingIcon,
  PinIcon,
  PowerBankIcon,
  PrinterIcon,
  ReadingRoomIcon,
  RestaurantIcon,
  RestroomIcon,
  ShortcutIcon,
  SmokingIcon,
  StarIcon,
  StudyRoomIcon,
  TerraceIcon,
  TruckIcon,
} from '@/components/icons/map';
import type { MapBuildingDetail } from '@/api/maps';
import { getFloorPlan } from '@/assets/map-floors';
import { formatMapFloorLabel } from '@/lib/maps/format';
import BuildingRoomSearch from './building-room-search';
import FloorPlanCarousel from './floor-plan-carousel';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import FavoriteSaveSheet, {
  type FavoriteSaveSheetHandle,
} from '@/app/(tabs)/maps/_components/sheets/favorite-save-sheet';

type MapIconComponent = React.ComponentType<{ size?: number; className?: string }>;

const MAP_ICONS: Record<string, MapIconComponent> = {
  BankIcon,
  BreakRoomIcon,
  BuildingIcon,
  BuildingEntranceIcon,
  BusIcon,
  CafeIcon,
  CafeteriaIcon,
  CampusIcon,
  CampusEntranceIcon,
  CartIcon,
  CertificateKioskIcon,
  ClubRoomIcon,
  ConvenienceStoreIcon,
  CorridorIcon,
  CurrentLocationIcon,
  DaedongIcon,
  FavoriteIcon,
  GymIcon,
  InfoIcon,
  LoungeIcon,
  MailIcon,
  MapIcon,
  MoreIcon,
  MyeongwolIcon,
  ParkingIcon,
  PinIcon,
  PowerBankIcon,
  PrinterIcon,
  ReadingRoomIcon,
  RestaurantIcon,
  RestroomIcon,
  ShortcutIcon,
  SmokingIcon,
  StarIcon,
  StudyRoomIcon,
  TerraceIcon,
  TruckIcon,
};

function resolveMapIcon(iconKey: string | null): MapIconComponent {
  if (iconKey && iconKey in MAP_ICONS) return MAP_ICONS[iconKey];
  return MapIcon;
}

// 주차 요금 정보 - 서버가 건물별로 내려주지 않아 모든 건물에 동일하게 하드코딩
const PARKING_FEE_INFO_KEYS = [
  'buildingDetail.parkingFee.first30Minutes',
  'buildingDetail.parkingFee.per10Minutes',
  'buildingDetail.parkingFee.dailyMaximum',
  'buildingDetail.parkingFee.studentDaily',
] as const;

// 명지대학교 캠퍼스 건물 전용 상세 보기 시트
export default function BuildingDetailSheet({
  building,
  buildingNames,
  onClose,
}: {
  building: MapBuildingDetail;
  // 호실 검색이 다른 건물에서 찾았을 때 붙일 건물 이름 (건물 id → 이름)
  buildingNames: Record<string, string>;
  onClose?: () => void;
}) {
  const { t } = useTranslation('maps');
  const router = useRouter();
  const { user } = useAuth();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const [selectedCategoryCode, setSelectedCategoryCode] = React.useState<string | null>(null);
  const [isParkingInfoOpen, setIsParkingInfoOpen] = React.useState(false);
  const favoriteSaveSheetRef = React.useRef<FavoriteSaveSheetHandle>(null);

  // 즐겨찾기 버튼 클릭 → 그룹 선택 바텀시트를 연다.
  // 로그인 안 돼 있으면 시트를 열지 않고 로그인 필요 모달을 표시
  function onFavoritePress() {
    if (!user) {
      showLoginRequiredModal();
      return;
    }
    favoriteSaveSheetRef.current?.open({ pinId: building.id, name: building.name });
  }

  // 층별 시설 리스트의 화살표 클릭 → 해당 건물/층의 층별 안내도 화면으로 이동
  // (floorLabel이 도면 파일명과 동일한 식별자라 floorId 대신 이 값을 넘긴다 — assets/map-floors 참고)
  function onFloorPress(floorLabel: string) {
    router.push({
      pathname: '/maps/floor',
      params: { buildingId: String(building.id), floorLabel },
    });
  }

  // 호실 검색 결과 클릭 → 그 층 안내도를 열고 찾은 글자를 강조한다 (target은 도면 글자 키)
  function onRoomPress(roomBuildingId: string, floorLabel: string, target: string) {
    router.push({
      pathname: '/maps/floor',
      params: { buildingId: roomBuildingId, floorLabel, target },
    });
  }

  const HeaderIcon = resolveMapIcon(building.iconKey);
  const statusLabel = building.operatingStatus ?? t('buildingDetail.noOperatingInfo');
  const statusColor = building.operatingStatus ? 'text-blue-35' : 'text-grey-40';

  return (
    <>
      <ScrollView>
        <View>
          <View className="flex-row gap-3.5 px-4">
            <View className="rounded bg-blue-05 p-2">
              <HeaderIcon size={28} className="text-blue-15" />
            </View>
            <View className="flex-1">
              <Text className="text-black text-title03">{building.name}</Text>
              {building.classroomCode && (
                <Text className="text-grey-80 text-body05">{building.classroomCode}</Text>
              )}
            </View>
            <TouchableOpacity hitSlop={4} onPress={onFavoritePress}>
              <FavoriteIcon size={28} active={building.favorite} />
            </TouchableOpacity>
            <TouchableOpacity
              hitSlop={4}
              onPress={onClose}
              className="h-7 w-7 items-center justify-center rounded-full bg-grey-02"
            >
              <XIcon size={14} className="text-grey-30" />
            </TouchableOpacity>
          </View>
          <View className="mt-2.5 gap-0.5 px-4">
            <View className="flex-row items-center gap-1.5">
              <Text className={`text-body04 ${statusColor}`}>{statusLabel}</Text>
              {building.infoText && (
                <Text className="text-grey-40 text-body05">{building.infoText}</Text>
              )}
            </View>
            <Pressable
              className="flex-row items-center gap-1"
              hitSlop={4}
              onPress={() => setIsParkingInfoOpen((prev) => !prev)}
            >
              <InfoIcon size={16} className="text-grey-20" />
              <Text className="text-grey-40 text-caption02">
                {t('buildingDetail.parkingFee.title')}
              </Text>
              <ArrowDownIcon size={16} className="text-grey-20" />
            </Pressable>
            {isParkingInfoOpen && (
              <View className="gap-0.5 pl-[22px]">
                {PARKING_FEE_INFO_KEYS.map((lineKey) => (
                  <Text key={lineKey} className="text-grey-40 text-caption02">
                    {t(lineKey)}
                  </Text>
                ))}
              </View>
            )}
          </View>

          {/* 썸네일 (사진이 없으면 로딩 중처럼 보이는 회색 빈 칸을 두지 않고 영역을 뺀다) */}
          {building.imageUrl ? (
            <View className="mt-2 px-4">
              <Image
                source={{ uri: building.imageUrl }}
                className="h-[200px] w-full rounded-lg bg-grey-10"
              />
            </View>
          ) : null}

          {/* 층별 안내도. 건물 사진(가장 먼저 보여줄 정보) 바로 아래에서 층을 좌우로 넘겨 보고, 누르면 그 층 안내도 화면이 열린다.
              층 번호 버튼은 아래 층별 시설 목록과 겹쳐서 두지 않는다. 도면이 없는 건물(미래관·생활관)은 아무것도 그리지 않는다 */}
          {/* 호실 검색: 이 건물 안내도에서 '1353'·'소강당'처럼 찾아 그 층 안내도로 바로 간다.
              따로 떨어져 있으면 눈에 잘 안 띄어서 층별 안내도 카드 맨 위에 붙인다 */}
          <View className="mt-3">
            <FloorPlanCarousel
              buildingId={String(building.id)}
              buildingName={building.name}
              onOpenFloor={onFloorPress}
              header={
                <BuildingRoomSearch
                  buildingId={String(building.id)}
                  buildingNames={buildingNames}
                  onOpenRoom={onRoomPress}
                />
              }
            />
          </View>

          {/* 시설 필터 버튼 */}
          <ScrollView
            className="mt-4"
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
          >
            <TouchableOpacity
              className={cn(
                'w-16 items-center rounded-sm px-0.5 py-1.5',
                selectedCategoryCode === null && 'bg-blue-02'
              )}
              hitSlop={3}
              onPress={() => setSelectedCategoryCode(null)}
            >
              <MapIcon
                size={28}
                className={selectedCategoryCode === null ? 'text-blue-20' : 'text-grey-30'}
              />
              <Text
                className={cn(
                  'text-caption05',
                  selectedCategoryCode === null ? 'text-blue-35' : 'text-grey-30'
                )}
              >
                ALL
              </Text>
            </TouchableOpacity>
            {building.categoryTabs.map((tab) => {
              const TabIcon = resolveMapIcon(tab.iconKey);
              const active = selectedCategoryCode === tab.code;

              return (
                <TouchableOpacity
                  key={tab.code}
                  className={cn(
                    'w-16 items-center rounded-sm px-0.5 py-1.5',
                    active && 'bg-blue-02'
                  )}
                  hitSlop={3}
                  onPress={() => setSelectedCategoryCode(tab.code)}
                >
                  <TabIcon size={28} className={active ? 'text-blue-20' : 'text-grey-30'} />
                  <Text
                    className={cn('text-caption05', active ? 'text-blue-35' : 'text-grey-30')}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* 층별 시설 리스트 (필터 선택한 경우 해당 시설이 포함된 층만 필터링) */}
          <View className="gap-4 p-4">
            {building.floors.map((floor) => {
              const places = selectedCategoryCode
                ? floor.places.filter((place) => place.categoryCode === selectedCategoryCode)
                : floor.places;

              if (places.length === 0) return null;

              // 도면 에셋이 없는 층(assets/map-floors 참고)은 눌러도 "준비 중" 화면만 나오므로
              // 버튼 자체를 비활성화하고 이동 가능함을 뜻하는 화살표도 숨긴다
              const hasFloorPlan = Boolean(getFloorPlan(String(building.id), floor.floorLabel));

              return (
                <TouchableOpacity
                  key={floor.floorId}
                  accessibilityRole="button"
                  accessibilityLabel={t('buildingDetail.viewFloorPlan', {
                    floor: formatMapFloorLabel(floor.floorLabel),
                  })}
                  className="flex-row gap-2 rounded-xl bg-grey-02 px-4 py-5"
                  disabled={!hasFloorPlan}
                  onPress={() => onFloorPress(floor.floorLabel)}
                >
                  <Text className="text-blue-35 text-body04">
                    {formatMapFloorLabel(floor.floorLabel)}
                  </Text>
                  <Text className="flex-1 text-black text-body05">
                    {places.map((place) => place.name).join(', ')}
                  </Text>
                  {hasFloorPlan && (
                    <View className="self-center">
                      <ArrowRightIcon size={20} className="text-grey-20" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <FavoriteSaveSheet ref={favoriteSaveSheetRef} />
    </>
  );
}
