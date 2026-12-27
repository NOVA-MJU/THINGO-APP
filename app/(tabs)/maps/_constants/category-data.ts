import type koMaps from '@/locales/ko/maps.json';
import { ComponentType } from 'react';
import {
  BankIcon,
  BreakRoomIcon,
  BuildingEntranceIcon,
  BuildingIcon,
  BusIcon,
  CafeIcon,
  CafeteriaIcon,
  CampusEntranceIcon,
  CertificateKioskIcon,
  ClubRoomIcon,
  ConvenienceStoreIcon,
  CorridorIcon,
  GymIcon,
  LoungeIcon,
  MailIcon,
  MyeongwolIcon,
  ParkingIcon,
  PowerBankIcon,
  PrinterIcon,
  ReadingRoomIcon,
  RestaurantIcon,
  RestroomIcon,
  ShortcutIcon,
  SmokingIcon,
  StudyRoomIcon,
  TerraceIcon,
  TruckIcon,
} from '@/components/icons/map';

// 칩·분류 이름은 화면 언어로 보여주므로 번역 키(locales/<언어>/maps.json categories)를 두고 렌더할 때 t로 바꾼다
type ChipLabelKey = `categories.chips.${keyof (typeof koMaps)['categories']['chips']}`;
type CategoryLabelKey = `categories.groups.${keyof (typeof koMaps)['categories']['groups']}`;

export interface Chip {
  id: string;
  labelKey: ChipLabelKey;
  Icon: ComponentType<{ size?: number; className?: string }>;
  // assets/map-markers의 CATEGORY_MARKER_IMAGES / lib/maps/icons.ts의 ICONS_BY_KEY와 동일한 키.
  iconKey: string;
}

export interface Category {
  id: string;
  labelKey: CategoryLabelKey;
  iconClassName: string;
  chips: Chip[];
}

const CATEGORIES: Category[] = [
  {
    id: 'food',
    labelKey: 'categories.groups.food',
    iconClassName: 'text-[#F57F36]',
    chips: [
      {
        id: 'daedong',
        labelKey: 'categories.chips.daedong',
        Icon: MyeongwolIcon,
        iconKey: 'MyeongwolIcon',
      },
      {
        id: 'cafeteria',
        labelKey: 'categories.chips.cafeteria',
        Icon: CafeteriaIcon,
        iconKey: 'CafeteriaIcon',
      },
      {
        id: 'restaurant',
        labelKey: 'categories.chips.restaurant',
        Icon: RestaurantIcon,
        iconKey: 'RestaurantIcon',
      },
      { id: 'cafe', labelKey: 'categories.chips.cafe', Icon: CafeIcon, iconKey: 'CafeIcon' },
      { id: 'truck', labelKey: 'categories.chips.truck', Icon: TruckIcon, iconKey: 'TruckIcon' },
      {
        id: 'convenience-store',
        labelKey: 'categories.chips.convenienceStore',
        Icon: ConvenienceStoreIcon,
        iconKey: 'ConvenienceStoreIcon',
      },
    ],
  },
  {
    id: 'study',
    labelKey: 'categories.groups.study',
    iconClassName: 'text-[#EDAE26]',
    chips: [
      {
        id: 'lounge',
        labelKey: 'categories.chips.lounge',
        Icon: LoungeIcon,
        iconKey: 'LoungeIcon',
      },
      {
        id: 'reading-room',
        labelKey: 'categories.chips.readingRoom',
        Icon: ReadingRoomIcon,
        iconKey: 'ReadingRoomIcon',
      },
      {
        id: 'study-room',
        labelKey: 'categories.chips.studyRoom',
        Icon: StudyRoomIcon,
        iconKey: 'StudyRoomIcon',
      },
      { id: 'gym', labelKey: 'categories.chips.gym', Icon: GymIcon, iconKey: 'GymIcon' },
      {
        id: 'break-room',
        labelKey: 'categories.chips.breakRoom',
        Icon: BreakRoomIcon,
        iconKey: 'BreakRoomIcon',
      },
      {
        id: 'terrace',
        labelKey: 'categories.chips.terrace',
        Icon: TerraceIcon,
        iconKey: 'TerraceIcon',
      },
      {
        id: 'club-room',
        labelKey: 'categories.chips.clubRoom',
        Icon: ClubRoomIcon,
        iconKey: 'ClubRoomIcon',
      },
    ],
  },
  {
    id: 'convenience',
    labelKey: 'categories.groups.convenience',
    iconClassName: 'text-blue-20',
    chips: [
      {
        id: 'printer',
        labelKey: 'categories.chips.printer',
        Icon: PrinterIcon,
        iconKey: 'PrinterIcon',
      },
      {
        id: 'certificate-kiosk',
        labelKey: 'categories.chips.certificateKiosk',
        Icon: CertificateKioskIcon,
        iconKey: 'CertificateKioskIcon',
      },
      { id: 'bank', labelKey: 'categories.chips.bank', Icon: BankIcon, iconKey: 'BankIcon' },
      { id: 'mail', labelKey: 'categories.chips.mail', Icon: MailIcon, iconKey: 'MailIcon' },
      {
        id: 'smoking',
        labelKey: 'categories.chips.smoking',
        Icon: SmokingIcon,
        iconKey: 'SmokingIcon',
      },
      {
        id: 'power-bank',
        labelKey: 'categories.chips.powerBank',
        Icon: PowerBankIcon,
        iconKey: 'PowerBankIcon',
      },
      {
        id: 'restroom',
        labelKey: 'categories.chips.restroom',
        Icon: RestroomIcon,
        iconKey: 'RestroomIcon',
      },
    ],
  },
  {
    id: 'map-guide',
    labelKey: 'categories.groups.mapGuide',
    iconClassName: 'text-[#34AA6F]',
    chips: [
      {
        id: 'building',
        labelKey: 'categories.chips.building',
        Icon: BuildingIcon,
        iconKey: 'BuildingIcon',
      },
      {
        id: 'parking',
        labelKey: 'categories.chips.parking',
        Icon: ParkingIcon,
        iconKey: 'ParkingIcon',
      },
      {
        id: 'campus-entrance',
        labelKey: 'categories.chips.campusEntrance',
        Icon: CampusEntranceIcon,
        iconKey: 'CampusEntranceIcon',
      },
      {
        id: 'building-entrance',
        labelKey: 'categories.chips.buildingEntrance',
        Icon: BuildingEntranceIcon,
        iconKey: 'BuildingEntranceIcon',
      },
      {
        id: 'corridor',
        labelKey: 'categories.chips.corridor',
        Icon: CorridorIcon,
        iconKey: 'CorridorIcon',
      },
      {
        id: 'shortcut',
        labelKey: 'categories.chips.shortcut',
        Icon: ShortcutIcon,
        iconKey: 'ShortcutIcon',
      },
      { id: 'bus', labelKey: 'categories.chips.bus', Icon: BusIcon, iconKey: 'BusIcon' },
    ],
  },
];

export default CATEGORIES;
