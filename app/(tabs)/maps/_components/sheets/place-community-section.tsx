import ReviewRatingPrompt from '@/assets/images/review-rating-prompt.svg';
import ReviewWriteEditIcon from '@/assets/images/review-write-edit.svg';
import { blockMember } from '@/api/members';
import { reportReview, type ReportReason } from '@/api/reports';
import {
  ArrowDownIcon,
  HeartIcon,
  MoreVerticalIcon,
  PlusIcon,
  RadioIcon,
  XThinIcon,
} from '@/components/icons';
import { Icon } from '@/components/ui/icon';
import { Ban, Flag, type LucideIcon, PencilLine, Trash2 } from 'lucide-react-native';
import { ReviewVideoThumbnail } from '@/components/maps/review-video-thumbnail';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import {
  getPlaceReviewKeyword,
  getPlaceReviewKeywordLabel,
  deletePlaceReview,
  getPlaceReviewMediaItems,
  togglePlaceReviewLike,
  type PlaceReview,
  type PlaceReviewMediaStripItem,
  type PlaceReviewMediaItem,
  type PlaceReviewSort,
} from '@/lib/maps/place-reviews';
import { isLoginRequiredError } from '@/api/client';
import { refreshMyPhotoSuggestions } from '@/hooks/use-visited-places';
import { markReviewsViewed } from '@/lib/maps/review-views';
import { useQueryClient } from '@tanstack/react-query';
import { showAlert } from '@/lib/alert';
import i18n from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Pressable,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
  type NativeSyntheticEvent,
  type TextLayoutEventData,
} from 'react-native';
import { NativeViewGestureHandler } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type PlaceCommunitySectionProps = {
  placeName: string;
  categoryCode: string;
  reviews: PlaceReview[];
  reviewMediaItems: PlaceReviewMediaStripItem[];
  onWriteReview: () => void;
  onOpenMedia: (
    reviewId: string | undefined,
    mediaIndex: number | undefined,
    source: 'place-media' | 'review'
  ) => void;
  onReviewsChange: (reviews: PlaceReview[]) => void;
  onReviewDeleted?: (reviewId: string) => void;
  onSortChange?: (sort: PlaceReviewSort) => void;
  // 사진·영상이 하나도 없을 때 제목·빈 칸 대신 보여줄 내용 (내 사진 카드 또는 첫 사진 안내)
  mediaEmptyContent?: React.ReactNode;
  // 사진·영상 줄 아래에 붙일 내용 (내 사진 안내 띠)
  mediaFooter?: React.ReactNode;
  // 위 내용에 리뷰 쓰기 버튼이 이미 있으면 "어떠셨나요?" 카드를 숨겨 같은 버튼이 두 번 나오지 않게 한다
  showReviewPrompt?: boolean;
  // 내 리뷰 수정 (리뷰 쓰기 화면을 수정 모드로 연다)
  onEditReview: (reviewId: string) => void;
  // 리뷰 영역("리뷰 N")이 시작하는 위치(이 컴포넌트 맨 위 기준, 위 여백 포함). 시트를 그 바로 위 내용까지만 보이게 연다
  onReviewSectionTopChange?: (y: number) => void;
};

const COMING_SOON_CATEGORY_CODES = new Set(['club-room', 'smoking']);

const REVIEW_SORT_OPTIONS = [
  { value: 'latest', labelKey: 'community.sort.latest' },
  { value: 'likes', labelKey: 'community.sort.likes' },
] as const satisfies readonly { value: PlaceReviewSort; labelKey: string }[];
const COLLAPSED_REVIEW_LINE_COUNT = 4;
const COLLAPSED_REVIEW_FALLBACK_LENGTH = 120;
const REPORT_ETC_MAX_LENGTH = 400;

