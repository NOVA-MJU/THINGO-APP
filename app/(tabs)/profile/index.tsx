import { getProfileStats, type ProfileStats } from '@/api/members';
import { useAuth } from '@/context/auth-context';
import { DEPARTMENT_OPTIONS } from '@/lib/departments';
import { ArrowRightIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { openContactMail } from '@/lib/contact';
import { openLink } from '@/lib/open-link';
import { showConfirm } from '@/lib/alert';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GuestProfileCard from './_components/guest-profile-card';
import LanguageSection from './_components/language-section';
import { useTabBarScroll } from '@/hooks/useTabBarScroll';

const TERMS_URL = 'https://verbena-ixia-597.notion.site/Thingo-33e22ef5d21e80b08328edd8519b0b4e';
const LOCATION_PRIVACY_URL =
  'https://verbena-ixia-597.notion.site/Thingo-39722ef5d21e802ebf0edfe83047fa8f';
const PRIVACY_URL = 'https://verbena-ixia-597.notion.site/Thingo-33e22ef5d21e807d9738dc14def5de24';

export default function ProfileScreen() {
  const { onScroll: onTabBarScroll, bottomSpace: tabBarSpace } = useTabBarScroll();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, isInitializing, logout } = useAuth();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const { t } = useTranslation(['profile', 'common']);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const departmentLabel = DEPARTMENT_OPTIONS.flatMap((c) => c.departments).find(
    (d) => d.value === user?.departmentName
  )?.label;

  // 프로필 화면으로 돌아올 때마다 최신 정보 조회
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      if (!user) {
        setStats(null);
        return;
      }

      getProfileStats()
        .then((nextStats) => {
          if (isActive) setStats(nextStats);
        })
        .catch(() => {});

      return () => {
        isActive = false;
      };
    }, [user])
  );

  // 통계를 아직 못 받았으면 개수 자리에 '-'를 둔다
  function formatCount(count: number | undefined) {
    return count === undefined ? '-' : t('common:count.items', { count });
  }

  // 로그인하지 않았으면 활동 화면 대신 로그인 시트를 띄운다
  function openActivity(href: Href) {
    if (user) {
      router.push(href);
    } else {
      showLoginRequiredModal();
    }
  }

  return (
    <ScrollView
      onScroll={onTabBarScroll}
      scrollEventThrottle={16}
      className="bg-grey-02"
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top }}
    >
      <View className="mb-10 flex-1">
        <View className="px-4 pt-5">
          <Text className="text-black text-title01">{t('myPage.title')}</Text>

          {/* 내 프로필. 로그인하지 않았으면 그 자리에서 로그인한다 */}
          {!user && !isInitializing && <GuestProfileCard />}
          {user && (
            <>
              <Text className="mt-4 text-grey-80 text-title03">{t('myPage.profileSection')}</Text>
              <View className="mt-2 gap-5 rounded-xl bg-white p-4">
                <View className="flex-row gap-4">
                  {user?.profileImageUrl ? (
                    <Image
                      source={{ uri: user.profileImageUrl }}
                      className="aspect-square w-[88px] rounded-xl border border-grey-10"
                    />
                  ) : (
                    <View className="aspect-square w-[88px] items-center justify-center rounded-xl border border-grey-10 bg-grey-02">
                      <Text className="text-grey-30 text-caption02">{t('myPage.noImage')}</Text>
                    </View>
                  )}
                  <View className="gap-0.5">
                    <Text className="text-black text-caption01">{user?.nickname}</Text>
                    <Text className="text-black text-caption01">{departmentLabel}</Text>
                    <Text className="text-black text-caption02">{user?.studentNumber}</Text>
                    <Text className="text-grey-60 text-caption02">{user?.email}</Text>
                  </View>
                </View>
                <Button onPress={() => router.push('/profile/edit')}>
                  <Text>{t('myPage.editProfile')}</Text>
                </Button>
              </View>
            </>
          )}

          {/* 나의 활동 */}
          <Text className="mt-4 text-grey-80 text-title03">{t('myPage.activitySection')}</Text>
          <View className="mt-2 gap-3">
            <TouchableOpacity
              className="flex-row items-center gap-4 rounded-xl bg-white px-4 py-6"
              onPress={() => openActivity('/profile/maps/favorites')}
            >
              <Text className="flex-1 text-grey-80 text-body04">{t('myPage.mapFavorites')}</Text>
              <Text className="text-grey-40 text-body04">
                {formatCount(stats?.mapFavoriteCount)}
              </Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center gap-4 rounded-xl bg-white px-4 py-6"
              onPress={() => openActivity('/profile/posts')}
            >
              <Text className="flex-1 text-grey-80 text-body04">{t('myPage.myPosts')}</Text>
              <Text className="text-grey-40 text-body04">{formatCount(stats?.postCount)}</Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center gap-4 rounded-xl bg-white px-4 py-6"
              onPress={() => openActivity('/profile/comments')}
            >
              <Text className="flex-1 text-grey-80 text-body04">{t('myPage.myComments')}</Text>
              <Text className="text-grey-40 text-body04">{formatCount(stats?.commentCount)}</Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center gap-4 rounded-xl bg-white px-4 py-6"
              onPress={() => openActivity('/profile/liked-posts')}
            >
              <Text className="flex-1 text-grey-80 text-body04">{t('myPage.likedPosts')}</Text>
              <Text className="text-grey-40 text-body04">{formatCount(stats?.likedPostCount)}</Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center gap-4 rounded-xl bg-white px-4 py-6"
              onPress={() => openActivity('/profile/keyword-alarms')}
            >
              <Text className="flex-1 text-grey-80 text-body04">{t('myPage.keywordAlarms')}</Text>
              <Text className="text-grey-40 text-body04">
                {formatCount(stats?.keywordAlarmCount)}
              </Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center gap-4 rounded-xl bg-white px-4 py-6"
              onPress={() => openActivity('/profile/blocked-users')}
            >
              <Text className="flex-1 text-grey-80 text-body04">{t('myPage.blockedUsers')}</Text>
              <Text className="text-grey-40 text-body04">
                {formatCount(stats?.blockedUserCount)}
              </Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
          </View>

          {/* 언어 */}
          <LanguageSection />

          {/* 정보 */}
          <Text className="mt-4 text-grey-80 text-title03">{t('myPage.infoSection')}</Text>
          <View className="mt-2 rounded-xl bg-white px-4">
            <TouchableOpacity
              className="flex-row items-center justify-between border-b border-grey-02 py-3"
              onPress={() => openLink(TERMS_URL)}
            >
              <Text className="text-black text-body06">{t('myPage.termsOfService')}</Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center justify-between border-b border-grey-02 py-3"
              onPress={() => openLink(LOCATION_PRIVACY_URL)}
            >
              <Text className="text-black text-body06">{t('myPage.locationTerms')}</Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center justify-between border-b border-grey-02 py-3"
              onPress={() => openLink(PRIVACY_URL)}
            >
              <Text className="text-black text-body06">{t('myPage.privacyPolicy')}</Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-row items-center justify-between py-3"
              onPress={openContactMail}
            >
              <Text className="text-black text-body06">{t('myPage.contact')}</Text>
              <ArrowRightIcon size={20} className="text-grey-30" />
            </TouchableOpacity>
          </View>

          {user && (
            <>
              {/* 로그아웃 버튼 */}
              <Button
                className="mt-4"
                variant="outline"
                onPress={() => showConfirm(t('myPage.logoutConfirm'), undefined, logout)}
              >
                <Text>{t('common:actions.logout')}</Text>
              </Button>

              {/* 회원 탈퇴 버튼 */}
              <TouchableOpacity
                className="mt-6 self-start"
                hitSlop={12}
                onPress={() => router.push('/profile/delete-account')}
              >
                <Text className="text-grey-30 text-body05">{t('myPage.deleteAccount')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
      {/* 화면 위에 떠 있는 탭바에 마지막 내용이 가리지 않게 둔 여백 */}
      <View style={{ height: tabBarSpace }} />
    </ScrollView>
  );
}
