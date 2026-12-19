import type { AlarmCategory } from '@/api/notifications';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { RotateCcw } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

// 화면 이름은 profile 번역 파일의 keywordAlarms.category.options.<값>에 있다
export const ALARM_CATEGORIES: AlarmCategory[] = [
  'NOTICE',
  'MJU_CALENDAR',
  'COMMUNITY',
  'CAFETERIA',
];

type CategorySelectorProps = {
  value: AlarmCategory[];
  onChange: (categories: AlarmCategory[]) => void;
  onReset?: () => void;
  variant?: 'default' | 'sheet';
};

export default function CategorySelector({
  value,
  onChange,
  onReset,
  variant = 'default',
}: CategorySelectorProps) {
  const { t } = useTranslation('profile');
  const sheetVariant = variant === 'sheet';

  function toggle(category: AlarmCategory) {
    onChange(
      value.includes(category) ? value.filter((item) => item !== category) : [...value, category]
    );
  }

  return (
    <View>
      <View className="flex-row items-center gap-1">
        <Text
          className={
            sheetVariant ? 'font-semibold text-grey-80 text-body02' : 'text-grey-80 text-body04'
          }
        >
          {t('keywordAlarms.category.label')}
        </Text>
        <Text
          className={sheetVariant ? 'text-grey-40 text-caption05' : 'text-grey-40 text-caption02'}
        >
          {sheetVariant
            ? t('keywordAlarms.category.selectAtLeastOneParenthesized')
            : t('keywordAlarms.category.selectAtLeastOne')}
        </Text>
      </View>
      <View className={cn('flex-row flex-wrap gap-2', sheetVariant ? 'mt-2.5' : 'mt-2')}>
        {onReset && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('keywordAlarms.category.resetAccessibility')}
            onPress={onReset}
            className={cn(
              'items-center justify-center rounded-full active:opacity-70',
              sheetVariant ? 'h-[30px] w-[30px] bg-grey-02' : 'h-[30px] w-[30px] bg-grey-02'
            )}
          >
            <Icon as={RotateCcw} size={sheetVariant ? 18 : 15} className="text-grey-40" />
          </Pressable>
        )}
        {ALARM_CATEGORIES.map((category) => {
          const selected = value.includes(category);
          return (
            <Pressable
              key={category}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              onPress={() => toggle(category)}
              className={cn(
                'justify-center rounded-full border active:opacity-70',
                'h-[30px] px-3',
                selected ? 'border-blue-15 bg-blue-05' : 'border-grey-10 bg-white'
              )}
            >
              <Text className={cn('text-body05', selected ? 'text-blue-35' : 'text-grey-40')}>
                {t(`keywordAlarms.category.options.${category}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
