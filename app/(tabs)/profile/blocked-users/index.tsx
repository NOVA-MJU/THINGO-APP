import { getBlockedMembers, unblockMember, type BlockedMember } from '@/api/members';
import { AppHeader } from '@/components/app-header';
import { Footer } from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Text } from '@/components/ui/text';
import { showAlert } from '@/lib/alert';
import { getDateFnsLocale } from '@/lib/i18n/date-locale';
import { parseUTCDate } from '@/lib/utils';
import { format } from 'date-fns';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BlockedUsersScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['profile', 'common']);
  const [members, setMembers] = React.useState<BlockedMember[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [unblockTarget, setUnblockTarget] = React.useState<BlockedMember | null>(null);
  const [isUnblocking, setIsUnblocking] = React.useState(false);

  const loadBlockedMembers = React.useCallback(() => {
    setLoading(true);
    return getBlockedMembers()
      .then(setMembers)
      .catch(() => setMembers([]))
      .finally(() => setLoading(false));
  }, []);

  // 차단한 사용자 목록 조회
  React.useEffect(() => {
    void loadBlockedMembers();
  }, [loadBlockedMembers]);

  // 차단 해제 확인 버튼 클릭
  async function handleUnblockConfirm() {
    if (!unblockTarget || isUnblocking) return;

    setIsUnblocking(true);

    try {
      await unblockMember(unblockTarget.memberUuid);
      setUnblockTarget(null);
      await loadBlockedMembers();
    } catch {
      showAlert(t('blockedUsers.unblockFailed'), t('common:errors.tryAgainLater'));
    } finally {
      setIsUnblocking(false);
    }
  }

  return (
    <View className="flex-1">
      <View style={{ paddingTop: insets.top }} className="bg-white">
        <AppHeader title={t('blockedUsers.title')} />
      </View>
      <ScrollView className="flex-1 bg-grey-02" contentContainerClassName="flex-grow">
        <View className="flex-1">
          <View className="px-4 py-5">
            <Text className="text-black text-title01">{t('blockedUsers.title')}</Text>
            <Text className="mt-1 text-grey-40 text-body05">
              {t('list.totalCount', { count: members.length })}
            </Text>
          </View>

          <View className="flex-1">
            {loading ? (
              <View className="flex-1 items-center justify-center py-20">
                <ActivityIndicator />
              </View>
            ) : members.length === 0 ? (
              <View className="flex-1 items-center justify-center py-20">
                <Text className="text-black text-body05">{t('blockedUsers.empty')}</Text>
              </View>
            ) : (
              <View className="gap-2 px-4">
                {/* 차단한 사용자 목록 */}
                {members.map((member) => (
                  <View key={member.memberUuid} className="gap-3 rounded-xl bg-white px-4 py-4">
                    <View className="flex-row items-center gap-3">
                      {member.profileImageUrl ? (
                        <Image
                          source={{ uri: member.profileImageUrl }}
                          className="aspect-square w-10 rounded-full bg-grey-10"
                        />
                      ) : (
                        <View className="aspect-square w-10 rounded-full bg-grey-10" />
                      )}
                      <View className="flex-1">
                        <Text className="text-black text-body04">{member.nickname}</Text>
                        <Text className="mt-0.5 text-grey-40 text-body05">
                          {t('blockedUsers.blockedAt', {
                            date: format(parseUTCDate(member.blockedAt), 'yyyy.MM.dd HH:mm', {
                              locale: getDateFnsLocale(),
                            }),
                          })}
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row items-center justify-end">
                      {/* 차단 해제 버튼 */}
                      <Button
                        variant="outline"
                        className="px-3 py-1.5"
                        onPress={() => setUnblockTarget(member)}
                      >
                        <Text className="text-caption02">{t('blockedUsers.unblock')}</Text>
                      </Button>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
        <Footer />
      </ScrollView>

      {/* 차단 해제 확인 창 */}
      <Dialog
        open={unblockTarget !== null}
        onOpenChange={(open) => !open && setUnblockTarget(null)}
      >
        <DialogContent showCloseButton={false} className="min-w-80 p-5">
          <View className="gap-4">
            <View>
              <DialogTitle className="text-center leading-normal text-grey-80 text-body04">
                {t('blockedUsers.unblockConfirmTitle', { nickname: unblockTarget?.nickname })}
              </DialogTitle>
              <Text className="text-center text-grey-80 text-caption02">
                {t('blockedUsers.unblockConfirmDescription')}
              </Text>
            </View>
            <View className="flex-row gap-2">
              <Button
                className="h-9 flex-1 py-0"
                variant="outline"
                onPress={() => setUnblockTarget(null)}
                disabled={isUnblocking}
              >
                <Text>{t('common:actions.cancel')}</Text>
              </Button>
              <Button
                className="h-9 flex-1 py-0"
                onPress={() => void handleUnblockConfirm()}
                disabled={isUnblocking}
              >
                <Text>
                  {isUnblocking ? t('blockedUsers.unblocking') : t('blockedUsers.unblock')}
                </Text>
              </Button>
            </View>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
