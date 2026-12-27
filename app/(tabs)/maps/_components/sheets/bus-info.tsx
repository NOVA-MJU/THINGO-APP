import { Text } from '@/components/ui/text';
import { fetchBusArrivals, toggleBusFavorite } from '@/lib/maps/bus-arrivals';
import type { BusStopStation } from '@/lib/maps/bus-stops';
import { useAuth } from '@/context/auth-context';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native';
import { BusIcon, FavoriteIcon } from '@/components/icons/map';
import { XIcon } from '@/components/icons';

interface Props {
  station: BusStopStation;
  onClose?: () => void;
}

type CongestionLabelKey =
  | 'bus.congestion.relaxed'
  | 'bus.congestion.normal'
  | 'bus.congestion.crowded'
  | 'bus.congestion.veryCrowded';

// 키는 서버가 보내는 혼잡도 값이라 그대로 두고, 화면 글자는 labelKey로 번역한다
const CONGESTION_STYLE: Record<
  string,
  { containerClassName: string; textClassName: string; labelKey: CongestionLabelKey }
> = {
  // i18n-ignore-start: 서버 혼잡도 값
  여유: {
    containerClassName: 'bg-blue-05',
    textClassName: 'text-blue-35',
    labelKey: 'bus.congestion.relaxed',
  },
  보통: {
    containerClassName: 'bg-[#EDAE26]/20',
    textClassName: 'text-[#EDAE26]',
    labelKey: 'bus.congestion.normal',
  },
  혼잡: {
    containerClassName: 'bg-[#F45353]/20',
    textClassName: 'text-error',
    labelKey: 'bus.congestion.crowded',
  },
  매우혼잡: {
    containerClassName: 'bg-[#F45353]/20',
    textClassName: 'text-error',
    labelKey: 'bus.congestion.veryCrowded',
  },
  // i18n-ignore-end
};

// "8분 36초", "3분", "30초" → 초 단위 숫자. "곧 도착"은 null
// i18n-ignore-start: 서버가 보내는 남은 시간 글자를 읽는다
function parseRemainingSeconds(time: string): number | null {
  if (time === '곧 도착') return null;
  const m = time.match(/(\d+)분/);
  const s = time.match(/(\d+)초/);
  // i18n-ignore-end
  if (!m && !s) return null;
  return (m ? parseInt(m[1], 10) * 60 : 0) + (s ? parseInt(s[1], 10) : 0);
}

// 서버 stationCount는 "2정류장" 형식이라 숫자만 꺼내 화면 언어로 다시 쓴다
function parseStationCount(stationCount: string): number | null {
  const matched = stationCount.match(/\d+/);
  return matched ? Number(matched[0]) : null;
}

export default function BusInfoSheet({ station, onClose }: Props) {
  const { t } = useTranslation('maps');
  const { user } = useAuth();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const queryClient = useQueryClient();
  const fetchedAtRef = React.useRef<number>(Date.now());
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);

  const { data, isPending, isError, dataUpdatedAt } = useQuery({
    queryKey: ['bus-arrivals', station],
    queryFn: () => fetchBusArrivals(station),
    refetchInterval: 30_000,
  });

  const { mutate: toggleFavorite } = useMutation({
    mutationFn: (routeName: string) => toggleBusFavorite(station, routeName),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bus-arrivals', station] });
    },
  });

  // 서버 데이터가 갱신될 때마다 기준 시각 리셋
  React.useEffect(() => {
    if (!dataUpdatedAt) return;
    fetchedAtRef.current = dataUpdatedAt;
    setElapsedSeconds(0);
  }, [dataUpdatedAt]);

  // 1초마다 경과 시간 갱신
  React.useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - fetchedAtRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  function formatSeconds(totalSeconds: number): string {
    if (totalSeconds <= 0) return t('bus.arrivingSoon');
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes === 0) return t('bus.seconds', { seconds });
    return t('bus.minutesSeconds', { minutes, seconds });
  }

  function formatStationCount(stationCount: string): string {
    const count = parseStationCount(stationCount);
    return count === null ? stationCount : t('bus.stopsAway', { count });
  }

  function handleFavoritePress(routeName: string) {
    if (!user) {
      showLoginRequiredModal();
      return;
    }
    toggleFavorite(routeName);
  }

  if (isPending) {
    return (
      <View className="items-center py-8">
        <ActivityIndicator />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View className="items-center py-8">
        <Text className="text-grey-40 text-body05">{t('bus.loadError')}</Text>
      </View>
    );
  }

  return (
    <ScrollView>
      <View className="gap-3.5 px-4">
        {/* 헤더 */}
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-black text-title03">{data.stationName}</Text>
          <TouchableOpacity
            hitSlop={4}
            onPress={onClose}
            className="h-7 w-7 items-center justify-center rounded-full bg-grey-02"
          >
            <XIcon size={14} className="text-grey-30" />
          </TouchableOpacity>
        </View>

        {/* 버스 목록 */}
        {data.buses.map((bus, i) => (
          <View key={bus.routeName}>
            {/* 버스 행 */}
            <View className="flex-row items-center gap-2.5">
              <TouchableOpacity onPress={() => handleFavoritePress(bus.routeName)} hitSlop={4}>
                <FavoriteIcon size={28} active={bus.favorite} />
              </TouchableOpacity>
              <View className="flex-1 flex-row items-center gap-2">
                <BusIcon size={24} className="text-blue-20" />
                <View>
                  <Text className="text-black text-body02">{bus.routeName}</Text>
                  <Text className="text-grey-30 text-caption04">
                    {t('bus.lastBus', { time: bus.lastBusTime })}
                  </Text>
                </View>

                <View className="ml-auto items-end gap-0.5">
                  {bus.arrivals.length === 0 ? (
                    <Text className="text-grey-40 text-caption01">{t('bus.noArrivals')}</Text>
                  ) : (
                    bus.arrivals.map((arrival, j) => {
                      const parsed = parseRemainingSeconds(arrival.remainingTime);
                      const displayTime =
                        parsed === null
                          ? t('bus.arrivingSoon')
                          : formatSeconds(parsed - elapsedSeconds);
                      const congestionStyle = arrival.congestion
                        ? CONGESTION_STYLE[arrival.congestion]
                        : null;

                      return (
                        <View key={j} className="flex-row items-center gap-2">
                          <Text className="text-blue-35 text-caption01">{displayTime}</Text>
                          {arrival.stationCount && (
                            <Text className="text-grey-30 text-caption02">
                              {formatStationCount(arrival.stationCount)}
                            </Text>
                          )}
                          {congestionStyle && (
                            <View className={`rounded px-1 ${congestionStyle.containerClassName}`}>
                              <Text className={`text-caption05 ${congestionStyle.textClassName}`}>
                                {t(congestionStyle.labelKey)}
                              </Text>
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            </View>

            {i < data.buses.length - 1 && <View className="mt-3.5 h-[1.5px] bg-grey-02" />}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
