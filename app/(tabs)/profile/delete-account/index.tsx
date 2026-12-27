import { AppHeader } from '@/components/app-header';
import { Footer } from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { deleteAccount } from '@/api/members';
import { useAuth } from '@/context/auth-context';
import { useRouter } from 'expo-router';
import { showAlert } from '@/lib/alert';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ai로 작성된 페이지임
export default function DeleteAccountScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation(['profile', 'common']);
  const { user, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [isPending, setIsPending] = useState(false);
  // 구글로 가입해 비밀번호가 없는 회원은 로그인 상태만으로 탈퇴한다
  const needsPassword = user?.hasPassword !== false;

  const handleDeleteAccount = async () => {
    if (needsPassword && !password) return;
    setIsPending(true);
    try {
      await deleteAccount(needsPassword ? password : undefined);
      await logout();
      if (Platform.OS === 'web') {
        router.replace('/');
      } else {
        router.dismissAll();
      }
    } catch {
      showAlert(t('deleteAccount.failedTitle'), t('deleteAccount.failedMessage'));
    } finally {
      setIsPending(false);
    }
  };

  return (
    <View className="flex-1">
      <View style={{ paddingTop: insets.top }} className="bg-white">
        <AppHeader title={t('deleteAccount.title')} />
      </View>
      <ScrollView className="bg-grey-02" contentContainerClassName="flex-grow">
        <View className="flex-1 gap-3 px-4 py-8">
          <Text className="text-black text-title01">{t('deleteAccount.title')}</Text>
          <View className="rounded-xl bg-white p-6">
            <Text className="text-black text-body04">
              {needsPassword ? t('deleteAccount.passwordCheck') : t('deleteAccount.confirmTitle')}
            </Text>
            <Text className="mt-1 text-grey-40 text-caption02">{t('deleteAccount.warning')}</Text>
            {needsPassword && (
              <Input
                className="mt-4"
                placeholder={t('deleteAccount.passwordPlaceholder')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            )}
            <Button className="mt-6" variant="default" onPress={() => router.back()}>
              <Text>{t('common:actions.cancel')}</Text>
            </Button>
            <Button
              className="mt-2"
              variant="subtle"
              onPress={handleDeleteAccount}
              disabled={(needsPassword && !password) || isPending}
            >
              <Text>{isPending ? t('deleteAccount.processing') : t('deleteAccount.submit')}</Text>
            </Button>
          </View>
        </View>
        <Footer />
      </ScrollView>
    </View>
  );
}
