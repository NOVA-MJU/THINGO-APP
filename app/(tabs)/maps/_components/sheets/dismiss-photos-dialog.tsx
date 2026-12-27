import { Text } from '@/components/ui/text';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PhotoDismissReason } from '@/lib/maps/dismissed-place-photos';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

const REASONS = [
  { reason: 'place-gone', labelKey: 'dismissPhotos.placeGone' },
  { reason: 'not-this-place', labelKey: 'dismissPhotos.notThisPlace' },
] as const satisfies readonly { reason: PhotoDismissReason; labelKey: string }[];

// "여기서 찍은 내 사진" 제안의 X를 누르면 숨기는 이유를 고른다. 어느 쪽이든 이 사진들은 이 장소 제안과 다녀온 곳 핀에서 빠진다
export default function DismissPhotosDialog({
  open,
  onOpenChange,
  onDismiss,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDismiss: (reason: PhotoDismissReason) => void;
}) {
  const { t } = useTranslation(['reviews', 'common']);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[320px] max-w-[320px] gap-4 rounded-[12px] border-2 border-grey-02 bg-white p-5"
        showCloseButton={false}
      >
        <DialogHeader className="gap-1">
          <DialogTitle className="text-center text-grey-80 text-body04">
            {t('dismissPhotos.title')}
          </DialogTitle>
          <DialogDescription className="text-center text-grey-80 text-caption02">
            {t('dismissPhotos.description')}
          </DialogDescription>
        </DialogHeader>
        <View className="gap-2">
          {REASONS.map(({ reason, labelKey }) => (
            <TouchableOpacity
              key={reason}
              onPress={() => onDismiss(reason)}
              className="h-[40px] items-center justify-center rounded-[8px] bg-grey-02"
              accessibilityRole="button"
            >
              <Text className="text-grey-80 text-body05">{t(labelKey)}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            onPress={() => onOpenChange(false)}
            className="h-[40px] items-center justify-center rounded-[8px] border border-grey-10 bg-white"
            accessibilityRole="button"
          >
            <Text className="text-grey-40 text-body05">{t('common:actions.cancel')}</Text>
          </TouchableOpacity>
        </View>
      </DialogContent>
    </Dialog>
  );
}
