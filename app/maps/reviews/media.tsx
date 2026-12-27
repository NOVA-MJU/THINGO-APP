import { HeartIcon, MoreVerticalIcon, XIcon } from '@/components/icons';
import { ReviewContentBottomSheet } from '@/components/maps/reviews/review-content-bottom-sheet';
import { ReviewMediaStoryIndicator } from '@/components/maps/reviews/review-media-story-indicator';
import {
  VideoMediaPlayer,
  type MediaOrientation,
} from '@/components/maps/reviews/video-media-player';
import { ZoomableMedia } from '@/components/maps/reviews/zoomable-media';
import { Text } from '@/components/ui/text';
import { isLoginRequiredError } from '@/api/client';
import { refreshMyPhotoSuggestions } from '@/hooks/use-visited-places';
import { markReviewsViewed } from '@/lib/maps/review-views';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/auth-context';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import OwnReviewActionsDialog from './_components/own-review-actions-dialog';
import { showAlert, showConfirm } from '@/lib/alert';
import i18n from '@/lib/i18n';
import { getShortWeekdayNames } from '@/lib/i18n/date-locale';
import {
  deletePlaceReview,
  getPlaceReview,
  getPlaceReviewMediaItems,
  getPlaceReviewMediaStrip,
  togglePlaceReviewLike,
  type PlaceReview,
  type PlaceReviewMediaStripItem,
  type PlaceReviewMediaItem,
} from '@/lib/maps/place-reviews';
import { format, parseISO } from 'date-fns';
import { router, useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';

const STORY_INDICATOR_TOP = 8;
const MEDIA_TOP_FROM_SAFE_AREA = 16;
const CLOSE_TOP_FROM_MEDIA = 16;
const SEEK_BOTTOM_FROM_SAFE_AREA = 24;
const REVIEW_BOTTOM_FROM_SEEK = 38;
const LIKE_BOTTOM_FROM_REVIEW = 72;
const MUTE_BOTTOM_FROM_LIKE = 66;
const CONTENT_SHEET_HEIGHT_RATIO = 0.6;
const CONTENT_SHEET_MEDIA_VERTICAL_GAP = 20;
const REVIEW_GRADIENT_HEIGHT_RATIO = 0.25;
const STORY_IMAGE_DURATION_MS = 5000;
const STORY_PROGRESS_TICK_MS = 50;
// 인스타그램 스토리와 같은 탭 영역: 화면 왼쪽 30%를 누르면 이전, 나머지(가운데·오른쪽)를 누르면 다음.
// 가운데를 눌렀을 때 아무 일도 없으면 눌렸는지 헷갈려서 가운데도 다음으로 넘긴다
const STORY_PREVIOUS_ZONE_RATIO = 0.3;
// 길게 눌러 멈추면 위·아래 글자와 버튼을 이 시간 동안 흐리게 감춘다 (사진만 보이게)
const STORY_CHROME_FADE_MS = 160;
type StoryMediaEntry = {
  mediaItem: PlaceReviewMediaItem;
  review: PlaceReview | null;
  reviewId?: string;
};

export default function PlaceReviewMediaScreen() {
  const { t } = useTranslation(['reviews', 'common']);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { user } = useAuth();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const queryClient = useQueryClient();
  const { imageUrl, reviewId, placeName, placeId, mediaIndex, mediaSource } = useLocalSearchParams<{
    imageUrl?: string | string[];
    reviewId?: string | string[];
    placeName?: string | string[];
    placeId?: string | string[];
    mediaIndex?: string | string[];
    mediaSource?: string | string[];
  }>();
  const resolvedImageUrl = Array.isArray(imageUrl) ? imageUrl[0] : imageUrl;
  const resolvedReviewId = Array.isArray(reviewId) ? reviewId[0] : reviewId;
  const resolvedPlaceName = Array.isArray(placeName) ? placeName[0] : placeName;
  const resolvedPlaceId = Number(Array.isArray(placeId) ? placeId[0] : placeId);
  const resolvedMediaIndex = Number(Array.isArray(mediaIndex) ? mediaIndex[0] : mediaIndex);
  const resolvedMediaSource = Array.isArray(mediaSource) ? mediaSource[0] : mediaSource;
  const isPlaceMediaSource = resolvedMediaSource === 'place-media';
  const [review, setReview] = React.useState<PlaceReview | null>(null);
  const [placeMediaItems, setPlaceMediaItems] = React.useState<PlaceReviewMediaStripItem[]>([]);
  const [reviewDetailsById, setReviewDetailsById] = React.useState<Record<string, PlaceReview>>({});
  const [activeIndex, setActiveIndex] = React.useState(
    Number.isFinite(resolvedMediaIndex) ? resolvedMediaIndex : 0
  );
  const [mediaWidth, setMediaWidth] = React.useState(0);
  const [reviewContentLineCount, setReviewContentLineCount] = React.useState(0);
  const [contentSheetOpen, setContentSheetOpen] = React.useState(false);
  const [contentSheetVisible, setContentSheetVisible] = React.useState(false);
  const [mediaOrientation, setMediaOrientation] = React.useState<MediaOrientation>('unknown');
  const [isStoryPaused, setIsStoryPaused] = React.useState(false);
  const [isZooming, setIsZooming] = React.useState(false);
  const [isMediaZoomed, setIsMediaZoomed] = React.useState(false);
  const [storyProgress, setStoryProgress] = React.useState(0);
  const contentSheetProgress = React.useRef(new Animated.Value(0)).current;
  // 길게 눌러 멈췄을 때 감추는 위·아래 글자와 버튼의 투명도
  const storyChromeOpacity = React.useRef(new Animated.Value(1)).current;
  // 첫 사진에서 왼쪽을 누르면 처음부터 다시 재생하려고 자동 넘김 타이머를 새로 시작시키는 값
  const [storyRestartCount, setStoryRestartCount] = React.useState(0);
  // 내 리뷰 ⋯ 수정·삭제 창 (열려 있는 동안 스토리를 멈춘다)
  const [isOwnReviewMenuOpen, setIsOwnReviewMenuOpen] = React.useState(false);
  const storyProgressAnimation = React.useRef(new Animated.Value(0)).current;
  const closeSheetTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeViewerTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const storyProgressRef = React.useRef(0);
  const suppressNextPressRef = React.useRef(false);

  React.useEffect(() => {
    if (!resolvedReviewId || isPlaceMediaSource) return;
    getPlaceReview(resolvedReviewId).then(setReview);
  }, [isPlaceMediaSource, resolvedReviewId]);

  React.useEffect(() => {
    if (!isPlaceMediaSource || !Number.isFinite(resolvedPlaceId)) return;
    getPlaceReviewMediaStrip(resolvedPlaceId).then(setPlaceMediaItems);
  }, [isPlaceMediaSource, resolvedPlaceId]);

  // 진입 경로별 리뷰 미디어 구성
  const mediaEntries = React.useMemo<StoryMediaEntry[]>(() => {
    if (isPlaceMediaSource) {
      return placeMediaItems.map((item) => ({
        mediaItem: item.mediaItem,
        review: reviewDetailsById[item.reviewId] ?? null,
        reviewId: item.reviewId,
      }));
    }

    if (review) {
      return getPlaceReviewMediaItems(review).map((mediaItem) => ({
        mediaItem,
        review,
        reviewId: review.id,
      }));
    }

    return resolvedImageUrl
      ? [
          {
            mediaItem: { id: 'place-image', url: resolvedImageUrl, type: 'image' },
            review: null,
            reviewId: resolvedReviewId,
          },
        ]
      : [];
  }, [
    isPlaceMediaSource,
    placeMediaItems,
    resolvedImageUrl,
    resolvedReviewId,
    review,
    reviewDetailsById,
  ]);

  const mediaItems = React.useMemo(
    () => mediaEntries.map((entry) => entry.mediaItem),
    [mediaEntries]
  );
  const activeMediaItem = mediaItems[activeIndex] ?? mediaItems[0] ?? null;
  const activeReview =
    mediaEntries[activeIndex]?.review ??
    (mediaEntries[activeIndex]?.reviewId
      ? reviewDetailsById[mediaEntries[activeIndex].reviewId]
      : null) ??
    mediaEntries[0]?.review ??
    review;
  const showIndicator = mediaItems.length > 1;
  const imageResizeMode =
    contentSheetVisible || mediaOrientation === 'landscape' ? 'contain' : 'cover';
  const shouldShowReviewGradient = Boolean(
    activeReview &&
    !contentSheetVisible &&
    shouldRenderReviewGradient(activeMediaItem, mediaOrientation)
  );
  const isStoryPlaybackPaused = isStoryPaused || isZooming || isMediaZoomed || isOwnReviewMenuOpen;
  const canAdvanceMedia = activeIndex < mediaItems.length - 1;
  const reviewNickname = resolveReviewNickname(activeReview?.nickname, user?.nickname);
  const reviewProfileImageUrl = resolveReviewProfileImageUrl(
    activeReview?.profileImageUrl,
    user?.profileImageUrl
  );
  const bottomInset = Math.max(insets.bottom, 18);
  const seekBottomOffset = bottomInset + SEEK_BOTTOM_FROM_SAFE_AREA;
  const reviewBottomOffset = seekBottomOffset + REVIEW_BOTTOM_FROM_SEEK;
  const likeBottomOffset = reviewBottomOffset + LIKE_BOTTOM_FROM_REVIEW;
  const muteBottomOffset = likeBottomOffset + MUTE_BOTTOM_FROM_LIKE;
  const mediaTopOffset = insets.top + MEDIA_TOP_FROM_SAFE_AREA;
  const mediaBottomOffset = seekBottomOffset + 2;
  const contentSheetHeight = windowHeight * CONTENT_SHEET_HEIGHT_RATIO;

  React.useEffect(() => {
    setReviewContentLineCount(0);
    handleCloseReviewContent();
  }, [activeReview?.id]);

  React.useEffect(() => {
    const activeReviewId = mediaEntries[activeIndex]?.reviewId;
    if (!activeReviewId || reviewDetailsById[activeReviewId]) return;

    let cancelled = false;
    getPlaceReview(activeReviewId).then((nextReview) => {
      if (cancelled || !nextReview) return;
      setReviewDetailsById((previous) => ({ ...previous, [nextReview.id]: nextReview }));
    });

    return () => {
      cancelled = true;
    };
  }, [activeIndex, mediaEntries, reviewDetailsById]);

  React.useEffect(() => {
    Animated.timing(contentSheetProgress, {
      toValue: contentSheetOpen ? 1 : 0,
      duration: 240,
      useNativeDriver: false,
    }).start();
  }, [contentSheetOpen, contentSheetProgress]);

  React.useEffect(() => {
    return () => {
      if (closeSheetTimerRef.current) clearTimeout(closeSheetTimerRef.current);
      if (closeViewerTimerRef.current) clearTimeout(closeViewerTimerRef.current);
    };
  }, []);

  // 상세 바텀시트 노출 시 미디어 영역 축소
  const animatedMediaBottomOffset = contentSheetProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [mediaBottomOffset, contentSheetHeight + CONTENT_SHEET_MEDIA_VERTICAL_GAP],
  });
  const animatedMediaTopOffset = contentSheetProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [mediaTopOffset, mediaTopOffset + CONTENT_SHEET_MEDIA_VERTICAL_GAP],
  });
  const mediaTopStyleOffset = contentSheetVisible ? animatedMediaTopOffset : mediaTopOffset;
  const mediaBottomStyleOffset = contentSheetVisible
    ? animatedMediaBottomOffset
    : mediaBottomOffset;

  // 스토리 진행률 애니메이션 반영
  React.useEffect(() => {
    setActiveIndex((previous) => {
      if (mediaItems.length === 0) return previous;
      return Math.min(previous, mediaItems.length - 1);
    });
  }, [mediaItems.length]);

  // 마지막 미디어 종료 시 화면 닫기
  React.useEffect(() => {
    storyProgressRef.current = storyProgress;
    Animated.timing(storyProgressAnimation, {
      toValue: Math.max(0, Math.min(1, storyProgress)),
      duration: STORY_PROGRESS_TICK_MS,
      useNativeDriver: false,
    }).start();
  }, [storyProgress, storyProgressAnimation]);

  React.useEffect(() => {
    storyProgressRef.current = 0;
    setStoryProgress(0);
    storyProgressAnimation.setValue(0);
    setIsZooming(false);
    setIsMediaZoomed(false);
    if (closeViewerTimerRef.current) {
      clearTimeout(closeViewerTimerRef.current);
      closeViewerTimerRef.current = null;
    }
  }, [activeMediaItem?.url, storyProgressAnimation]);

  React.useEffect(() => {
    if (
      !activeMediaItem ||
      canAdvanceMedia ||
      contentSheetVisible ||
      isStoryPlaybackPaused ||
      storyProgress < 0.999 ||
      closeViewerTimerRef.current
    ) {
      return;
    }

    closeViewerTimerRef.current = setTimeout(() => {
      closeViewerTimerRef.current = null;
      router.back();
    }, 120);

    return () => {
      if (closeViewerTimerRef.current) {
        clearTimeout(closeViewerTimerRef.current);
        closeViewerTimerRef.current = null;
      }
    };
  }, [activeMediaItem, canAdvanceMedia, contentSheetVisible, isStoryPlaybackPaused, storyProgress]);

  React.useEffect(() => {
    setMediaOrientation('unknown');
    if (!activeMediaItem || activeMediaItem.type !== 'image') return;

    Image.getSize(
      activeMediaItem.url,
      (width, height) => setMediaOrientation(getMediaOrientation(width, height)),
      () => setMediaOrientation('unknown')
    );
  }, [activeMediaItem]);

  // 좌우 제스처로 이전/다음 미디어 이동
  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (contentSheetVisible || isMediaZoomed) return false;

          const horizontalMove =
            mediaItems.length > 1 &&
            Math.abs(gestureState.dx) > 18 &&
            Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
          const verticalMove =
            Math.abs(gestureState.dy) > 18 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx);

          return horizontalMove || verticalMove;
        },
        onPanResponderRelease: (_, gestureState) => {
          if (
            mediaItems.length > 1 &&
            Math.abs(gestureState.dx) > 70 &&
            Math.abs(gestureState.dx) > Math.abs(gestureState.dy)
          ) {
            setActiveIndex((previous) => {
              if (gestureState.dx > 0) return Math.max(0, previous - 1);
              return Math.min(mediaItems.length - 1, previous + 1);
            });
            return;
          }

          if (gestureState.dy > 70) router.back();
        },
      }),
    [contentSheetVisible, isMediaZoomed, mediaItems.length]
  );

  const moveToPrevious = React.useCallback(() => {
    setActiveIndex((previous) => Math.max(0, previous - 1));
  }, []);

  const moveToNext = React.useCallback(() => {
    setActiveIndex((previous) => Math.min(mediaItems.length - 1, previous + 1));
  }, [mediaItems.length]);

  const handleVideoProgress = React.useCallback(
    (progress: number) => {
      if (contentSheetVisible || isStoryPlaybackPaused) return;
      setStoryProgress(progress);
    },
    [contentSheetVisible, isStoryPlaybackPaused]
  );

  const handleVideoEnd = React.useCallback(() => {
    if (contentSheetVisible || isStoryPlaybackPaused) return;

    if (canAdvanceMedia) {
      moveToNext();
      return;
    }

    setStoryProgress(1);
    router.back();
  }, [canAdvanceMedia, contentSheetVisible, isStoryPlaybackPaused, moveToNext]);

  const fadeStoryChrome = React.useCallback(
    (toValue: number) => {
      Animated.timing(storyChromeOpacity, {
        toValue,
        duration: STORY_CHROME_FADE_MS,
        useNativeDriver: true,
      }).start();
    },
    [storyChromeOpacity]
  );

  const handleStoryLongPress = React.useCallback(() => {
    suppressNextPressRef.current = true;
    setIsStoryPaused(true);
    fadeStoryChrome(0);
  }, [fadeStoryChrome]);

  const handleStoryPressOut = React.useCallback(() => {
    setIsStoryPaused(false);
    fadeStoryChrome(1);
    setTimeout(() => {
      suppressNextPressRef.current = false;
    }, 0);
  }, [fadeStoryChrome]);

  // 첫 사진에서 왼쪽을 누르면 인스타그램처럼 그 사진을 처음부터 다시 보여준다
  const restartCurrentStory = React.useCallback(() => {
    storyProgressRef.current = 0;
    setStoryProgress(0);
    setStoryRestartCount((count) => count + 1);
  }, []);

  const handleMediaPress = React.useCallback(
    (event: GestureResponderEvent) => {
      if (suppressNextPressRef.current) return;
      if (isMediaZoomed) return;

      const isPreviousZone =
        mediaWidth > 0 && event.nativeEvent.locationX < mediaWidth * STORY_PREVIOUS_ZONE_RATIO;
      if (isPreviousZone) {
        if (activeIndex === 0) restartCurrentStory();
        else moveToPrevious();
        return;
      }
      // 마지막 사진에서 다음을 누르면 인스타그램처럼 스토리를 닫는다
      if (canAdvanceMedia) moveToNext();
      else router.back();
    },
    [
      activeIndex,
      canAdvanceMedia,
      isMediaZoomed,
      mediaWidth,
      moveToNext,
      moveToPrevious,
      restartCurrentStory,
    ]
  );

  // 이미지 미디어 자동 진행
  React.useEffect(() => {
    if (
      !activeMediaItem ||
      activeMediaItem.type !== 'image' ||
      contentSheetVisible ||
      isStoryPlaybackPaused
    ) {
      return;
    }

    const initialProgress = Math.max(0, Math.min(1, storyProgressRef.current));
    const startedAt = Date.now() - initialProgress * STORY_IMAGE_DURATION_MS;
    const intervalId = setInterval(() => {
      const nextProgress = Math.min(1, (Date.now() - startedAt) / STORY_IMAGE_DURATION_MS);
      setStoryProgress(nextProgress);

      if (nextProgress < 1) return;
      clearInterval(intervalId);

      if (canAdvanceMedia) {
        moveToNext();
        return;
      }

      router.back();
    }, STORY_PROGRESS_TICK_MS);

    return () => clearInterval(intervalId);
  }, [
    activeMediaItem,
    canAdvanceMedia,
    contentSheetVisible,
    isStoryPlaybackPaused,
    moveToNext,
    storyRestartCount,
  ]);

  async function handleToggleLike() {
    if (!activeReview) return;
    if (!user) {
      showLoginRequiredModal();
      return;
    }

    try {
      const nextReview = await togglePlaceReviewLike(activeReview.id);
      if (!nextReview) return;

      setReview((previous) => (previous?.id === nextReview.id ? nextReview : previous));
      setReviewDetailsById((previous) => ({ ...previous, [nextReview.id]: nextReview }));
    } catch (error) {
      if (isLoginRequiredError(error)) showLoginRequiredModal();
      else showAlert(t('alerts.likeFailed'), t('common:errors.tryAgainLater'));
    }
  }

  // 내 리뷰 수정: 리뷰 쓰기 화면을 수정 모드로 연다 (장소 상세의 수정하기와 같은 경로).
  // 스토리를 쓰기 화면으로 바꿔 끼워서, 저장 후 돌아가면 고친 리뷰를 다시 불러오는 장소 상세로 간다
  function handleEditOwnReview() {
    if (!activeReview) return;
    setIsOwnReviewMenuOpen(false);
    router.replace({
      pathname: '/maps/reviews/write',
      params: {
        reviewId: activeReview.id,
        placeId: String(activeReview.placeId),
        placeName: activeReview.placeName,
      },
    });
  }

  // 내 리뷰 삭제: 한 번 더 묻고 지운 뒤 스토리를 닫는다 (돌아간 장소 화면이 리뷰를 다시 불러온다)
  function handleDeleteOwnReview() {
    if (!activeReview) return;
    setIsOwnReviewMenuOpen(false);
    showConfirm(
      t('media.deleteConfirmTitle'),
      t('media.deleteConfirmDescription'),
      () => {
        deletePlaceReview(activeReview.id)
          .then(() => {
            // 지운 리뷰에 올렸던 내 사진을 다시 "여기서 찍은 내 사진"으로 보여준다
            refreshMyPhotoSuggestions(queryClient);
            router.back();
          })
          .catch((error) => {
            if (isLoginRequiredError(error)) showLoginRequiredModal();
            else showAlert(t('alerts.deleteFailed'), t('common:errors.tryAgainLater'));
          });
      },
      undefined,
      { confirmText: t('common:actions.deleteAction') }
    );
  }

  function handleOpenReviewContent() {
    if (!activeReview) return;
    if (closeSheetTimerRef.current) clearTimeout(closeSheetTimerRef.current);
    setContentSheetVisible(true);
    setContentSheetOpen(true);
  }

  function handleCloseReviewContent() {
    setContentSheetOpen(false);
    closeSheetTimerRef.current = setTimeout(() => {
      setContentSheetVisible(false);
    }, 240);
  }

  // 실제로 두 줄을 넘을 때만 "더보기"를 띄운다 (글자 수로 짐작하면 두 줄에 다 들어가는 글에도 더보기가 붙는다)
  const canOpenReviewContent = Boolean(activeReview) && reviewContentLineCount > 2;
  // 스토리로 본 리뷰도 조회수를 센다 (앱 실행 동안 리뷰마다 한 번, lib/maps/review-views.ts)
  React.useEffect(() => {
    if (activeReview) markReviewsViewed([activeReview.id]);
  }, [activeReview]);
  const isOwnReview = Boolean(
    activeReview && (activeReview.isMine || (user?.uuid && activeReview.authorUuid === user.uuid))
  );

  return (
    <View className="flex-1 bg-black" {...panResponder.panHandlers}>
      <View className="absolute inset-0">
        {activeMediaItem ? (
          activeMediaItem.type === 'video' ? (
            <VideoMediaPlayer
              key={activeMediaItem.url}
              mediaItem={activeMediaItem}
              isContentSheetOpen={contentSheetVisible}
              isStoryPaused={isStoryPlaybackPaused}
              mediaTopOffset={mediaTopStyleOffset}
              mediaBottomOffset={mediaBottomStyleOffset}
              muteBottomOffset={muteBottomOffset - mediaBottomOffset}
              onOrientationChange={setMediaOrientation}
              onProgress={handleVideoProgress}
              onEnd={handleVideoEnd}
              onPress={(event) => handleMediaPress(event)}
              onStoryLongPress={handleStoryLongPress}
              onStoryPressOut={handleStoryPressOut}
              onZoomActiveChange={setIsZooming}
              onZoomedChange={setIsMediaZoomed}
              onLayout={(event) => setMediaWidth(event.nativeEvent.layout.width)}
            />
          ) : (
            <Animated.View
              style={[
                styles.mediaContainer,
                { bottom: mediaBottomStyleOffset, top: mediaTopStyleOffset },
              ]}
              onLayout={(event) => setMediaWidth(event.nativeEvent.layout.width)}
            >
              <ZoomableMedia
                resetKey={activeMediaItem.url}
                doubleTapToZoom={false}
                onZoomActiveChange={setIsZooming}
                onZoomedChange={setIsMediaZoomed}
                overlay={
                  <Pressable
                    className="absolute inset-0"
                    onPress={(event) => handleMediaPress(event)}
                    onLongPress={handleStoryLongPress}
                    onPressOut={handleStoryPressOut}
                    delayLongPress={180}
                  />
                }
              >
                <Image
                  source={{ uri: activeMediaItem.url }}
                  onLoad={(event) => {
                    const { width, height } = event.nativeEvent.source;
                    setMediaOrientation(getMediaOrientation(width, height));
                  }}
                  resizeMode={imageResizeMode}
                  style={styles.mediaImage}
                />
              </ZoomableMedia>
            </Animated.View>
          )
        ) : (
          <View className="h-full w-full items-center justify-center bg-grey-40">
            <Text className="text-white text-body05">{t('media.noImage')}</Text>
          </View>
        )}
      </View>

      {/* 길게 눌러 멈추면 아래 위·아래 글자와 버튼을 감춘다 (인스타그램 스토리처럼 사진만 남긴다) */}
      <Animated.View
        pointerEvents="box-none"
        style={[StyleSheet.absoluteFill, { opacity: storyChromeOpacity }]}
      >
        <View pointerEvents="none" style={styles.bottomScrim} />
        {shouldShowReviewGradient ? <ReviewBottomGradient /> : null}

        <ReviewMediaStoryIndicator
          visible={showIndicator && !contentSheetVisible}
          items={mediaItems}
          activeIndex={activeIndex}
          progress={storyProgressAnimation}
          topOffset={insets.top + STORY_INDICATOR_TOP}
        />

        <Pressable
          onPress={() => router.back()}
          className="absolute right-5 z-30 h-8 w-8 items-center justify-center"
          style={{ top: mediaTopOffset + CLOSE_TOP_FROM_MEDIA }}
          hitSlop={8}
        >
          <XIcon size={24} className="text-white" />
        </Pressable>

        {activeReview ? (
          <View
            pointerEvents="box-none"
            className="absolute left-5 right-5 z-20"
            style={{ bottom: reviewBottomOffset }}
          >
            <View className="min-w-0">
              {/* 오른쪽 하트 버튼이 이 줄 높이에 있어서 이름 줄만 오른쪽을 비운다. 아래 글은 오른쪽 끝까지 쓴다 */}
              <View className="flex-row items-center gap-2 pr-14">
                <ReviewAvatar profileImageUrl={reviewProfileImageUrl} />
                <Text className="shrink text-white text-body04" numberOfLines={1}>
                  {reviewNickname}
                </Text>
                {isOwnReview && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('media.ownReviewActionsAccessibilityLabel')}
                    hitSlop={10}
                    onPress={() => setIsOwnReviewMenuOpen(true)}
                    className="h-8 w-8 items-center justify-center rounded-full active:bg-white/20"
                  >
                    <MoreVerticalIcon size={20} className="text-white" />
                  </Pressable>
                )}
              </View>
              <Text className="mt-5 text-grey-20 text-caption02">
                {formatReviewDate(activeReview.createdAt)}
                {activeReview.viewCount > 0
                  ? ` · ${t('review.viewCount', { count: activeReview.viewCount })}`
                  : ''}
              </Text>
              <ReviewContentPreview
                content={activeReview.content}
                canOpen={canOpenReviewContent}
                onOpen={handleOpenReviewContent}
                onLineCountChange={setReviewContentLineCount}
              />
            </View>
          </View>
        ) : null}

        {activeReview ? (
          <Pressable
            onPress={handleToggleLike}
            className="absolute right-5 z-30 h-[50px] w-8 items-center"
            style={{ bottom: likeBottomOffset }}
            hitSlop={8}
          >
            <HeartIcon size={35} filled={Boolean(activeReview.liked)} className="text-white" />
            <View className="h-[16px] items-center justify-center">
              {(activeReview.likeCount ?? 0) > 0 ? (
                <Text className="leading-[16px] text-white text-caption02">
                  {activeReview.likeCount}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ) : null}

        {!activeReview && resolvedPlaceName ? (
          <View className="absolute left-5 right-5 z-20" style={{ bottom: reviewBottomOffset }}>
            <Text className="leading-[21px] text-white text-body04" numberOfLines={2}>
              {t('media.placePhotoCaption', { placeName: resolvedPlaceName })}
            </Text>
          </View>
        ) : null}
      </Animated.View>

      <OwnReviewActionsDialog
        open={isOwnReviewMenuOpen}
        onOpenChange={setIsOwnReviewMenuOpen}
        onEdit={handleEditOwnReview}
        onDelete={handleDeleteOwnReview}
      />

      {activeReview ? (
        <ReviewContentBottomSheet
          review={activeReview}
          visible={contentSheetVisible}
          progress={contentSheetProgress}
          sheetHeight={contentSheetHeight}
          nickname={reviewNickname}
          profileImageUrl={reviewProfileImageUrl}
          onClose={handleCloseReviewContent}
          onToggleLike={handleToggleLike}
        />
      ) : null}
    </View>
  );
}

