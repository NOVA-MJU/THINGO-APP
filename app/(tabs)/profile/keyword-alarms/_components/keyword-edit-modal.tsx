import type { AlarmCategory, KeywordAlarm } from '@/api/notifications';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { Trash2, X } from 'lucide-react-native';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CategorySelector from './category-selector';

type KeywordEditModalProps = {
  alarm: KeywordAlarm | null;
  saving: boolean;
  deleting: boolean;
  onClose: () => void;
  onSave: (keyword: string, categories: AlarmCategory[]) => void;
  onDelete: (alarm: KeywordAlarm) => void;
};

const KEYWORD_PATTERN = /^\S{2,5}$/;
const KEYBOARD_BUTTON_CLEARANCE = 52;

function KeywordGuideIcon({ invalid }: { invalid: boolean }) {
  return (
    <View
      className={cn(
        'h-[14px] w-[14px] items-center justify-center rounded-full',
        invalid ? 'bg-error' : 'bg-grey-20'
      )}
    >
      <Text className="leading-none text-white text-caption05">i</Text>
    </View>
  );
}

export default function KeywordEditModal({
  alarm,
  saving,
  deleting,
  onClose,
  onSave,
  onDelete,
}: KeywordEditModalProps) {
  const { t } = useTranslation(['profile', 'common']);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const backdropOpacity = React.useRef(new Animated.Value(0)).current;
  const sheetTranslateY = React.useRef(new Animated.Value(windowHeight)).current;
  const keyboardTranslateY = React.useRef(new Animated.Value(0)).current;
  const [keyword, setKeyword] = React.useState('');
  const [categories, setCategories] = React.useState<AlarmCategory[]>([]);
  const [showCategoryError, setShowCategoryError] = React.useState(false);

  React.useEffect(() => {
    setKeyword(alarm?.keyword ?? '');
    setCategories(alarm?.categories ?? []);
    setShowCategoryError(false);
  }, [alarm]);

  React.useLayoutEffect(() => {
    if (!alarm) return;

    backdropOpacity.setValue(0);
    sheetTranslateY.setValue(windowHeight);

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [alarm, backdropOpacity, sheetTranslateY, windowHeight]);

  React.useEffect(() => {
    if (!alarm) return;

    const showSubscription = Keyboard.addListener('keyboardDidShow', (event) => {
      const nextOffset = Math.max(
        0,
        event.endCoordinates.height - insets.bottom + KEYBOARD_BUTTON_CLEARANCE
      );

      Animated.timing(keyboardTranslateY, {
        toValue: -nextOffset,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    });
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      Animated.timing(keyboardTranslateY, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.ease),
        useNativeDriver: false,
      }).start();
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
      keyboardTranslateY.setValue(0);
    };
  }, [alarm, insets.bottom, keyboardTranslateY]);

  const hasCategoryChanges = React.useMemo(() => {
    const initialCategories = alarm?.categories ?? [];
    if (initialCategories.length !== categories.length) return true;

    return initialCategories.some((category) => !categories.includes(category));
  }, [alarm?.categories, categories]);

  const normalizedKeyword = keyword.replace(/\s+/g, '');
  const isKeywordInvalid = keyword.length > 0 && !KEYWORD_PATTERN.test(normalizedKeyword);
  const hasKeywordChanges = normalizedKeyword !== (alarm?.keyword ?? '');
  const canSave =
    KEYWORD_PATTERN.test(normalizedKeyword) &&
    categories.length > 0 &&
    (hasKeywordChanges || hasCategoryChanges) &&
    !saving &&
    !deleting;

  const handlePanResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !saving && !deleting,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          !saving &&
          !deleting &&
          gestureState.dy > 4 &&
          Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderGrant: () => {
          sheetTranslateY.stopAnimation();
        },
        onPanResponderMove: (_, gestureState) => {
          sheetTranslateY.setValue(Math.max(0, gestureState.dy));
        },
        onPanResponderRelease: (_, gestureState) => {
          const shouldClose = gestureState.dy > 100 || gestureState.vy > 0.8;

          if (shouldClose) {
            Animated.parallel([
              Animated.timing(sheetTranslateY, {
                toValue: windowHeight,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: false,
              }),
              Animated.timing(backdropOpacity, {
                toValue: 0,
                duration: 180,
                useNativeDriver: Platform.OS !== 'web',
              }),
            ]).start(({ finished }) => {
              if (finished) onClose();
            });
            return;
          }

          Animated.spring(sheetTranslateY, {
            toValue: 0,
            damping: 20,
            stiffness: 240,
            mass: 0.8,
            useNativeDriver: false,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            damping: 20,
            stiffness: 240,
            mass: 0.8,
            useNativeDriver: false,
          }).start();
        },
      }),
    [backdropOpacity, deleting, onClose, saving, sheetTranslateY, windowHeight]
  );

  function changeCategories(nextCategories: AlarmCategory[]) {
    setCategories(nextCategories);
    if (nextCategories.length > 0) setShowCategoryError(false);
  }

  function saveKeywordAlarm() {
    if (categories.length === 0) {
      setShowCategoryError(true);
      return;
    }
    if (!canSave) return;

    onSave(normalizedKeyword, categories);
  }

  return (
    <Modal visible={!!alarm} transparent animationType="none" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            { backgroundColor: 'rgba(0, 0, 0, 0.4)', opacity: backdropOpacity },
          ]}
        />
        <Pressable
          className="flex-1"
          onPress={onClose}
          accessibilityLabel={t('keywordAlarms.editModal.closeAccessibility')}
        />
        <Animated.View
          style={[
            {
              width: '100%',
              transform: [{ translateY: keyboardTranslateY }, { translateY: sheetTranslateY }],
            },
            Platform.OS === 'web' && {
              alignSelf: 'center',
              maxWidth: 600,
            },
          ]}
        >
          <View
            className="w-full rounded-t-[20px] border border-grey-10 bg-white pt-4"
            style={{
              paddingBottom:
                Platform.OS === 'web'
                  ? 12
                  : Platform.OS === 'android'
                    ? Math.max(insets.bottom, 12)
                    : Math.max(insets.bottom, 28),
              shadowColor: '#17171B',
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: 0.14,
              shadowRadius: 8,
              elevation: 8,
            }}
          >
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: -KEYBOARD_BUTTON_CLEARANCE,
                height: KEYBOARD_BUTTON_CLEARANCE,
                backgroundColor: '#ffffff',
              }}
            />
            <View
              {...handlePanResponder.panHandlers}
              accessibilityRole="button"
              accessibilityLabel={t('keywordAlarms.editModal.dragToCloseAccessibility')}
              className="-mt-4 h-8 items-center justify-center web:cursor-grab web:select-none"
            >
              <View className="h-1 w-10 rounded-full bg-grey-10" />
            </View>

            <View className="h-[43px] flex-row items-start px-4">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('keywordAlarms.editModal.deleteAccessibility', {
                  keyword: alarm?.keyword ?? '',
                })}
                onPress={() => alarm && onDelete(alarm)}
                disabled={saving || deleting}
                className="h-[27px] w-[52px] items-center justify-start active:opacity-70"
              >
                <Icon as={Trash2} size={20} className="text-grey-30" />
              </Pressable>
              <View className="h-[27px] flex-1 items-center justify-center">
                <Text className="text-black text-title03">
                  {t('keywordAlarms.editModal.title')}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('keywordAlarms.editModal.closeAccessibility')}
                onPress={onClose}
                disabled={saving || deleting}
                className="h-[27px] w-[52px] items-end justify-center active:opacity-70"
              >
                <Icon as={X} size={24} className="text-grey-30" />
              </Pressable>
            </View>

            <View className="h-1 bg-grey-02" />

            <View className="px-4 pt-4">
              <Text className="text-grey-80 text-body02">
                {t('keywordAlarms.editModal.keywordLabel')}
              </Text>
              <Input
                className={cn('mt-2 h-11', isKeywordInvalid && 'border-error')}
                placeholder={t('keywordAlarms.editModal.keywordPlaceholder')}
                value={keyword}
                onChangeText={setKeyword}
                maxLength={10}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={saveKeywordAlarm}
                aria-invalid={isKeywordInvalid}
              />
              <View className="ml-1 mt-3 flex-row items-center gap-2">
                <KeywordGuideIcon invalid={isKeywordInvalid} />
                <Text
                  className={
                    isKeywordInvalid
                      ? 'flex-1 text-error text-caption04'
                      : 'flex-1 text-grey-40 text-caption04'
                  }
                >
                  {isKeywordInvalid
                    ? t('keywordAlarms.invalidFormat')
                    : t('keywordAlarms.minLengthGuide')}
                </Text>
              </View>
            </View>

            <View className="mt-4 px-4">
              <CategorySelector
                value={categories}
                onChange={changeCategories}
                onReset={() => changeCategories(alarm?.categories ?? [])}
                variant="sheet"
              />
              {showCategoryError && (
                <Text className="mt-2 text-error text-caption02">
                  {t('keywordAlarms.categoryRequired')}
                </Text>
              )}
            </View>

            <Button
              className="mx-4 mt-5 h-9 rounded-[8px]"
              variant={canSave ? 'default' : 'secondary'}
              onPress={saveKeywordAlarm}
              disabled={!canSave}
            >
              <Text
                style={
                  Platform.OS === 'android'
                    ? {
                        includeFontPadding: false,
                        transform: [{ translateY: -1 }],
                      }
                    : undefined
                }
              >
                {saving ? t('keywordAlarms.editModal.saving') : t('common:actions.save')}
              </Text>
            </Button>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