const REPORT_REASON_OPTIONS = [
  {
    id: 'COMMERCIAL_AD',
    titleKey: 'report.reasons.commercialAd.title',
    descriptionKey: 'report.reasons.commercialAd.description',
  },
  {
    id: 'INAPPROPRIATE',
    titleKey: 'report.reasons.inappropriate.title',
    descriptionKey: 'report.reasons.inappropriate.description',
  },
  {
    id: 'ABUSE',
    titleKey: 'report.reasons.abuse.title',
    descriptionKey: 'report.reasons.abuse.description',
  },
  {
    id: 'OBSCENE',
    titleKey: 'report.reasons.obscene.title',
    descriptionKey: 'report.reasons.obscene.description',
  },
  {
    id: 'PRIVACY_SCAM',
    titleKey: 'report.reasons.privacyScam.title',
    descriptionKey: 'report.reasons.privacyScam.description',
  },
  { id: 'ETC', titleKey: 'report.reasons.etc.title' },
] as const satisfies readonly {
  id: ReportReason;
  titleKey: string;
  descriptionKey?: string;
}[];

export default function PlaceCommunitySection({
  categoryCode,
  placeName,
  reviews,
  reviewMediaItems,
  onWriteReview,
  onOpenMedia,
  onReviewsChange,
  onReviewDeleted,
  onSortChange,
  mediaEmptyContent,
  mediaFooter,
  showReviewPrompt = true,
  onEditReview,
  onReviewSectionTopChange,
}: PlaceCommunitySectionProps) {
  const { t } = useTranslation(['reviews', 'common']);
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const queryClient = useQueryClient();
  const reportBottomSheetRef = React.useRef<BottomSheetModal>(null);
  const [reviewSort, setReviewSort] = React.useState<PlaceReviewSort>('latest');
  const [deleteTargetReview, setDeleteTargetReview] = React.useState<PlaceReview | null>(null);
  const [reportTargetReview, setReportTargetReview] = React.useState<PlaceReview | null>(null);
  const [blockTargetReview, setBlockTargetReview] = React.useState<PlaceReview | null>(null);
  const [isDeletingReview, setIsDeletingReview] = React.useState(false);
  const [isReportSubmitting, setIsReportSubmitting] = React.useState(false);
  const [isBlockingReviewAuthor, setIsBlockingReviewAuthor] = React.useState(false);
  const [selectedReportReasonId, setSelectedReportReasonId] = React.useState<ReportReason | null>(
    null
  );
  const [reportEtcText, setReportEtcText] = React.useState('');
  const selectedSortLabel = t(
    REVIEW_SORT_OPTIONS.find((option) => option.value === reviewSort)?.labelKey ??
      REVIEW_SORT_OPTIONS[0].labelKey
  );
  const sortedReviews = React.useMemo(
    () => sortReviews(reviews, reviewSort),
    [reviews, reviewSort]
  );
  // 목록에 나온 리뷰 조회수를 센다 (앱 실행 동안 리뷰마다 한 번, lib/maps/review-views.ts)
  React.useEffect(() => {
    markReviewsViewed(sortedReviews.map((review) => review.id));
  }, [sortedReviews]);

  const openDeleteReviewDialog = React.useCallback(
    (review: PlaceReview) => {
      if (!user) {
        showLoginRequiredModal();
        return;
      }

      if (
        !review.id ||
        (!review.canDelete && !isCurrentUserReview(review, user.uuid, user.nickname))
      ) {
        showAlert(t('alerts.deleteFailed'), t('alerts.notDeletable'));
        return;
      }

      setDeleteTargetReview(review);
    },
    [showLoginRequiredModal, t, user]
  );

  const handleConfirmDeleteReview = React.useCallback(() => {
    if (!deleteTargetReview || isDeletingReview) return;

    setIsDeletingReview(true);
    void deletePlaceReview(deleteTargetReview.id)
      .then(() => {
        onReviewsChange(reviews.filter((item) => item.id !== deleteTargetReview.id));
        onReviewDeleted?.(deleteTargetReview.id);
        // 지운 리뷰에 올렸던 내 사진을 다시 "여기서 찍은 내 사진"으로 보여준다
        refreshMyPhotoSuggestions(queryClient);
        setDeleteTargetReview(null);
      })
      .catch((error) => {
        // 로그인이 풀린 상태면 실패 알림 대신 로그인 안내를 띄운다
        if (isLoginRequiredError(error)) {
          setDeleteTargetReview(null);
          showLoginRequiredModal();
          return;
        }
        showAlert(t('alerts.deleteFailed'), t('common:errors.tryAgainLater'));
      })
      .finally(() => {
        setIsDeletingReview(false);
      });
  }, [
    deleteTargetReview,
    isDeletingReview,
    onReviewDeleted,
    onReviewsChange,
    queryClient,
    reviews,
    showLoginRequiredModal,
    t,
  ]);

  const handleDeleteDialogOpenChange = React.useCallback(
    (open: boolean) => {
      if (open || isDeletingReview) return;
      setDeleteTargetReview(null);
    },
    [isDeletingReview]
  );

  const openReportReviewSheet = React.useCallback(
    (review: PlaceReview) => {
      if (!user) {
        showLoginRequiredModal();
        return;
      }

      setReportTargetReview(review);
      setSelectedReportReasonId(null);
      setReportEtcText('');
      reportBottomSheetRef.current?.present();
    },
    [showLoginRequiredModal, user]
  );

  const closeReportReviewSheet = React.useCallback(() => {
    reportBottomSheetRef.current?.dismiss();
  }, []);

  const handleReportReviewSubmit = React.useCallback(async () => {
    const canSubmitReport =
      selectedReportReasonId === 'ETC'
        ? reportEtcText.trim().length > 0
        : selectedReportReasonId !== null;

    if (!reportTargetReview || !selectedReportReasonId || !canSubmitReport || isReportSubmitting) {
      return;
    }

    setIsReportSubmitting(true);

    try {
      await reportReview(reportTargetReview.id, selectedReportReasonId, reportEtcText.trim());
      closeReportReviewSheet();
      showAlert(t('alerts.reportSubmitted'));
    } catch {
      showAlert(t('alerts.reportFailed'), t('common:errors.tryAgainLater'));
    } finally {
      setIsReportSubmitting(false);
    }
  }, [
    closeReportReviewSheet,
    isReportSubmitting,
    reportEtcText,
    reportTargetReview,
    selectedReportReasonId,
    t,
  ]);

  const openBlockReviewAuthorDialog = React.useCallback(
    (review: PlaceReview) => {
      if (!user) {
        showLoginRequiredModal();
        return;
      }

      if (!review.authorUuid) {
        showAlert(t('alerts.blockFailed'), t('alerts.blockTargetMissing'));
        return;
      }

      setBlockTargetReview(review);
    },
    [showLoginRequiredModal, t, user]
  );

  const handleConfirmBlockReviewAuthor = React.useCallback(async () => {
    if (!blockTargetReview?.authorUuid || isBlockingReviewAuthor) return;

    setIsBlockingReviewAuthor(true);

    try {
      await blockMember(blockTargetReview.authorUuid);
      setBlockTargetReview(null);
      onReviewsChange(reviews.filter((item) => item.authorUuid !== blockTargetReview.authorUuid));
    } catch {
      showAlert(t('alerts.blockFailed'), t('common:errors.tryAgainLater'));
    } finally {
      setIsBlockingReviewAuthor(false);
    }
  }, [blockTargetReview, isBlockingReviewAuthor, onReviewsChange, reviews, t]);

  if (COMING_SOON_CATEGORY_CODES.has(categoryCode)) {
    return (
      <View className="mt-4 px-4 py-5">
        <Text className="text-black text-title03">{t('community.title')}</Text>
        <View className="mt-3 h-[88px] items-center justify-center rounded-[4px] border border-grey-10 bg-white">
          <Text className="text-grey-30 text-body05">{t('community.comingSoon')}</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="mt-4">
      {reviewMediaItems.length > 0 ? (
        <>
          <View className="flex-row items-center gap-1.5 px-4">
            <Text className="text-black text-title03">{t('community.mediaTitle')}</Text>
            <Text className="text-grey-40 text-body04">{reviewMediaItems.length}</Text>
          </View>

          <NativeViewGestureHandler disallowInterruption>
            <ScrollView
              horizontal
              nestedScrollEnabled
              directionalLockEnabled
              showsHorizontalScrollIndicator={false}
              className="mt-2"
              contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
            >
              {/* 사진을 올리는 길은 리뷰 쓰기 하나라서 맨 앞 칸도 리뷰 작성 화면으로 보낸다 */}
              <Pressable
                onPress={onWriteReview}
                accessibilityRole="button"
                accessibilityLabel={t('community.addPhoto')}
                className="h-[120px] w-[90px] items-center justify-center gap-1 rounded-[4px] border border-grey-10 bg-grey-02"
              >
                <PlusIcon size={22} className="text-grey-40" />
                <Text className="text-grey-60 text-caption02">{t('community.addPhoto')}</Text>
              </Pressable>
              {reviewMediaItems.map((item, index) => (
                <Pressable
                  key={`${item.reviewId}-${item.mediaItem.id}-${index}`}
                  className="h-[120px] w-[90px] overflow-hidden rounded-[4px] bg-grey-10"
                  onPress={() => onOpenMedia(item.reviewId, index, 'place-media')}
                >
                  <MediaThumbnail mediaItem={item.mediaItem} />
                </Pressable>
              ))}
            </ScrollView>
          </NativeViewGestureHandler>
          {mediaFooter}
        </>
      ) : (
        mediaEmptyContent
      )}

      {showReviewPrompt && <ReviewPromptCard placeName={placeName} onWriteReview={onWriteReview} />}

      <View
        className="mt-5 px-4"
        onLayout={(event) => onReviewSectionTopChange?.(event.nativeEvent.layout.y)}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-black text-title03">{t('community.reviewsTitle')}</Text>
            <Text className="text-grey-40 text-body05">{reviews.length}</Text>
          </View>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <TouchableOpacity
                className="flex-row items-center gap-0.5 py-1 pl-2"
                accessibilityRole="button"
                accessibilityLabel={t('community.sort.accessibilityLabel')}
              >
                <Text className="text-grey-40 text-caption02">{selectedSortLabel}</Text>
                <ArrowDownIcon size={14} className="text-grey-30" />
              </TouchableOpacity>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[96px] overflow-hidden rounded-[8px]">
              {REVIEW_SORT_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onPress={() => {
                    setReviewSort(option.value);
                    onSortChange?.(option.value);
                  }}
                  className={cn(reviewSort === option.value && 'bg-blue-05')}
                >
                  <Text
                    className={cn(
                      'text-caption02',
                      reviewSort === option.value ? 'text-blue-35' : 'text-grey-60'
                    )}
                  >
                    {t(option.labelKey)}
                  </Text>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </View>

        {reviews.length > 0 ? (
          <View className="mt-3 gap-5">
            {sortedReviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                currentUserUuid={user?.uuid}
                fallbackNickname={user?.nickname}
                fallbackProfileImageUrl={user?.profileImageUrl}
                onEditReview={() => onEditReview(review.id)}
                onDeleteReview={() => openDeleteReviewDialog(review)}
                onReportReview={() => openReportReviewSheet(review)}
                onBlockReviewAuthor={() => openBlockReviewAuthorDialog(review)}
                onOpenMedia={(mediaIndex) => onOpenMedia(review.id, mediaIndex, 'review')}
                onToggleLike={async () => {
                  if (!user) {
                    showLoginRequiredModal();
                    return;
                  }
                  try {
                    const nextReview = await togglePlaceReviewLike(review.id);
                    if (!nextReview) return;
                    onReviewsChange(
                      reviews.map((item) => (item.id === nextReview.id ? nextReview : item))
                    );
                  } catch (error) {
                    if (isLoginRequiredError(error)) showLoginRequiredModal();
                    else showAlert(t('alerts.likeFailed'), t('common:errors.tryAgainLater'));
                  }
                }}
              />
            ))}
          </View>
        ) : (
          <View className="mt-3 items-center justify-center gap-0.5 rounded-xl border border-grey-10 bg-white py-6">
            <Text className="text-grey-60 text-body05">{t('community.emptyTitle')}</Text>
            <Text className="text-grey-40 text-caption02">{t('community.emptyDescription')}</Text>
          </View>
        )}
      </View>

      <Dialog open={!!deleteTargetReview} onOpenChange={handleDeleteDialogOpenChange}>
        <DialogContent
          className="w-[320px] max-w-[320px] gap-4 rounded-[12px] border-2 border-grey-02 bg-white p-5"
          showCloseButton={false}
        >
          <DialogHeader className="gap-1">
            <DialogTitle className="text-center text-grey-80 text-body04">
              {t('deleteDialog.title')}
            </DialogTitle>
            <DialogDescription className="text-center text-grey-80 text-caption02">
              {t('deleteDialog.description')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2">
            <TouchableOpacity
              onPress={() => setDeleteTargetReview(null)}
              disabled={isDeletingReview}
              className="h-11 flex-1 items-center justify-center rounded-xl border border-grey-10 bg-white"
              accessibilityRole="button"
              accessibilityLabel={t('deleteDialog.cancelAccessibilityLabel')}
            >
              <Text className="text-grey-60 text-body04">{t('common:actions.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleConfirmDeleteReview}
              disabled={isDeletingReview}
              className="h-11 flex-1 items-center justify-center rounded-xl bg-error"
              accessibilityRole="button"
              accessibilityLabel={t('deleteDialog.confirmAccessibilityLabel')}
            >
              <Text className="text-white text-body04">
                {isDeletingReview ? t('deleteDialog.deleting') : t('common:actions.deleteAction')}
              </Text>
            </TouchableOpacity>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!blockTargetReview}
        onOpenChange={(open) => !open && setBlockTargetReview(null)}
      >
        <DialogContent showCloseButton={false} className="min-w-80 p-5">
          <View className="gap-4">
            <View>
              <DialogTitle className="text-center leading-normal text-grey-80 text-body04">
                {t('blockDialog.title', {
                  nickname: resolveReviewNickname(blockTargetReview?.nickname, undefined),
                })}
              </DialogTitle>
              <Text className="text-center text-grey-80 text-caption02">
                {t('blockDialog.description')}
              </Text>
              <Text className="text-center text-grey-40 text-caption04">
                {t('blockDialog.notice')}
              </Text>
            </View>
            <View className="flex-row gap-2">
              <Button
                className="h-11 flex-1 rounded-xl py-0"
                variant="outline"
                onPress={() => setBlockTargetReview(null)}
                disabled={isBlockingReviewAuthor}
              >
                <Text>{t('common:actions.cancel')}</Text>
              </Button>
              <Button
                className="h-11 flex-1 rounded-xl py-0"
                onPress={handleConfirmBlockReviewAuthor}
                disabled={isBlockingReviewAuthor}
              >
                <Text>
                  {isBlockingReviewAuthor ? t('blockDialog.blocking') : t('blockDialog.block')}
                </Text>
              </Button>
            </View>
          </View>
        </DialogContent>
      </Dialog>

      <BottomSheetModal
        ref={reportBottomSheetRef}
        snapPoints={['70%']}
        enableDynamicSizing={false}
        backdropComponent={ReportBottomSheetBackdrop}
        enableContentPanningGesture={false}
        onDismiss={() => setReportTargetReview(null)}
      >
        <BottomSheetScrollView contentContainerClassName="pb-4">
          <View className="items-end px-4">
            <TouchableOpacity onPress={closeReportReviewSheet} hitSlop={4}>
              <XThinIcon size={24} className="text-grey-30" />
            </TouchableOpacity>
          </View>
          <View className="mt-[18px] flex-row items-center gap-1 px-4">
            <Text className="text-grey-80 text-body02">{t('report.title')}</Text>
            <Text className="text-error text-body02">*</Text>
          </View>

          {REPORT_REASON_OPTIONS.map((reason) => (
            <TouchableOpacity
              key={reason.id}
              className="mt-[18px] flex-row items-start gap-1.5 px-4"
              onPress={() => setSelectedReportReasonId(reason.id)}
            >
              <RadioIcon size={20} checked={selectedReportReasonId === reason.id} />
              <View className="flex-1 gap-1">
                <Text className="text-grey-60 text-body05">{t(reason.titleKey)}</Text>
                {'descriptionKey' in reason ? (
                  <Text className="text-grey-40 text-caption02">{t(reason.descriptionKey)}</Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))}

          <View className="mt-2 px-4">
            <View className="rounded-[8px] border border-grey-10 px-3 py-2.5">
              <TextInput
                multiline
                textAlignVertical="top"
                className="h-[96px] py-0 font-pretendard text-black text-body05"
                value={reportEtcText}
                onChangeText={setReportEtcText}
                placeholder={t('report.etcPlaceholder')}
                placeholderTextColor="#909499"
                maxLength={REPORT_ETC_MAX_LENGTH}
              />
              <Text className="text-right text-grey-40 text-caption02">
                {reportEtcText.length}/{REPORT_ETC_MAX_LENGTH}
              </Text>
            </View>
          </View>
        </BottomSheetScrollView>

        <View className="mt-4 px-4" style={{ paddingBottom: insets.bottom }}>
          <Button
            onPress={() => void handleReportReviewSubmit()}
            disabled={
              isReportSubmitting ||
              (selectedReportReasonId === 'ETC'
                ? reportEtcText.trim().length === 0
                : selectedReportReasonId === null)
            }
          >
            <Text className="text-white">
              {isReportSubmitting ? t('report.submitting') : t('report.submit')}
            </Text>
          </Button>
        </View>
      </BottomSheetModal>
    </View>
  );
}

function ReportBottomSheetBackdrop(props: BottomSheetBackdropProps) {
  return (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      pressBehavior="close"
    />
  );
}

// 내 리뷰를 맨 위에 두고(자주 다시 보게), 그 아래 다른 사람 리뷰를 정렬 기준대로
function sortReviews(reviews: PlaceReview[], sortOption: PlaceReviewSort) {
  return [...reviews].sort((a, b) => {
    if (Boolean(a.isMine) !== Boolean(b.isMine)) return a.isMine ? -1 : 1;
    if (sortOption === 'likes') {
      const likeDiff = b.likeCount - a.likeCount;
      if (likeDiff !== 0) return likeDiff;
    }

    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

function ReviewPromptCard({
  placeName,
  onWriteReview,
}: {
  placeName: string;
  onWriteReview: () => void;
}) {
  const { t } = useTranslation(['reviews', 'common']);
  return (
    <View className="mx-4 mt-5 rounded-[12px] bg-grey-02 px-4 py-3">
      <View className="relative min-h-[44px]">
        <View className="min-w-0 pr-[108px]">
          <Text className="leading-[21px] text-grey-80 text-body04" numberOfLines={1}>
            {placeName}
          </Text>
          <Text className="mt-0.5 leading-[21px] text-grey-60 text-body05" numberOfLines={1}>
            {t('prompt.question')}
          </Text>
          <Text className="leading-[21px] text-grey-60 text-body05" numberOfLines={1}>
            {t('prompt.description')}
          </Text>
        </View>
        <View className="absolute right-[-2px] top-[24px] h-[49px] w-[112px]">
          <ReviewRatingPrompt width={112} height={49} />
        </View>
      </View>
      <TouchableOpacity
        onPress={onWriteReview}
        className="mt-2 h-[36px] flex-row items-center justify-center gap-[10px] rounded-[8px] border border-blue-20 bg-grey-02"
      >
        <ReviewWriteEditIcon width={20} height={20} />
        <Text className="leading-[21px] text-blue-35 text-body05">{t('writeReview')}</Text>
      </TouchableOpacity>
    </View>
  );
}

function ReviewCard({
  review,
  currentUserUuid,
  fallbackNickname,
  fallbackProfileImageUrl,
  onEditReview,
  onDeleteReview,
  onReportReview,
  onBlockReviewAuthor,
  onOpenMedia,
  onToggleLike,
}: {
  review: PlaceReview;
  currentUserUuid?: string;
  fallbackNickname?: string;
  fallbackProfileImageUrl?: string | null;
  onEditReview: () => void;
  onDeleteReview: () => void;
  onReportReview: () => void;
  onBlockReviewAuthor: () => void;
  onOpenMedia: (mediaIndex: number) => void;
  onToggleLike: () => void;
}) {
  const { t } = useTranslation(['reviews', 'common']);
  const nickname = resolveReviewNickname(review.nickname, fallbackNickname);
  const profileImageUrl = resolveReviewProfileImageUrl(
    review.profileImageUrl,
    fallbackProfileImageUrl
  );
  const isOwnReview = isCurrentUserReview(review, currentUserUuid, fallbackNickname);
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [measuredCollapsedLineCount, setMeasuredCollapsedLineCount] = React.useState(0);
  const [isReviewMenuOpen, setIsReviewMenuOpen] = React.useState(false);

  React.useEffect(() => {
    setIsExpanded(false);
    setMeasuredCollapsedLineCount(0);
    setIsReviewMenuOpen(false);
  }, [review.content]);

  const handleCollapsedTextLayout = React.useCallback(
    (event: NativeSyntheticEvent<TextLayoutEventData>) => {
      setMeasuredCollapsedLineCount(event.nativeEvent.lines.length);
    },
    []
  );
  const visibleKeywordIds = review.keywordIds.filter((keywordId) => keywordId !== 'none');
  const canToggleContent =
    measuredCollapsedLineCount >= COLLAPSED_REVIEW_LINE_COUNT ||
    review.content.length > COLLAPSED_REVIEW_FALLBACK_LENGTH ||
    review.content.includes('\n');
  const handleReviewMenuAction = React.useCallback((action: () => void) => {
    setIsReviewMenuOpen(false);
    action();
  }, []);

  return (
    <View
      className="relative border-b border-grey-02 pb-4"
      style={{ zIndex: isReviewMenuOpen ? 20 : 0 }}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <ReviewAvatar profileImageUrl={profileImageUrl} />
          <Text className="text-grey-80 text-body05">{nickname}</Text>
          {isOwnReview && (
            <View className="rounded-full bg-blue-05 px-1.5 py-0.5">
              <Text className="text-mju-primary text-caption02">{t('review.mine')}</Text>
            </View>
          )}
        </View>
        <View>
          <TouchableOpacity
            onPress={() => setIsReviewMenuOpen((prev) => !prev)}
            hitSlop={8}
            className="h-9 w-9 items-center justify-center rounded-full active:bg-grey-02"
            accessibilityRole="button"
            accessibilityLabel={t('review.options')}
          >
            <MoreVerticalIcon size={20} className="text-grey-40" />
          </TouchableOpacity>
        </View>
      </View>
      {isReviewMenuOpen ? (
        // 손가락으로 누르기 쉽게 한 줄 44px, 아이콘과 함께 둔다. 지우기·차단은 되돌리기 어려워 빨간색으로 구분한다
        <View
          className="absolute right-0 top-10 w-[152px] overflow-hidden rounded-xl border border-grey-02 bg-white py-1"
          style={{
            elevation: 8,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.12,
            shadowRadius: 12,
            zIndex: 30,
          }}
        >
          {isOwnReview ? (
            <>
              <ReviewDropdownMenuItem
                label={t('common:actions.editAction')}
                icon={PencilLine}
                onPress={() => handleReviewMenuAction(onEditReview)}
              />
              <ReviewDropdownMenuItem
                label={t('common:actions.deleteAction')}
                icon={Trash2}
                destructive
                onPress={() => handleReviewMenuAction(onDeleteReview)}
              />
            </>
          ) : (
            <>
              <ReviewDropdownMenuItem
                label={t('review.report')}
                icon={Flag}
                onPress={() => handleReviewMenuAction(onReportReview)}
              />
              <ReviewDropdownMenuItem
                label={t('review.blockAuthor')}
                icon={Ban}
                destructive
                onPress={() => handleReviewMenuAction(onBlockReviewAuthor)}
              />
            </>
          )}
        </View>
      ) : null}

      {visibleKeywordIds.length > 0 ? (
        <View className="mt-2 flex-row flex-wrap gap-1">
          {visibleKeywordIds.map((keywordId) => {
            const keyword = getPlaceReviewKeyword(keywordId);
            if (!keyword) return null;
            return (
              <View
                key={keywordId}
                className="flex-row items-center gap-0.5 rounded-full bg-grey-02 px-1.5 py-0.5"
              >
                {keyword.emoji ? <Text className="text-[10px]">{keyword.emoji}</Text> : null}
                <Text className="text-grey-40 text-caption04">
                  {getPlaceReviewKeywordLabel(keyword.id)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <View className="relative mt-2">
        <Text
          className="leading-[20px] text-grey-80 text-body05"
          numberOfLines={isExpanded ? undefined : COLLAPSED_REVIEW_LINE_COUNT}
          onTextLayout={!isExpanded ? handleCollapsedTextLayout : undefined}
        >
          {review.content}
        </Text>
        {canToggleContent && !isExpanded ? (
          <Pressable
            onPress={() => setIsExpanded(true)}
            className="absolute bottom-0 right-0 bg-white pl-1"
            accessibilityRole="button"
            accessibilityLabel={t('review.expandAccessibilityLabel')}
          >
            <Text className="leading-[20px] text-grey-30 text-body05">
              {t('review.moreEllipsis')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {canToggleContent && isExpanded ? (
        <TouchableOpacity
          onPress={() => setIsExpanded(false)}
          className="mt-1 self-start"
          accessibilityRole="button"
          accessibilityLabel={t('review.collapseAccessibilityLabel')}
        >
          <Text className="text-grey-40 text-caption02">{t('review.collapse')}</Text>
        </TouchableOpacity>
      ) : null}

      {getPlaceReviewMediaItems(review).length > 0 ? (
        <NativeViewGestureHandler disallowInterruption>
          <ScrollView
            horizontal
            nestedScrollEnabled
            directionalLockEnabled
            showsHorizontalScrollIndicator={false}
            className="mt-3"
            contentContainerStyle={{ gap: 8 }}
          >
            {getPlaceReviewMediaItems(review).map((mediaItem, index) => (
              <Pressable
                key={`${mediaItem.id}-${index}`}
                onPress={() => onOpenMedia(index)}
                className="h-[76px] w-[76px] overflow-hidden rounded-[4px] border border-grey-10"
              >
                <MediaThumbnail mediaItem={mediaItem} />
              </Pressable>
            ))}
          </ScrollView>
        </NativeViewGestureHandler>
      ) : null}

      <View className="mt-2 flex-row items-center justify-between">
        <TouchableOpacity onPress={onToggleLike} className="flex-row items-center gap-1">
          <HeartIcon size={18} filled={review.liked} className="text-blue-20" />
          {review.likeCount > 0 ? (
            <Text className="text-grey-40 text-caption02">{review.likeCount}</Text>
          ) : null}
        </TouchableOpacity>
        <View className="flex-row items-center gap-1.5">
          {review.viewCount > 0 && (
            <Text className="text-grey-30 text-caption02">
              {t('review.viewCount', { count: review.viewCount })}
            </Text>
          )}
          <Text className="text-grey-30 text-caption02">{formatReviewDate(review.createdAt)}</Text>
        </View>
      </View>
    </View>
  );
}

function ReviewDropdownMenuItem({
  label,
  icon,
  destructive = false,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="h-11 w-full flex-row items-center gap-2.5 px-3.5 active:bg-grey-02"
    >
      <Icon as={icon} size={16} className={destructive ? 'text-error' : 'text-grey-60'} />
      <Text className={cn('text-body05', destructive ? 'text-error' : 'text-grey-80')}>
        {label}
      </Text>
    </Pressable>
  );
}

function MediaThumbnail({ mediaItem }: { mediaItem: PlaceReviewMediaItem }) {
  if (mediaItem.type === 'image') {
    return <Image source={{ uri: mediaItem.url }} className="h-full w-full" resizeMode="cover" />;
  }

  return <ReviewVideoThumbnail uri={mediaItem.url} thumbnailUrl={mediaItem.thumbnailUrl} />;
}

function isCurrentUserReview(
  review: PlaceReview,
  currentUserUuid?: string,
  fallbackNickname?: string
) {
  if (review.isMine) return true;
  if (review.authorUuid && currentUserUuid) return review.authorUuid === currentUserUuid;
  if (!currentUserUuid) return false;
  return Boolean(fallbackNickname && review.nickname === fallbackNickname);
}

function ReviewAvatar({ profileImageUrl }: { profileImageUrl: string | null }) {
  if (profileImageUrl) {
    return (
      <Image
        source={{ uri: profileImageUrl }}
        className="h-8 w-8 rounded-full bg-grey-10"
        resizeMode="cover"
      />
    );
  }

  return <View className="h-8 w-8 rounded-full bg-grey-10" />;
}

function resolveReviewNickname(nickname: string | null | undefined, fallbackNickname?: string) {
  const trimmedNickname = nickname?.trim();
  if (trimmedNickname && trimmedNickname !== '닉네임') return trimmedNickname; // i18n-ignore: 서버가 닉네임 대신 주는 기본값
  return fallbackNickname?.trim() || i18n.t('reviews:review.nicknameFallback');
}

function resolveReviewProfileImageUrl(
  profileImageUrl: string | null | undefined,
  fallbackProfileImageUrl?: string | null
) {
  return profileImageUrl ?? fallbackProfileImageUrl ?? null;
}

function formatReviewDate(value: string) {
  try {
    return format(parseISO(value), 'yy.MM.dd');
  } catch {
    return '';
  }
}