function ReviewContentPreview({
  content,
  canOpen,
  onOpen,
  onLineCountChange,
}: {
  content: string;
  canOpen: boolean;
  onOpen: () => void;
  onLineCountChange: (lineCount: number) => void;
}) {
  const { t } = useTranslation(['reviews', 'common']);
  const [measuredLines, setMeasuredLines] = React.useState<string[]>([]);
  const shouldShowMore = canOpen && measuredLines.length > 2;
  const firstLine = measuredLines[0]?.trimEnd() ?? content;
  const secondLine = createSecondLinePreview(measuredLines[1] ?? '');

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={t('media.openContentAccessibilityLabel')}
      className="relative mt-1"
    >
      <Text
        className="absolute leading-[21px] opacity-0 text-body04"
        onTextLayout={(event) => {
          const lines = event.nativeEvent.lines.map((line) => line.text);
          setMeasuredLines(lines);
          onLineCountChange(lines.length);
        }}
      >
        {content}
      </Text>

      {shouldShowMore && measuredLines.length >= 2 ? (
        <View>
          <Text className="leading-[21px] text-white text-body04" numberOfLines={1}>
            {firstLine}
          </Text>
          <View className="flex-row items-center">
            <Text
              className="min-w-0 flex-1 leading-[21px] text-white text-body04"
              numberOfLines={1}
              ellipsizeMode="clip"
            >
              {secondLine}
            </Text>
            <Text className="leading-[18px] text-grey-20 text-caption02">
              {` ${t('review.moreEllipsis')}`}
            </Text>
          </View>
        </View>
      ) : (
        <Text className="leading-[21px] text-white text-body04" numberOfLines={2}>
          {content}
        </Text>
      )}
    </Pressable>
  );
}

