import { getMemberInfo } from '@/api/members';
import { GoogleSignInButton, isGoogleSignInAvailable } from '@/components/google-sign-in-button';
import ThingoLogoLarge from '@/components/icons/thingo-logo-large';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useGoogleLogin } from '@/hooks/useGoogleLogin';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import EmailLoginForm from './_components/email-login-form';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { setUser } = useAuth();
  const { t } = useTranslation('auth');
  // 마이페이지나 로그인 시트의 '이메일 계정으로 로그인'으로 들어오면(email=1) 이메일 로그인을 펼쳐 둔다.
  // 구글 클라이언트 ID가 없는 빌드는 구글 버튼이 숨겨지므로 이메일 로그인을 바로 보여 준다
  const { email } = useLocalSearchParams<{ email?: string }>();
  const [showEmailForm, setShowEmailForm] = useState(!isGoogleSignInAvailable || email === '1');

  // 로그인을 마친 뒤 원래 보던 화면으로 돌아간다
  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  async function finishLogin() {
    const member = await getMemberInfo();
    setUser(member);
    goBack();
  }

  const googleLoginMutation = useGoogleLogin({ onLoggedIn: goBack });

  return (
    <ScrollView
      className="bg-white"
      contentContainerStyle={{ paddingTop: insets.top, flexGrow: 1 }}
    >
      <View className="w-full max-w-[400px] flex-1 justify-center self-center px-5 py-8">
        <ThingoLogoLarge width={100} height={38} />
        <Text className="mt-5 text-black text-heading02">{t('login.headline')}</Text>
        <Text className="mt-2 text-grey-60 text-body06">{t('login.subtitle')}</Text>

        {isGoogleSignInAvailable && (
          <View className="mt-7">
            <GoogleSignInButton
              onIdToken={(idToken) => googleLoginMutation.mutate(idToken)}
              disabled={googleLoginMutation.isPending}
            />
            <Text className="mt-2 text-center text-grey-40 text-caption02">
              {googleLoginMutation.isPending
                ? t('login.checkingGoogleAccount')
                : t('login.schoolGoogleAccountOnly')}
            </Text>
            <TouchableOpacity
              className="mt-2 h-10 items-center justify-center"
              onPress={() => setShowEmailForm((shown) => !shown)}
            >
              <Text className="text-grey-40 underline text-caption02">
                {showEmailForm ? t('login.closeEmailLogin') : t('login.openEmailLogin')}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {showEmailForm && <EmailLoginForm onLoggedIn={finishLogin} />}
      </View>
    </ScrollView>
  );
}
