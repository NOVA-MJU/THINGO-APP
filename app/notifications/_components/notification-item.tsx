import type { NotificationItem as NotificationItemType } from '@/api/notifications';
import { Text } from '@/components/ui/text';
import { cn, formatTimeAgo } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

type NotificationItemProps = {
  item: NotificationItemType;
  onPress: () => void;
};

export default function NotificationItem({ item, onPress }: NotificationItemProps) {
  const { t } = useTranslation('notifications');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('itemAccessibilityLabel', {
        category: item.category,
        title: item.title,
      })}
      onPress={onPress}
      className={cn(
        'gap-1.5 border-t-[1.5px] border-grey-02 px-4 py-2.5',
        item.read ? 'bg-white' : 'bg-blue-02'
      )}
    >
      <View className="flex-row items-center gap-1">
        {/* 카테고리 표시 */}
        <View
          className={cn(
            'w-fit rounded-[4px] px-[5.5px] py-[1.5px]',
            item.read ? 'bg-blue-05' : 'bg-white'
          )}
        >
          <Text className={cn('text-caption05', item.read ? 'text-blue-10' : 'text-blue-20')}>
            {item.category}
          </Text>
        </View>

        {/* 등록 키워드 표시 (키워드가 없는 알림은 표시하지 않음) */}
        {item.keyword ? (
          <Text className="text-grey-40 text-caption02">{`#${item.keyword}`}</Text>
        ) : null}
      </View>

      {/* 알림 제목 */}
      <Text className="w-full text-black text-body05" numberOfLines={2}>
        {item.title}
      </Text>

      {/* 알림 날짜 */}
      <Text className="text-grey-20 text-caption02" numberOfLines={1}>
        {formatTimeAgo(item.sentAt)}
      </Text>
    </Pressable>
  );
}