function createSecondLinePreview(line: string) {
  return line.trimEnd();
}

function shouldRenderReviewGradient(
  mediaItem: PlaceReviewMediaItem | null,
  orientation: MediaOrientation
) {
  if (!mediaItem) return false;
  if (mediaItem.type === 'image') return orientation === 'portrait';

  // 네이티브 영상 회전 메타데이터 보정
  if (Platform.OS !== 'web') return true;

  return orientation === 'portrait';
}

function getMediaOrientation(width: number, height: number): MediaOrientation {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'unknown';
  }

  return height > width ? 'portrait' : 'landscape';
}

function ReviewBottomGradient() {
  return (
    <View pointerEvents="none" style={styles.reviewGradient}>
      <Svg height="100%" width="100%">
        <Defs>
          <SvgLinearGradient id="review-bottom-gradient" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.4" />
          </SvgLinearGradient>
        </Defs>
        <Rect fill="url(#review-bottom-gradient)" height="100%" width="100%" x="0" y="0" />
      </Svg>
    </View>
  );
}

function ReviewAvatar({ profileImageUrl }: { profileImageUrl: string | null }) {
  if (profileImageUrl) {
    return (
      <Image
        source={{ uri: profileImageUrl }}
        className="h-7 w-7 rounded-full bg-grey-10"
        resizeMode="cover"
      />
    );
  }

  return <View className="h-7 w-7 rounded-full bg-grey-10" />;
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
    const date = parseISO(value);
    return `${format(date, 'yyyy.MM.dd')} (${getShortWeekdayNames()[date.getDay()]})`;
  } catch {
    return '';
  }
}

const styles = StyleSheet.create({
  mediaContainer: {
    zIndex: 12,
    elevation: 12,
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    right: 0,
  },
  mediaImage: {
    height: '100%',
    width: '100%',
  },
  bottomScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
  },
  reviewGradient: {
    bottom: 0,
    elevation: 13,
    height: `${REVIEW_GRADIENT_HEIGHT_RATIO * 100}%`,
    left: 0,
    position: 'absolute',
    right: 0,
    zIndex: 13,
  },
});
