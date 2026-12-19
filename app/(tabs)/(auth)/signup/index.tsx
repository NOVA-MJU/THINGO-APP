import {
  checkEmailVerificationCode,
  getMemberInfo,
  sendEmailVerificationCode,
  signup,
  validateEmail,
} from '@/api/members';
import { Footer } from '@/components/footer';
import { getPasswordMessage, PASSWORD_REGEX } from '@/lib/validation';
import { InfoCircleIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { isAxiosError } from 'axios';
import { useRouter } from 'expo-router';
import { showAlert } from '@/lib/alert';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MemberProfileFields, { type MemberProfile } from './_components/member-profile-fields';
import ProfileImageField from './_components/profile-image-field';
import TermsAgreement from './_components/terms-agreement';

export default function SignupScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { setUser } = useAuth();
  const { t } = useTranslation(['auth', 'common']);

  const [userEmail, setUserEmail] = useState('');
  const [emailVerificationLoading, setEmailVerificationLoading] = useState(false);
  const [verificationCodeSent, setVerificationCodeSent] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationCodeLoading, setVerificationCodeLoading] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [signupLoading, setSignupLoading] = useState(false);
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [allAgreed, setAllAgreed] = useState(false);

  // 인증코드 확인 버튼 글자 (확인 중 -> 인증완료, 아직이면 확인)
  function getVerificationButtonLabel() {
    if (verificationCodeLoading) return t('fields.checking');
    return emailVerified ? t('signup.verified') : t('common:actions.confirm');
  }

  const isFormComplete =
    emailVerified && !!password && !!confirmPassword && !!name.trim() && !!profile && allAgreed;

  // 이메일 인증코드 확인
  const handleVerificationCodeCheck = async () => {
    if (!verificationCode.trim()) return;
    setVerificationCodeLoading(true);
    try {
      const matched = await checkEmailVerificationCode(`${userEmail}@mju.ac.kr`, verificationCode);
      if (matched) {
        setEmailVerified(true);
        showAlert(t('signup.emailVerified'));
      } else {
        showAlert(t('signup.invalidVerificationCode'));
      }
    } catch (e) {
      if (isAxiosError(e) && e.response?.data?.message) {
        showAlert(e.response.data.message);
      } else {
        showAlert(t('signup.verificationCodeCheckError'));
      }
    } finally {
      setVerificationCodeLoading(false);
    }
  };

  // 회원가입
  const handleSignup = async () => {
    if (!emailVerified) return showAlert(t('signup.completeEmailVerification'));
    if (!password) return showAlert(t('alerts.enterPassword'));
    if (!PASSWORD_REGEX.test(password)) return showAlert(getPasswordMessage());
    if (password !== confirmPassword) return showAlert(t('alerts.passwordMismatch'));
    if (!name.trim()) return showAlert(t('signup.enterName'));
    if (!profile) return showAlert(t('signup.completeProfileFields'));
    if (!allAgreed) return showAlert(t('signup.agreeToRequiredTerms'));

    setSignupLoading(true);
    try {
      await signup({
        name: name.trim(),
        email: `${userEmail}@mju.ac.kr`,
        password,
        ...profile,
        profileImageUrl: profileImageUrl ?? undefined,
        privacyAgreed: allAgreed,
      });
      const member = await getMemberInfo();
      setUser(member);
      if (Platform.OS === 'web') {
        router.replace('/');
      } else {
        router.dismissAll();
      }
    } catch (e) {
      if (isAxiosError(e) && e.response?.data?.message) {
        showAlert(e.response.data.message);
      } else {
        showAlert(t('alerts.signupError'));
      }
    } finally {
      setSignupLoading(false);
    }
  };

  // 이메일 인증코드 요청
  const handleEmailVerification = async () => {
    if (!userEmail.trim()) {
      showAlert(t('alerts.enterEmail'));
      return;
    }
    setEmailVerificationLoading(true);
    try {
      const email = `${userEmail}@mju.ac.kr`;
      await validateEmail(email);
      await sendEmailVerificationCode(email);
      setVerificationCodeSent(true);
      setVerificationCode('');
    } catch (e) {
      if (isAxiosError(e) && e.response?.data?.message) {
        showAlert(e.response.data.message);
      } else {
        showAlert(t('signup.emailCheckError'));
      }
    } finally {
      setEmailVerificationLoading(false);
    }
  };

  return (
    <View className="flex-1">
      <View style={{ paddingTop: insets.top }} className="bg-white">
        <AppHeader title={t('signupTitle')} />
      </View>
      <ScrollView className="bg-grey-02" contentContainerClassName="flex-grow">
        <View className="flex-1 px-4">
          <View className="mt-5 flex-row gap-1">
            <Text className="text-black text-title03">{t('signup.accountInfo')}</Text>
            <Text className="text-error text-title03">*</Text>
          </View>
          <View className="mt-2 gap-4 rounded-xl bg-white p-4">
            <View>
              {/* 이메일 */}
              <Text className="text-grey-80 text-body04">{t('fields.email')}</Text>
              <View className="mt-2 flex-row items-center gap-2.5">
                <Input
                  placeholder={t('signup.emailPlaceholder')}
                  className="flex-1"
                  value={userEmail}
                  onChangeText={setUserEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  keyboardType="email-address"
                  textContentType="username"
                  editable={!emailVerified}
                />
                <Text className="text-grey-30 text-body06">@mju.ac.kr</Text>
                <Button
                  variant={userEmail.trim() ? 'default' : 'subtle'}
                  className="rounded-md"
                  onPress={handleEmailVerification}
                  disabled={emailVerificationLoading || emailVerified}
                >
                  <Text>
                    {emailVerificationLoading
                      ? t('signup.requesting')
                      : t('fields.requestVerification')}
                  </Text>
                </Button>
              </View>

              {/* 인증코드 */}
              {verificationCodeSent && (
                <View className="mt-2 flex-row items-center gap-2.5">
                  <Input
                    placeholder={t('signup.verificationCodePlaceholder')}
                    className="flex-1"
                    value={verificationCode}
                    onChangeText={setVerificationCode}
                    keyboardType="default"
                    editable={!emailVerified}
                  />
                  <Button
                    variant={verificationCode.trim() ? 'default' : 'subtle'}
                    onPress={handleVerificationCodeCheck}
                    disabled={verificationCodeLoading || emailVerified}
                  >
                    <Text>{getVerificationButtonLabel()}</Text>
                  </Button>
                </View>
              )}
            </View>

            <View>
              {/* 비밀번호 */}
              <Text className="text-grey-80 text-body04">{t('fields.password')}</Text>
              <Input
                placeholder={t('fields.passwordPlaceholder')}
                className="mt-2"
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                value={password}
                onChangeText={setPassword}
              />
              <View className="mt-2 flex-row items-center gap-1">
                <InfoCircleIcon size={16} className="text-grey-30" />
                <Text className="text-grey-30 text-caption02">{t('signup.passwordHint')}</Text>
              </View>
            </View>

            <View>
              {/* 비밀번호 확인 */}
              <Text className="text-grey-80 text-body04">{t('signup.confirmPassword')}</Text>
              <Input
                placeholder={t('fields.confirmPasswordPlaceholder')}
                className="mt-2"
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
            </View>
          </View>

          <View className="mt-4 flex-row gap-1">
            <Text className="text-black text-title03">{t('fields.basicInfo')}</Text>
            <Text className="text-error text-title03">*</Text>
          </View>
          <View className="mt-2 gap-4 rounded-xl bg-white p-4">
            <View>
              {/* 이름 */}
              <Text className="text-grey-80 text-body04">{t('fields.name')}</Text>
              <Input
                placeholder={t('signup.namePlaceholder')}
                className="mt-2"
                value={name}
                onChangeText={setName}
              />
              <Text className="mt-2 text-grey-30 text-caption02">{t('signup.realNameNotice')}</Text>
            </View>

            <MemberProfileFields onChange={setProfile} />
          </View>

          {/* 프로필 사진 */}
          <ProfileImageField value={profileImageUrl} onChange={setProfileImageUrl} />

          {/* 약관 동의 */}
          <TermsAgreement onChange={setAllAgreed} />

          {/* 회원가입 버튼 */}
          <Button
            variant={isFormComplete ? 'default' : 'secondary'}
            className="mt-4"
            onPress={handleSignup}
            disabled={signupLoading || !isFormComplete}
          >
            <Text>{signupLoading ? t('signingUp') : t('startThingo')}</Text>
          </Button>
        </View>
        <Footer className="mt-16" />
      </ScrollView>
    </View>
  );
}
