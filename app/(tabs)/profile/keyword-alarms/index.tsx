import {
  createKeywordAlarm,
  deleteKeywordAlarm,
  getKeywordAlarms,
  getRecommendedKeywords,
  updateKeywordAlarm,
  updateKeywordAlarmEnabled,
  type AlarmCategory,
  type KeywordAlarm,
} from '@/api/notifications';
import { AppHeader } from '@/components/app-header';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useAlarmAccess } from '@/hooks/useAlarmAccess';
import { registerCurrentDeviceForPush } from '@/lib/push-notifications';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import { getApiErrorMessage } from '@/lib/api-error';
import { showAlert } from '@/lib/alert';
import { cn } from '@/lib/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Info, Plus } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import CategorySelector from './_components/category-selector';
import KeywordEditModal from './_components/keyword-edit-modal';
import KeywordItem from './_components/keyword-item';

const KEYWORD_ALARMS_QUERY_KEY = ['keyword-alarms'] as const;
const RECOMMENDED_KEYWORDS_QUERY_KEY = ['keyword-alarms', 'recommended'] as const;
const KEYWORD_PATTERN = /^\S{2,5}$/;
const MAX_KEYWORD_ALARMS = 10;
// 키워드는 한국어 공지 제목과 맞춰 보는 서버 값이라 언어와 상관없이 한국어로 둔다
// i18n-ignore-start
const DEFAULT_RECOMMENDED_KEYWORDS = [
  '중간고사',
  '기말고사',
  '해외탐방',
  '해외봉사',
  '수강신청',
  '졸업유예',
];
const BROAD_KEYWORDS = new Set(['안내', '운영', '신청', '공고', '채용', '모집', '명지대학교']);
// i18n-ignore-end

type ConfirmKeyword = {
  keyword: string;
  categories: AlarmCategory[];
} | null;

