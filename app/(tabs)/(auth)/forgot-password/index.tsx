import {
  verifyRecoveryEmail,
  sendEmailVerificationCode,
  verifyRecoveryCode,
  resetPassword,
} from '@/api/members';
import { AppHeader } from '@/components/app-header';
import { Footer } from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { showAlert } from '@/lib/alert';
import { useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation(['auth', 'common']);
  const [step, setStep] = React.useState(0);
  const [email, setEmail] = React.useState('');
  const [isRequesting, setIsRequesting] = React.useState(false);
  const [codeSent, setCodeSent] = React.useState(false);
  const [code, setCode] = React.useState('');
  const [codeVerified, setCodeVerified] = React.useState(false);
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');

  // 인증번호 전송 요청
  async function handleRequestCode() {
    if (!email) {
      showAlert(t('alerts.enterEmail'));
      return;
    }
    setIsRequesting(true);
    try {
      await verifyRecoveryEmail(email);
      await sendEmailVerificationCode(email);
      setCodeSent(true);
      showAlert(t('forgotPassword.codeSentTitle'), t('forgotPassword.codeSentMessage'));
    } catch {
      showAlert(
        t('forgotPassword.emailCheckFailedTitle'),
        t('forgotPassword.emailCheckFailedMessage')
      );
    } finally {
      setIsRequesting(false);
    }
  }

  // 인증번호 확인
  async function handleSubmitCode() {
    try {
      await verifyRecoveryCode(email, code);
      setCodeVerified(true);
    } catch {
      showAlert(t('forgotPassword.verifyFailedTitle'), t('forgotPassword.verifyFailedMessage'));
    }
  }

  // 비밀번호 재설정 화면으로 이동
  function handleNextStep() {
    setStep(1);
  }

  // 아이디 찾기 버튼
  function onFindIdPress() {
    showAlert(t('findId.button'), t('findId.message'));
  }

  // 비밀번호 변경하기
  async function requestPasswordReset() {
    if (newPassword !== confirmPassword)
      return showAlert(t('forgotPassword.mismatchTitle'), t('alerts.passwordMismatch'));
    try {
      await resetPassword(email, newPassword);
      showAlert(t('common:actions.done'), t('forgotPassword.resetDone'), () => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)/(auth)/login');
        }
      });
    } catch {
      showAlert(t('common:labels.error'), t('forgotPassword.resetFailed'));
    }
  }

  return (
    <View className="flex-1">
      <View style={{ paddingTop: insets.top }} className="bg-white">
        <AppHeader title={t('forgotPassword.title')} />
      </View>
      <ScrollView className="bg-grey-02" contentContainerClassName="flex-grow">
        <View className="flex-1">
          {step === 0 && (
            <View className="px-4">
              <View className="mt-5 rounded-xl bg-white p-4">
                <Text className="text-grey-80 text-body04">{t('fields.email')}</Text>
                <View className="mt-2 flex-row gap-2.5">
                  <Input
                    placeholder={t('forgotPassword.emailPlaceholder')}
                    className="flex-1"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    editable={!codeSent}
                  />
                  <Button
                    className="rounded-[8px]"
                    variant={email && !codeSent ? 'default' : 'subtle'}
                    disabled={!email || isRequesting || codeSent}
                    onPress={handleRequestCode}
                  >
                    <Text>{t('fields.requestVerification')}</Text>
                  </Button>
                </View>
                <Text className="mt-4 text-grey-80 text-body04">
                  {t('forgotPassword.verificationCode')}
                </Text>
                <View className="mt-2 flex-row gap-2.5">
                  <Input
                    placeholder={t('forgotPassword.verificationCodePlaceholder')}
                    className="flex-1"
                    editable={codeSent && !codeVerified}
                    value={code}
                    onChangeText={setCode}
                  />
                  <Button
                    className="rounded-[8px]"
                    variant={codeSent && code && !codeVerified ? 'default' : 'subtle'}
                    disabled={!codeSent || !code || codeVerified}
                    onPress={handleSubmitCode}
                  >
                    <Text>{t('forgotPassword.verifyCode')}</Text>
                  </Button>
                </View>
                <Button
                  className="mt-6"
                  variant={codeVerified ? 'default' : 'subtle'}
                  disabled={!codeVerified}
                  onPress={handleNextStep}
                >
                  <Text>{t('forgotPassword.title')}</Text>
                </Button>
                <View className="mt-6 flex-row items-center">
                  <TouchableOpacity className="flex-1" onPress={onFindIdPress}>
                    <View className="h-10 items-center justify-center">
                      <Text className="text-grey-20 text-caption02">{t('findId.button')}</Text>
                    </View>
                  </TouchableOpacity>
                  <View className="h-4 w-[1px] bg-grey-20" />
                  <TouchableOpacity className="flex-1">
                    <View className="h-10 items-center justify-center">
                      <Text className="text-grey-20 text-caption02">{t('findPassword')}</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          {step === 1 && (
            <View className="px-4">
              <View className="mt-5 rounded-xl bg-white p-4">
                <Text className="text-grey-80 text-body04">{t('forgotPassword.newPassword')}</Text>
                <Input
                  placeholder={t('forgotPassword.newPasswordPlaceholder')}
                  className="mt-2"
                  secureTextEntry
                  textContentType="newPassword"
                  autoComplete="new-password"
                  value={newPassword}
                  onChangeText={setNewPassword}
                />
                <Text className="mt-4 text-grey-80 text-body04">
                  {t('forgotPassword.confirmNewPassword')}
                </Text>
                <Input
                  placeholder={t('fields.confirmPasswordPlaceholder')}
                  className="mt-2"
                  secureTextEntry
                  textContentType="newPassword"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                />
                <Button
                  className="mt-7"
                  variant={newPassword && confirmPassword ? 'default' : 'subtle'}
                  disabled={!newPassword || !confirmPassword}
                  onPress={requestPasswordReset}
                >
                  <Text>{t('forgotPassword.changePassword')}</Text>
                </Button>
              </View>
            </View>
          )}
        </View>
        <Footer />
      </ScrollView>
    </View>
  );
}
