import {
  changePassword,
  getMemberInfo,
  updateMemberInfo,
  validateNickname,
  type StudentType,
} from '@/api/members';
import { Footer } from '@/components/footer';
import { ArrowDownIcon, InfoCircleIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useImageUpload } from '@/hooks/useImageUpload';
import { useRouter } from 'expo-router';
import { COLLEGE_OPTIONS, DEPARTMENT_OPTIONS } from '@/lib/departments';
import { getPasswordMessage, PASSWORD_REGEX } from '@/lib/validation';
import { showAlert } from '@/lib/alert';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import * as DropdownMenu from 'zeego/dropdown-menu';
import { AppHeader } from '@/components/app-header';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const STUDENT_TYPES: StudentType[] = ['STUDENT', 'GRADUATE_STUDENT'];

export default function ProfileEditScreen() {
  const insets = useSafeAreaInsets();
  const { user, setUser } = useAuth();
  const router = useRouter();
  const { t } = useTranslation(['profile', 'common']);

  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [selectedCollege, setSelectedCollege] = useState<string | null>(user?.college ?? null);
  const [selectedDepartment, setSelectedDepartment] = useState<string | null>(
    user?.departmentName ?? null
  );
  const [studentType, setStudentType] = useState<StudentType>(user?.studentType ?? 'STUDENT');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [checkedNickname, setCheckedNickname] = useState<string | null>(user?.nickname ?? null);
  const [isCheckingNickname, setIsCheckingNickname] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(
    user?.profileImageUrl ?? null
  );
  const { isLoading: isUploadingImage, pickAndUpload } = useImageUpload('PROFILE_IMAGE');

  const collegeLabel = COLLEGE_OPTIONS.find((c) => c.value === selectedCollege)?.label ?? null;
  const departmentOptions =
    DEPARTMENT_OPTIONS.find((d) => d.college.value === selectedCollege)?.departments ?? [];
  const departmentLabel =
    departmentOptions.find((d) => d.value === selectedDepartment)?.label ?? null;

  const handlePickProfileImage = async () => {
    const url = await pickAndUpload();
    if (url) setProfileImageUrl(url);
  };

  const handleDeleteProfileImage = () => {
    setProfileImageUrl(null);
  };

  // 기본 정보 변경 시 저장 버튼 활성화
  const hasBasicInfoChanged =
    nickname !== (user?.nickname ?? '') ||
    selectedCollege !== (user?.college ?? null) ||
    selectedDepartment !== (user?.departmentName ?? null) ||
    profileImageUrl !== (user?.profileImageUrl ?? null) ||
    studentType !== (user?.studentType ?? 'STUDENT');

  // 비밀번호 변경
  const handleChangePassword = async () => {
    if (!PASSWORD_REGEX.test(newPassword))
      return showAlert(t('common:labels.error'), getPasswordMessage());
    if (newPassword !== confirmPassword)
      return showAlert(t('common:labels.error'), t('edit.passwordMismatch'));
    try {
      await changePassword(currentPassword, newPassword);
      showAlert(t('common:actions.done'), t('edit.passwordChanged'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      showAlert(t('common:labels.error'), t('edit.passwordChangeFailed'));
    }
  };

  // 닉네임 중복 확인
  const handleCheckNickname = async () => {
    setIsCheckingNickname(true);
    try {
      await validateNickname(nickname);
      setCheckedNickname(nickname);
      showAlert(t('edit.nicknameCheckTitle'), t('edit.nicknameAvailable'));
    } catch {
      showAlert(t('common:labels.error'), t('edit.nicknameTaken'));
    } finally {
      setIsCheckingNickname(false);
    }
  };

  // 기본 정보 저장
  const handleSave = async () => {
    if (nickname !== (user?.nickname ?? '') && checkedNickname !== nickname)
      return showAlert(t('common:labels.notification'), t('edit.nicknameCheckRequired'));
    if (selectedCollege && !selectedDepartment)
      return showAlert(t('common:labels.notification'), t('edit.departmentRequired'));
    if (!selectedCollege || !selectedDepartment) return;
    setIsSaving(true);
    try {
      const nextProfileImageUrl = profileImageUrl ?? '';

      await updateMemberInfo({
        name: user?.name ?? '',
        nickname,
        college: selectedCollege,
        departmentName: selectedDepartment,
        studentNumber: user?.studentNumber ?? '',
        profileImageUrl: nextProfileImageUrl,
        studentType,
      });
      const updated = await getMemberInfo();
      setUser({ ...updated, profileImageUrl });
      router.back();
    } catch {
      showAlert(t('common:labels.error'), t('edit.updateFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-grey-02">
      <View style={{ paddingTop: insets.top }} className="bg-white">
        <AppHeader title={t('edit.title')} />
      </View>
      <ScrollView contentContainerClassName="flex-grow">
        <View className="mb-14 flex-1 px-4">
          {/* 계정 정보 */}
          <View className="mt-5 flex-row">
            <Text className="text-black text-title01">{t('edit.accountInfo')}</Text>
            <Text className="ms-1 text-error text-title01">*</Text>
          </View>
          <View className="mt-2 rounded-xl bg-white p-4">
            {/* 이메일 */}
            <Text className="text-grey-80 text-body04">{t('edit.email')}</Text>
            <View className="mt-2 rounded-lg border border-grey-10 bg-grey-02 p-3">
              <Text className="text-grey-40 text-body06">{user?.email}</Text>
            </View>
            <Text className="mt-2 text-grey-30 text-caption02">{t('edit.emailReadonly')}</Text>

            {/* 비밀번호 변경 (구글로 가입해 비밀번호가 없으면 비밀번호 찾기로 새로 정한다) */}
            {user?.hasPassword === false ? (
              <Text className="mt-4 text-grey-30 text-caption02">
                {t('edit.googleAccountNotice')}
              </Text>
            ) : (
              <>
                <Text className="mt-4 text-grey-80 text-body04">{t('edit.currentPassword')}</Text>
                <Input
                  className="mt-2"
                  placeholder={t('edit.currentPasswordPlaceholder')}
                  secureTextEntry
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                />
                <Text className="mt-4 text-grey-80 text-body04">{t('edit.newPassword')}</Text>
                <Input
                  className="mt-2"
                  placeholder={t('edit.newPasswordPlaceholder')}
                  secureTextEntry
                  textContentType="newPassword"
                  autoComplete="new-password"
                  value={newPassword}
                  onChangeText={setNewPassword}
                />
                <View className="mt-2 flex-row items-center gap-1">
                  <InfoCircleIcon size={16} className="text-grey-30" />
                  <Text className="text-grey-30 text-caption02">{t('edit.passwordRule')}</Text>
                </View>
                <Text className="mt-4 text-grey-80 text-body04">{t('edit.confirmPassword')}</Text>
                <Input
                  className="mt-2"
                  placeholder={t('edit.confirmPasswordPlaceholder')}
                  secureTextEntry
                  textContentType="newPassword"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onSubmitEditing={handleChangePassword}
                  returnKeyType="done"
                />
                <Button
                  className="mt-4"
                  variant={currentPassword && newPassword && confirmPassword ? 'default' : 'subtle'}
                  onPress={handleChangePassword}
                  disabled={!currentPassword || !newPassword || !confirmPassword}
                >
                  <Text>{t('edit.changePassword')}</Text>
                </Button>
              </>
            )}
          </View>

          {/* 기본 정보 */}
          <View className="mt-4 flex-row">
            <Text className="text-black text-title01">{t('edit.basicInfo')}</Text>
            <Text className="ms-1 text-error text-title01">*</Text>
          </View>
          <View className="mt-2 rounded-xl bg-white p-4">
            {/* 프로필 이미지 */}
            <Text className="text-grey-80 text-body04">{t('edit.profileImage')}</Text>
            <View className="relative mt-2 self-start">
              <TouchableOpacity onPress={handlePickProfileImage} disabled={isUploadingImage}>
                <View className="aspect-square w-[88px] items-center justify-center overflow-hidden rounded-xl border border-grey-10">
                  {profileImageUrl ? (
                    <Image
                      source={{ uri: profileImageUrl }}
                      className="h-full w-full"
                      resizeMode="cover"
                    />
                  ) : (
                    <Text className="text-grey-20 text-caption02">
                      {isUploadingImage ? t('edit.uploading') : t('edit.uploadImage')}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>

              {profileImageUrl ? (
                <Pressable
                  onPress={handleDeleteProfileImage}
                  className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/70"
                  accessibilityRole="button"
                  accessibilityLabel={t('edit.deleteProfileImage')}
                >
                  <Text className="text-[14px] font-bold leading-[16px] text-white">X</Text>
                </Pressable>
              ) : null}
            </View>

            {/* 닉네임 */}
            <Text className="mt-4 text-grey-80 text-body04">{t('edit.nickname')}</Text>
            <View className="flex-row items-center gap-2.5">
              <Input
                className="mt-2 flex-1"
                placeholder={t('edit.nicknamePlaceholder')}
                value={nickname}
                onChangeText={(v) => {
                  setNickname(v);
                  setCheckedNickname(user?.nickname ?? null);
                }}
              />
              <Button
                variant={
                  nickname !== (user?.nickname ?? '') && checkedNickname !== nickname
                    ? 'default'
                    : 'subtle'
                }
                disabled={isCheckingNickname || checkedNickname === nickname || !nickname}
                onPress={handleCheckNickname}
              >
                <Text>
                  {checkedNickname === nickname
                    ? t('edit.nicknameChecked')
                    : t('edit.checkNickname')}
                </Text>
              </Button>
            </View>

            {/* 단과대 */}
            <Text className="mt-4 text-grey-80 text-body04">{t('edit.college')}</Text>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger>
                <View className="mt-2 flex-row items-center rounded-md border border-grey-10 px-3 py-[9.5px]">
                  <Text
                    className={`flex-1 text-body06 ${collegeLabel ? 'text-grey-80' : 'text-grey-20'}`}
                    numberOfLines={1}
                  >
                    {collegeLabel ?? t('edit.collegePlaceholder')}
                  </Text>
                  <ArrowDownIcon size={24} className="text-grey-30" />
                </View>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content>
                {COLLEGE_OPTIONS.map((option) => (
                  <DropdownMenu.Item
                    key={option.value}
                    onSelect={() => {
                      setSelectedCollege(option.value);
                      setSelectedDepartment(null);
                    }}
                  >
                    <DropdownMenu.ItemTitle>{option.label}</DropdownMenu.ItemTitle>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Root>

            {/* 학과 */}
            <Text className="mt-4 text-grey-80 text-body04">{t('edit.department')}</Text>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger disabled={!selectedCollege}>
                <View
                  className={`mt-2 flex-row items-center rounded-md border border-grey-10 px-3 py-[9.5px] ${!selectedCollege ? 'opacity-40' : ''}`}
                >
                  <Text
                    className={`flex-1 text-body06 ${departmentLabel ? 'text-grey-80' : 'text-grey-20'}`}
                    numberOfLines={1}
                  >
                    {departmentLabel ?? t('edit.departmentPlaceholder')}
                  </Text>
                  <ArrowDownIcon size={24} className="text-grey-30" />
                </View>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content>
                {departmentOptions.map((option) => (
                  <DropdownMenu.Item
                    key={option.value}
                    onSelect={() => setSelectedDepartment(option.value)}
                  >
                    <DropdownMenu.ItemTitle>{option.label}</DropdownMenu.ItemTitle>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Root>

            {/* 학번 */}
            <Text className="mt-4 text-grey-80 text-body04">{t('edit.studentNumber')}</Text>
            <View className="mt-2 flex-1 rounded-lg border border-grey-10 bg-grey-02 p-3">
              <Text className="text-grey-40 text-body06">{user?.studentNumber}</Text>
            </View>
            <Text className="mt-2 text-grey-30 text-caption02">
              {t('edit.studentNumberReadonly')}
            </Text>

            {/* 구분: 홈 학사일정 디데이를 이 기준으로 거른다 */}
            <Text className="mt-4 text-grey-80 text-body04">{t('edit.studentType')}</Text>
            <View className="mt-2 flex-row gap-2">
              {STUDENT_TYPES.map((value) => (
                <Button
                  key={value}
                  className="flex-1"
                  variant={studentType === value ? 'default' : 'outline'}
                  onPress={() => setStudentType(value)}
                  accessibilityState={{ selected: studentType === value }}
                >
                  <Text>{t(`edit.studentTypes.${value}`)}</Text>
                </Button>
              ))}
            </View>
            <Text className="mt-2 text-grey-30 text-caption02">{t('edit.studentTypeNotice')}</Text>
          </View>

          {/* 저장하기 버튼 */}
          <Button
            className="mt-4"
            variant={hasBasicInfoChanged ? 'default' : 'subtle'}
            disabled={!hasBasicInfoChanged || isSaving}
            onPress={handleSave}
          >
            <Text>{t('edit.save')}</Text>
          </Button>
        </View>

        {/* 앱 푸터 */}
        <Footer />
      </ScrollView>
    </View>
  );
}
