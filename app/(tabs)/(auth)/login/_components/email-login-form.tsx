import { login } from '@/api/auth';
import { isGoogleSignInAvailable } from '@/components/google-sign-in-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { showAlert } from '@/lib/alert';
import { useMutation } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, TouchableOpacity, View } from 'react-native';

type EmailLoginFormProps = {
  onLoggedIn: () => Promise<void>;
};

// 학생회 계정처럼 학교 구글 계정으로 들어올 수 없는 회원을 위한 이메일 로그인
export default function EmailLoginForm({ onLoggedIn }: EmailLoginFormProps) {
  const router = useRouter();
  const { t } = useTranslation(['auth', 'common']);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInput>(null);

  const loginMutation = useMutation({
    mutationFn: async () => {
      await login({ email, password });
      await onLoggedIn();
    },
    onError: (e) => {
      setPassword('');
      if (isAxiosError(e) && e.response?.status === 401) {
        // 구글로 가입한 회원은 비밀번호가 없어 이메일 로그인이 항상 실패하므로 구글 로그인을 함께 안내한다
        showAlert(
          t('emailLogin.failedTitle'),
          isGoogleSignInAvailable
            ? t('emailLogin.invalidCredentialsGoogleHint')
            : t('emailLogin.invalidCredentials')
        );
      } else {
        showAlert(t('emailLogin.serverErrorTitle'), t('common:errors.tryAgainLater'));
      }
    },
  });

  // 로그인 실행
  function handleLogin() {
    if (!email) return showAlert(t('alerts.enterEmail'));
    if (!password) return showAlert(t('alerts.enterPassword'));
    loginMutation.mutate();
  }

  // 아이디 찾기
  function onFindIdPress() {
    showAlert(t('findId.button'), t('findId.message'));
  }

  // 비밀번호 찾기
  function onFindPasswordPress() {
    router.push('/forgot-password');
  }

  return (
    <View className="mt-2">
      <Text className="text-grey-80 text-body04">{t('fields.email')}</Text>
      <Input
        className="mt-2"
        placeholder="@mju.ac.kr"
        value={email}
        onChangeText={setEmail}
        clearable
        keyboardType="email-address"
        autoCapitalize="none"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
      />
      <Text className="mt-4 text-grey-80 text-body04">{t('fields.password')}</Text>
      <Input
        ref={passwordRef}
        className="mt-2"
        placeholder={t('fields.passwordPlaceholder')}
        value={password}
        onChangeText={setPassword}
        clearable
        secureTextEntry
        returnKeyType="done"
        onSubmitEditing={handleLogin}
      />
      <Button
        className="mt-5 h-[50px] rounded-xl"
        variant={email && password ? 'default' : 'secondary'}
        onPress={handleLogin}
        disabled={loginMutation.isPending}
      >
        <Text>
          {loginMutation.isPending ? t('emailLogin.loggingIn') : t('common:actions.login')}
        </Text>
      </Button>
      <Button
        className="mt-2 h-[50px] rounded-xl bg-white"
        variant="outline"
        onPress={() => router.push('/signup')}
      >
        <Text className="text-grey-80 text-body02">{t('signupTitle')}</Text>
      </Button>
      <View className="mt-2 flex-row items-center">
        <TouchableOpacity className="flex-1" onPress={onFindIdPress}>
          <View className="h-10 items-center justify-center">
            <Text className="text-grey-40 text-caption02">{t('findId.button')}</Text>
          </View>
        </TouchableOpacity>
        <View className="h-4 w-[1px] bg-grey-20" />
        <TouchableOpacity className="flex-1" onPress={onFindPasswordPress}>
          <View className="h-10 items-center justify-center">
            <Text className="text-grey-40 text-caption02">{t('findPassword')}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
}
