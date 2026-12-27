import { GoogleSignInButton, isGoogleSignInAvailable } from '@/components/google-sign-in-button';
import { ProfileIcon } from '@/components/icons/navigation';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useGoogleLogin } from '@/hooks/useGoogleLogin';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

// 로그인하지 않았을 때 마이페이지 프로필 자리에 보여 주는 카드. 마이페이지를 떠나지 않고 구글 로그인을 끝낸다
export default function GuestProfileCard() {
  const router = useRouter();
  const { t } = useTranslation(['profile', 'common']);
  const googleLoginMutation = useGoogleLogin();

  // 구글 계정이 없는 회원(학생회 등)을 위한 이메일 로그인. 로그인 화면에서 이메일 로그인을 펼쳐 둔다
  function goToEmailLogin() {
    router.push({ pathname: '/login', params: isGoogleSignInAvailable ? { email: '1' } : {} });
  }

  return (
    <View className="mt-4 rounded-xl bg-white p-4">
      <View className="flex-row items-center gap-[14px]">
        <View className="size-14 items-center justify-center rounded-full border border-grey-10 bg-grey-02">
          <ProfileIcon size={34} className="text-grey-20" />
        </View>
        <View className="flex-1">
          <Text className="text-black text-body02">{t('guest.loginRequired')}</Text>
          <Text className="text-grey-60 text-body06">{t('guest.subtitle')}</Text>
        </View>
      </View>

      {isGoogleSignInAvailable ? (
        <View className="mt-4">
          <GoogleSignInButton
            onIdToken={(idToken) => googleLoginMutation.mutate(idToken)}
            disabled={googleLoginMutation.isPending}
          />
          <Text className="mt-2 text-center text-grey-40 text-caption02">
            {googleLoginMutation.isPending
              ? t('guest.checkingGoogleAccount')
              : t('guest.mjuGoogleOnly')}
          </Text>
          <TouchableOpacity
            className="mt-1 h-9 items-center justify-center"
            onPress={goToEmailLogin}
          >
            <Text className="text-grey-40 underline text-caption02">{t('guest.emailLogin')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Button className="mt-4" onPress={goToEmailLogin}>
          <Text>{t('common:actions.login')}</Text>
        </Button>
      )}
    </View>
  );
}