export default function KeywordAlarmsScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['profile', 'common']);
  const queryClient = useQueryClient();
  const { canUseAlarms, isGuest } = useAlarmAccess();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const [keyword, setKeyword] = React.useState('');
  const [categories, setCategories] = React.useState<AlarmCategory[]>([]);
  const [editingAlarm, setEditingAlarm] = React.useState<KeywordAlarm | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<KeywordAlarm | null>(null);
  const [confirmKeyword, setConfirmKeyword] = React.useState<ConfirmKeyword>(null);

  const normalizedKeyword = keyword.replace(/\s+/g, '');
  const isValidKeyword = KEYWORD_PATTERN.test(normalizedKeyword);
  const isKeywordInvalid = keyword.length > 0 && !isValidKeyword;
  const showCategories = isValidKeyword;

  const alarmsQuery = useQuery({
    queryKey: KEYWORD_ALARMS_QUERY_KEY,
    queryFn: getKeywordAlarms,
  });
  const recommendedQuery = useQuery({
    queryKey: RECOMMENDED_KEYWORDS_QUERY_KEY,
    queryFn: getRecommendedKeywords,
    staleTime: 1000 * 60 * 60,
  });

  const alarms = React.useMemo(() => {
    return [...(alarmsQuery.data ?? [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [alarmsQuery.data]);

  const recommendedKeywords =
    recommendedQuery.data && recommendedQuery.data.length > 0
      ? recommendedQuery.data.slice(0, 6)
      : DEFAULT_RECOMMENDED_KEYWORDS;

  const createMutation = useMutation({
    mutationFn: createKeywordAlarm,
    onSuccess: async () => {
      setKeyword('');
      setCategories([]);
      setConfirmKeyword(null);
      // 로그인하지 않은 기기는 앱을 켤 때 알림 권한을 묻지 않으므로, 처음 키워드를 등록한 이 시점에 묻는다
      if (isGuest) void registerCurrentDeviceForPush().catch(() => {});
      await queryClient.invalidateQueries({ queryKey: KEYWORD_ALARMS_QUERY_KEY });
    },
    onError: (error) => {
      showAlert(
        t('keywordAlarms.createFailed'),
        getApiErrorMessage(error, t('common:errors.tryAgainLater'))
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      nextKeyword,
      nextCategories,
    }: {
      id: number;
      nextKeyword: string;
      nextCategories: AlarmCategory[];
    }) => updateKeywordAlarm(id, { keyword: nextKeyword, categories: nextCategories }),
    onSuccess: async () => {
      setEditingAlarm(null);
      await queryClient.invalidateQueries({ queryKey: KEYWORD_ALARMS_QUERY_KEY });
    },
    onError: (error) => {
      showAlert(
        t('keywordAlarms.updateFailed'),
        getApiErrorMessage(error, t('common:errors.tryAgainLater'))
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteKeywordAlarm,
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: KEYWORD_ALARMS_QUERY_KEY });
    },
    onError: (error) => {
      showAlert(
        t('keywordAlarms.deleteFailed'),
        getApiErrorMessage(error, t('common:errors.tryAgainLater'))
      );
    },
  });

  const updateEnabledMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      updateKeywordAlarmEnabled(id, { enabled }),
    onMutate: async ({ id, enabled }) => {
      await queryClient.cancelQueries({ queryKey: KEYWORD_ALARMS_QUERY_KEY });

      const previousAlarms = queryClient.getQueryData<KeywordAlarm[]>(KEYWORD_ALARMS_QUERY_KEY);

      queryClient.setQueryData<KeywordAlarm[]>(KEYWORD_ALARMS_QUERY_KEY, (current) =>
        current?.map((alarm) => (alarm.id === id ? { ...alarm, enabled } : alarm))
      );

      return { previousAlarms };
    },
    onError: (error, _variables, context) => {
      queryClient.setQueryData(KEYWORD_ALARMS_QUERY_KEY, context?.previousAlarms);
      showAlert(
        t('keywordAlarms.toggleFailed'),
        getApiErrorMessage(error, t('common:errors.tryAgainLater'))
      );
    },
    onSuccess: (updatedAlarm) => {
      queryClient.setQueryData<KeywordAlarm[]>(KEYWORD_ALARMS_QUERY_KEY, (current) =>
        current?.map((alarm) => (alarm.id === updatedAlarm.id ? updatedAlarm : alarm))
      );
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: KEYWORD_ALARMS_QUERY_KEY });
    },
  });

  function validateBeforeCreate(nextKeyword: string, nextCategories: AlarmCategory[]) {
    if (!canUseAlarms) {
      showLoginRequiredModal();
      return false;
    }
    if (alarms.length >= MAX_KEYWORD_ALARMS) {
      showAlert(
        t('common:labels.notification'),
        t('keywordAlarms.maxKeywords', { max: MAX_KEYWORD_ALARMS })
      );
      return false;
    }
    if (!KEYWORD_PATTERN.test(nextKeyword)) {
      showAlert(t('common:labels.notification'), t('keywordAlarms.minLengthGuide'));
      return false;
    }
    if (nextCategories.length === 0) {
      showAlert(t('common:labels.notification'), t('keywordAlarms.categoryRequired'));
      return false;
    }

    return true;
  }

  function createAlarm(nextKeyword: string, nextCategories: AlarmCategory[], confirmed = false) {
    if (!validateBeforeCreate(nextKeyword, nextCategories)) return;
    if (!confirmed && BROAD_KEYWORDS.has(nextKeyword)) {
      setConfirmKeyword({ keyword: nextKeyword, categories: nextCategories });
      return;
    }

    createMutation.mutate({ keyword: nextKeyword, categories: nextCategories });
  }

  function requestKeywordRegistration() {
    createAlarm(normalizedKeyword, categories);
  }

  function handleRecommendedKeywordPress(recommendedKeyword: string) {
    const nextKeyword = recommendedKeyword.replace(/\s+/g, '').slice(0, 5);

    if (normalizedKeyword === nextKeyword) {
      setKeyword('');
      return;
    }

    setKeyword(nextKeyword);

    if (categories.length > 0) {
      createAlarm(nextKeyword, categories);
    }
  }

  function toggleAlarmEnabled(alarm: KeywordAlarm) {
    updateEnabledMutation.mutate({ id: alarm.id, enabled: !alarm.enabled });
  }

  const androidTextAdjust =
    Platform.OS === 'android'
      ? { includeFontPadding: false, transform: [{ translateY: -1 }] }
      : undefined;

  return (
    <View className="flex-1 bg-white">
      <View style={{ paddingTop: insets.top }}>
        <AppHeader title={t('keywordAlarms.title')} />
      </View>
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow px-4 pb-10 pt-4"
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row gap-2">
          <Input
            className="h-[34px] flex-1"
            placeholder={t('keywordAlarms.inputPlaceholder')}
            value={keyword}
            onChangeText={setKeyword}
            maxLength={10}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={requestKeywordRegistration}
            aria-invalid={isKeywordInvalid}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('keywordAlarms.registerAccessibility')}
            onPress={requestKeywordRegistration}
            disabled={!isValidKeyword || createMutation.isPending}
            className={cn(
              'h-[34px] w-[56px] items-center justify-center rounded-[8px] active:opacity-80',
              isValidKeyword && !createMutation.isPending ? 'bg-blue-35' : 'bg-grey-30'
            )}
          >
            <Text className="text-white text-body05" style={androidTextAdjust}>
              {createMutation.isPending
                ? t('keywordAlarms.registering')
                : t('keywordAlarms.register')}
            </Text>
          </Pressable>
        </View>
        <View className="mt-2 flex-row items-center gap-1">
          <View
            className={
              isKeywordInvalid
                ? 'items-center justify-center rounded-full bg-error'
                : 'items-center justify-center rounded-full bg-grey-20'
            }
          >
            <Icon as={Info} size={14} className="text-white" />
          </View>
          <Text
            className={
              isKeywordInvalid ? 'text-error text-caption04' : 'text-grey-30 text-caption04'
            }
          >
            {isKeywordInvalid
              ? t('keywordAlarms.invalidFormat')
              : t('keywordAlarms.minLengthGuide')}
          </Text>
        </View>

        {showCategories && (
          <View className="mt-5">
            <CategorySelector
              value={categories}
              onChange={setCategories}
              onReset={() => setCategories([])}
            />
          </View>
        )}

        <View className="mt-5">
          <Text className="text-black text-body04">{t('keywordAlarms.recommended')}</Text>
          {recommendedQuery.isLoading && recommendedKeywords.length === 0 ? (
            <ActivityIndicator className="mt-4 self-start" />
          ) : (
            <View className="mt-2 flex-row flex-wrap gap-2">
              {recommendedKeywords.map((item) => {
                const selected = normalizedKeyword === item.replace(/\s+/g, '').slice(0, 5);

                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel={t('keywordAlarms.selectRecommendedAccessibility', {
                      keyword: item,
                    })}
                    onPress={() => handleRecommendedKeywordPress(item)}
                    className={cn(
                      'h-[30px] flex-row items-center gap-1 rounded-full border px-3 active:opacity-70',
                      selected ? 'border-blue-15 bg-blue-05' : 'border-grey-10 bg-white'
                    )}
                  >
                    <Text className={cn('text-body05', selected ? 'text-blue-35' : 'text-grey-40')}>
                      {item}
                    </Text>
                    <Icon
                      as={selected ? Check : Plus}
                      size={15}
                      className={selected ? 'text-blue-35' : 'text-grey-40'}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {alarmsQuery.isLoading ? (
          <View className="items-center py-20">
            <ActivityIndicator />
          </View>
        ) : alarmsQuery.isError ? (
          <View className="items-center py-16">
            <Text className="text-grey-60 text-body05">{t('keywordAlarms.loadFailed')}</Text>
            <Button variant="outline" className="mt-4" onPress={() => alarmsQuery.refetch()}>
              <Text>{t('common:actions.retry')}</Text>
            </Button>
          </View>
        ) : alarms.length === 0 ? (
          <View className="flex-1 items-center justify-center pb-16 pt-36">
            <Text className="text-center text-grey-30 text-body05">
              {t('keywordAlarms.emptyTitle')}
            </Text>
            <Text className="mt-1 text-center text-grey-30 text-body05">
              {t('keywordAlarms.emptyDescription')}
            </Text>
          </View>
        ) : (
          <View className="mt-5">
            <Text className="text-black text-title03">
              {t('keywordAlarms.total', { count: alarms.length })}
              <Text className="text-grey-40 text-title03">/{MAX_KEYWORD_ALARMS}</Text>
            </Text>
            <View className="mt-2">
              {alarms.map((alarm) => (
                <KeywordItem
                  key={alarm.id}
                  alarm={alarm}
                  disabled={updateEnabledMutation.isPending}
                  onEdit={() => setEditingAlarm(alarm)}
                  onToggleEnabled={() => toggleAlarmEnabled(alarm)}
                />
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <KeywordEditModal
        alarm={editingAlarm}
        saving={updateMutation.isPending}
        deleting={deleteMutation.isPending}
        onClose={() => setEditingAlarm(null)}
        onSave={(nextKeyword, nextCategories) => {
          if (!editingAlarm) return;
          updateMutation.mutate({
            id: editingAlarm.id,
            nextKeyword,
            nextCategories,
          });
        }}
        onDelete={(alarm) => {
          setEditingAlarm(null);
          setDeleteTarget(alarm);
        }}
      />

      <Dialog open={!!confirmKeyword} onOpenChange={(open) => !open && setConfirmKeyword(null)}>
        <DialogContent className="max-w-[320px] gap-4 rounded-[12px] p-5" showCloseButton={false}>
          <DialogHeader className="gap-1">
            <DialogTitle className="text-center text-grey-80 text-body04">
              {t('keywordAlarms.broadKeywordTitle')}
            </DialogTitle>
            <DialogDescription className="text-center text-grey-80 text-caption02">
              {t('keywordAlarms.broadKeywordDescription')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="h-9 flex-row gap-2">
            <Button
              variant="outline"
              className="h-9 flex-1 py-0"
              onPress={() => {
                if (!confirmKeyword) return;
                createAlarm(confirmKeyword.keyword, confirmKeyword.categories, true);
              }}
              disabled={createMutation.isPending}
            >
              <Text>{t('keywordAlarms.register')}</Text>
            </Button>
            <Button
              className="h-9 flex-1 py-0"
              onPress={() => setConfirmKeyword(null)}
              disabled={createMutation.isPending}
            >
              <Text>{t('keywordAlarms.reenter')}</Text>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent
          className="h-[113px] max-w-[320px] gap-4 rounded-[12px] border-2 border-grey-02 p-5"
          showCloseButton={false}
        >
          <DialogHeader>
            <DialogTitle className="text-center text-black text-body04">
              {t('keywordAlarms.deleteConfirm', { keyword: deleteTarget?.keyword })}
            </DialogTitle>
          </DialogHeader>
          <DialogFooter className="h-[36px] flex-row gap-4">
            <Button
              variant="outline"
              className="h-[36px] flex-1 rounded-[8px]"
              onPress={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              <Text>{t('common:actions.cancel')}</Text>
            </Button>
            <Button
              className="h-[36px] flex-1 rounded-[8px]"
              onPress={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              <Text>
                {deleteMutation.isPending
                  ? t('keywordAlarms.deleting')
                  : t('common:actions.delete')}
              </Text>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </View>
  );
}
