import {
  createPlaceReview,
  getPlaceReview,
  getPlaceReviewKeywordCatalog,
  getPlaceReviewKeywordLabel,
  getPlaceReviewMediaItems,
  PLACE_REVIEW_KEYWORDS,
  type PlaceReviewMediaItem,
  type PlaceReviewKeyword,
  updatePlaceReview,
} from '@/lib/maps/place-reviews';
import { ReviewVideoThumbnail } from '@/components/maps/review-video-thumbnail';
import PlacePhotoSuggestions from './_components/place-photo-suggestions';
import { refreshMyPhotoSuggestions } from '@/hooks/use-visited-places';
import { markPlaceReviewed } from '@/lib/maps/reviewed-places';
import { rememberReviewPhotos } from '@/lib/maps/uploaded-review-photos';
import { useQueryClient } from '@tanstack/react-query';
import { useMediaUpload } from '@/hooks/useImageUpload';
import { ArrowLeftIcon, InfoOutlineIcon, PlusIcon, XIcon } from '@/components/icons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Text } from '@/components/ui/text';
import { isLoginRequiredError } from '@/api/client';
import { useAuth } from '@/context/auth-context';
import { useLoginRequiredModal } from '@/context/login-required-modal-context';
import { showAlert } from '@/lib/alert';
import i18n from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { router, useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  type KeyboardEvent,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const MAX_REVIEW_LENGTH = 400;
const MAX_MEDIA_COUNT = 10;
const REVIEW_INPUT_SCROLL_DELAY_MS = 80;
const MIN_REVIEW_FIELD_HEIGHT = 120;
const MIN_REVIEW_TEXT_INPUT_HEIGHT = 72;
const REVIEW_FIELD_EXTRA_HEIGHT = 48;
const KEYWORD_GROUP_LABEL_KEYS = {
  food: 'write.keywordGroups.food',
  mood: 'write.keywordGroups.mood',
  etc: 'write.keywordGroups.etc',
} as const;
const FOOD_CATEGORY_CODES = new Set([
  'daedong',
  'cafeteria',
  'restaurant',
  'cafe',
  'truck',
  'convenience-store',
  'korean',
  'chinese',
  'japanese',
  'western',
]);
const FNB_ONLY_KEYWORD_IDS = new Set(['adult']);
const KEYWORD_GROUP_ROWS: Record<keyof typeof KEYWORD_GROUP_LABEL_KEYS, number[]> = {
  food: [4, 2],
  mood: [4, 2],
  etc: [4, 2],
};
const CHIP_SHADOW_STYLE = Platform.select({
  web: { boxShadow: '0px 1px 2px rgba(23, 23, 27, 0.1)' },
  default: {
    shadowColor: '#17171B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
});
const KEYWORD_CARD_BORDER_STYLE = { borderWidth: 0.6 };
const SUBMIT_BUTTON_LABEL_KEYS = {
  create: { idle: 'write.submit', pending: 'write.submitting' },
  edit: { idle: 'write.edit', pending: 'write.editing' },
} as const;

export default function PlaceReviewWriteScreen() {
  const { t } = useTranslation(['reviews', 'common']);
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showLoginRequiredModal } = useLoginRequiredModal();
  const scrollViewRef = React.useRef<ScrollView>(null);
  const reviewInputFocusedRef = React.useRef(false);
  const { placeId, placeName, categoryCode, reviewId, latitude, longitude, photoIds } =
    useLocalSearchParams<{
      placeId?: string | string[];
      placeName?: string | string[];
      categoryCode?: string | string[];
      reviewId?: string | string[];
      latitude?: string | string[];
      longitude?: string | string[];
      photoIds?: string | string[];
    }>();
  const numericPlaceId = Number(Array.isArray(placeId) ? placeId[0] : placeId);
  const resolvedPlaceName = Array.isArray(placeName) ? placeName[0] : placeName;
  const resolvedCategoryCode = Array.isArray(categoryCode) ? categoryCode[0] : categoryCode;
  const resolvedReviewId = Array.isArray(reviewId) ? reviewId[0] : reviewId;
  const isEditMode = Boolean(resolvedReviewId);
  // 장소 좌표가 있어야 "여기서 찍은 사진"을 찾을 수 있다
  const placePoint = React.useMemo(() => {
    const lat = Number(Array.isArray(latitude) ? latitude[0] : latitude);
    const lng = Number(Array.isArray(longitude) ? longitude[0] : longitude);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null;
  }, [latitude, longitude]);
  // 장소 상세에서 골라 온 내 사진 (사진첩 id, 쉼표로 구분)
  const initialPhotoIds = React.useMemo(() => {
    const raw = Array.isArray(photoIds) ? photoIds.join(',') : photoIds;
    return raw ? raw.split(',').filter(Boolean) : undefined;
  }, [photoIds]);
  const fallbackVisibleKeywords = React.useMemo(
    () => getVisibleReviewKeywords(resolvedCategoryCode),
    [resolvedCategoryCode]
  );
  const [catalogKeywords, setCatalogKeywords] = React.useState<PlaceReviewKeyword[] | null>(null);
  const visibleKeywords = catalogKeywords ?? fallbackVisibleKeywords;
  const visibleKeywordIds = React.useMemo(
    () => new Set(visibleKeywords.map((keyword) => keyword.id)),
    [visibleKeywords]
  );
  const [selectedKeywordIds, setSelectedKeywordIds] = React.useState<string[]>([]);
  const [mediaItems, setMediaItems] = React.useState<PlaceReviewMediaItem[]>([]);
  const [content, setContent] = React.useState('');
  const [reviewInputContentHeight, setReviewInputContentHeight] = React.useState(
    MIN_REVIEW_TEXT_INPUT_HEIGHT
  );
  const [keyboardHeight, setKeyboardHeight] = React.useState(0);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSuggestionUploading, setIsSuggestionUploading] = React.useState(false);
  const [exitDialogOpen, setExitDialogOpen] = React.useState(false);
  const {
    isLoading: isUploading,
    error: uploadError,
    pickAndUpload,
  } = useMediaUpload('REVIEW_MEDIA');

  const isDirty =
    selectedKeywordIds.length > 0 || mediaItems.length > 0 || content.trim().length > 0;
  const canSubmit =
    selectedKeywordIds.length > 0 &&
    content.trim().length > 0 &&
    !isSubmitting &&
    !isUploading &&
    !isSuggestionUploading;
  const reviewFieldHeight = Math.max(
    MIN_REVIEW_FIELD_HEIGHT,
    reviewInputContentHeight + REVIEW_FIELD_EXTRA_HEIGHT
  );
  const scrollBottomPadding = insets.bottom + 1 + (keyboardHeight > 0 ? keyboardHeight + 1 : 0);
  const scrollToReviewInput = React.useCallback(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, REVIEW_INPUT_SCROLL_DELAY_MS);
  }, []);

  React.useEffect(() => {
    setSelectedKeywordIds((previous) => previous.filter((id) => visibleKeywordIds.has(id)));
  }, [visibleKeywordIds]);

  React.useEffect(() => {
    if (!Number.isFinite(numericPlaceId)) return;

    let cancelled = false;
    getPlaceReviewKeywordCatalog(numericPlaceId)
      .then((keywords) => {
        if (!cancelled) setCatalogKeywords(keywords);
      })
      .catch(() => {
        if (!cancelled) setCatalogKeywords(null);
      });

    return () => {
      cancelled = true;
    };
  }, [numericPlaceId]);

  React.useEffect(() => {
    if (!resolvedReviewId) return;

    let cancelled = false;
    getPlaceReview(resolvedReviewId).then((review) => {
      if (cancelled || !review) return;
      setSelectedKeywordIds(review.keywordIds);
      setMediaItems(getPlaceReviewMediaItems(review));
      setContent(review.content);
    });

    return () => {
      cancelled = true;
    };
  }, [resolvedReviewId]);

  const handleReviewInputFocus = React.useCallback(() => {
    reviewInputFocusedRef.current = true;
    scrollToReviewInput();
  }, [scrollToReviewInput]);

  const handleReviewInputBlur = React.useCallback(() => {
    reviewInputFocusedRef.current = false;
  }, []);

  React.useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSubscription = Keyboard.addListener(showEvent, (event: KeyboardEvent) => {
      setKeyboardHeight(event.endCoordinates.height);
      if (reviewInputFocusedRef.current) scrollToReviewInput();
    });
    const hideSubscription = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [scrollToReviewInput]);

  function handleBackPress() {
    if (isSubmitting) return;
    if (!isDirty) {
      router.back();
      return;
    }
    Keyboard.dismiss();
    setExitDialogOpen(true);
  }

  async function handleMediaAdd() {
    if (mediaItems.length >= MAX_MEDIA_COUNT || isUploading) return;
    const uploadedMedia = await pickAndUpload();
    if (uploadedMedia) {
      setMediaItems((previous) =>
        [
          ...previous,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            url: uploadedMedia.url,
            type: uploadedMedia.type,
            thumbnailUrl: uploadedMedia.thumbnailUrl ?? null,
            libraryPhotoId: uploadedMedia.libraryPhotoId ?? null,
          },
        ].slice(0, MAX_MEDIA_COUNT)
      );
    }
  }

  async function handleSubmit() {
    if (!canSubmit || !Number.isFinite(numericPlaceId) || !resolvedPlaceName) return;
    // 로그인이 풀린 채 이 화면에 있을 수 있다 (쓰는 도중 토큰 만료 등). 등록 실패 대신 로그인 안내를 띄운다
    if (!user) {
      showLoginRequiredModal();
      return;
    }

    setIsSubmitting(true);
    try {
      let savedReviewId = resolvedReviewId;
      if (resolvedReviewId) {
        await updatePlaceReview(resolvedReviewId, {
          content: content.trim(),
          imageUrls: getImageUrlsFromMediaItems(mediaItems),
          mediaItems,
          keywordIds: selectedKeywordIds,
        });
      } else {
        const createdReview = await createPlaceReview({
          placeId: numericPlaceId,
          placeName: resolvedPlaceName,
          authorUuid: user?.uuid ?? null,
          // 화면은 빈 닉네임을 지금 언어의 "닉네임"으로 채운다 (서버로는 보내지 않는다)
          nickname: user?.nickname?.trim() || '',
          profileImageUrl: user?.profileImageUrl ?? null,
          content: content.trim(),
          imageUrls: getImageUrlsFromMediaItems(mediaItems),
          mediaItems,
          keywordIds: selectedKeywordIds,
        });
        savedReviewId = createdReview.id;
        // 이 기기에서 리뷰를 쓴 가게. 다녀온 곳 핀이 이 가게의 예전 리뷰 사진을 사진첩과 비교할 때 쓴다
        await markPlaceReviewed(numericPlaceId).catch(() => undefined);
      }
      // 리뷰에 올린 내 사진은 "여기서 찍은 내 사진"과 다녀온 곳 핀에서 뺀다 (이미 올린 사진을 다시 권하지 않게).
      // 리뷰별로 기억해서 고칠 때 뺀 사진은 다시 나온다. 기억하지 못해도 리뷰는 이미 올라갔으니 실패는 넘어간다
      if (savedReviewId) {
        await rememberReviewPhotos(savedReviewId, numericPlaceId, mediaItems).catch(
          () => undefined
        );
      }
      refreshMyPhotoSuggestions(queryClient);
      router.back();
    } catch (error) {
      if (isLoginRequiredError(error)) {
        showLoginRequiredModal();
        return;
      }
      const errorMessage = getReviewSubmitErrorMessage(error);
      if (errorMessage)
        showAlert(isEditMode ? t('write.editFailed') : t('write.submitFailed'), errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  function toggleKeyword(keywordId: string) {
    setSelectedKeywordIds((previous) => {
      if (previous.includes(keywordId)) return previous.filter((id) => id !== keywordId);
      if (keywordId === 'none') return ['none'];
      if (previous.includes('none')) return [keywordId];
      if (previous.length >= 5) return previous;
      return [...previous, keywordId];
    });
  }

  return (
    <View className="flex-1 bg-grey-02" style={{ paddingTop: insets.top }}>
      <View className="h-[56px] flex-row items-center border-b border-grey-10 bg-white px-4">
        <Pressable onPress={handleBackPress} hitSlop={8}>
          <ArrowLeftIcon size={22} className="text-grey-40" />
        </Pressable>
        <Text className="flex-1 text-center text-black text-body02" numberOfLines={1}>
          {resolvedPlaceName ?? t('write.placeNameFallback')}
        </Text>
        <Pressable onPress={handleBackPress} hitSlop={8}>
          <XIcon size={18} className="text-grey-30" />
        </Pressable>
      </View>

      <View className="flex-1">
        <ScrollView
          ref={scrollViewRef}
          className="flex-1"
          contentContainerStyle={{ paddingBottom: scrollBottomPadding }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="py-5">
            <View className="px-4">
              <Text className="text-black text-title03">
                {t('write.keywordTitle')} <Text className="text-error text-body02">*</Text>
              </Text>
              <Text className="mt-0.5 text-grey-60 text-caption02">
                {t('write.keywordDescription')}
              </Text>
            </View>

            <View
              className="mx-4 mt-2 rounded-[12px] border-grey-02 bg-white px-[10px] py-4"
              style={KEYWORD_CARD_BORDER_STYLE}
            >
              <View style={{ gap: 18 }}>
                {(['food', 'mood', 'etc'] as const).map((group) => (
                  <KeywordGroup
                    key={group}
                    group={group}
                    keywords={visibleKeywords.filter((keyword) => keyword.group === group)}
                    selectedKeywordIds={selectedKeywordIds}
                    onToggleKeyword={toggleKeyword}
                  />
                ))}
              </View>
            </View>

            <View className="mt-6" style={{ gap: 8 }}>
              <View>
                <View className="flex-row items-center gap-1 px-4 pr-[14px]">
                  <Text className="text-black text-title03">{t('write.mediaTitle')}</Text>
                  <Text className="text-grey-80 text-body06">{t('write.optional')}</Text>
                </View>
                <View className="flex-row items-center gap-1 px-4">
                  <View className="h-6 w-6 items-center justify-center opacity-80">
                    <InfoOutlineIcon size={14} className="text-grey-30" />
                  </View>
                  <Text className="flex-1 text-grey-60 text-caption02">
                    {t('write.mediaGuide')}
                  </Text>
                </View>
                {/* 수정할 때 올렸던 사진 중 일부만 빼고 싶다는 요청이 많아, 빼는 방법을 바로 알려준다 */}
                {isEditMode && mediaItems.length > 0 && (
                  <Text className="px-4 text-blue-35 text-caption02">
                    {t('write.removeMediaGuide')}
                  </Text>
                )}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingLeft: 16 }}
              >
                <Pressable
                  onPress={handleMediaAdd}
                  disabled={isUploading || mediaItems.length >= MAX_MEDIA_COUNT}
                  className="h-[90px] w-[90px] items-center justify-center rounded-[4px] border border-grey-20 bg-grey-02 pt-2"
                  style={{ gap: 4 }}
                >
                  {isUploading ? (
                    <ActivityIndicator size="small" />
                  ) : (
                    <>
                      <PlusIcon size={24} className="text-grey-40" />
                      <Text className="text-grey-40 text-caption02">
                        {mediaItems.length}/{MAX_MEDIA_COUNT}
                      </Text>
                    </>
                  )}
                </Pressable>
                {mediaItems.map((item, index) => (
                  <View
                    key={`${item.id}-${index}`}
                    className="relative h-[90px] w-[90px] overflow-hidden rounded-[4px] border border-grey-10 bg-white"
                  >
                    {item.type === 'image' ? (
                      <Image
                        source={{ uri: item.url }}
                        className="h-full w-full"
                        resizeMode="cover"
                      />
                    ) : (
                      <ReviewVideoThumbnail uri={item.url} thumbnailUrl={item.thumbnailUrl} />
                    )}
                    {/* 손가락으로 누르기 쉽게 28px 버튼 + 주변 8px까지 눌리게 하고, 사진 위에서도 보이게 어둡게 깐다 */}
                    <Pressable
                      onPress={() =>
                        setMediaItems((previous) => previous.filter((_, i) => i !== index))
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={t('write.removeMediaAccessibilityLabel', {
                        position: index + 1,
                      })}
                      className="absolute right-1 top-1 h-7 w-7 items-center justify-center rounded-full bg-black/60 active:bg-black/80"
                    >
                      <XIcon size={14} className="text-white" />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
              {uploadError ? (
                <Text className="px-4 text-error text-caption02">{uploadError}</Text>
              ) : null}
              {placePoint && resolvedPlaceName && Number.isFinite(numericPlaceId) && (
                <PlacePhotoSuggestions
                  placeId={numericPlaceId}
                  placeName={resolvedPlaceName}
                  place={placePoint}
                  mediaItems={mediaItems}
                  maxCount={MAX_MEDIA_COUNT}
                  initialPhotoIds={initialPhotoIds}
                  onAdd={(item) =>
                    setMediaItems((previous) => [...previous, item].slice(0, MAX_MEDIA_COUNT))
                  }
                  onRemove={(id) =>
                    setMediaItems((previous) => previous.filter((item) => item.id !== id))
                  }
                  onUploadingChange={setIsSuggestionUploading}
                />
              )}
            </View>

            <View className="mt-6">
              <Text className="px-4 text-black text-title03">
                {t('write.contentTitle')} <Text className="text-error text-body02">*</Text>
              </Text>
              <Text className="mt-0.5 px-4 text-grey-60 text-caption02">
                {t('write.contentDescription')}
              </Text>
              <View
                className="mx-4 mt-3 justify-between rounded-[12px] border border-grey-02 bg-white px-2 py-3"
                style={{ height: reviewFieldHeight }}
              >
                <TextInput
                  multiline
                  textAlignVertical="top"
                  value={content}
                  onFocus={handleReviewInputFocus}
                  onBlur={handleReviewInputBlur}
                  onChangeText={(value) => setContent(value.slice(0, MAX_REVIEW_LENGTH))}
                  onContentSizeChange={(event) => {
                    const nextHeight = Math.ceil(event.nativeEvent.contentSize.height);
                    setReviewInputContentHeight(Math.max(MIN_REVIEW_TEXT_INPUT_HEIGHT, nextHeight));
                    if (reviewInputFocusedRef.current) scrollToReviewInput();
                  }}
                  placeholder={t('write.contentPlaceholder')}
                  placeholderTextColor="#AEB2B6"
                  className="min-h-0 py-0 font-pretendard leading-[18px] text-grey-80 text-caption02"
                  style={{ height: reviewInputContentHeight }}
                  maxLength={MAX_REVIEW_LENGTH}
                />
                <Text className="text-right text-grey-30 text-caption02">
                  {content.length}/{MAX_REVIEW_LENGTH}
                </Text>
              </View>
              <Pressable
                disabled={!canSubmit}
                onPress={handleSubmit}
                className={cn(
                  'mx-4 mt-5 h-[36px] items-center justify-center rounded-[8px]',
                  canSubmit ? 'bg-blue-35' : 'bg-grey-30'
                )}
              >
                <Text className="text-white text-body05">
                  {t(
                    SUBMIT_BUTTON_LABEL_KEYS[isEditMode ? 'edit' : 'create'][
                      isSubmitting ? 'pending' : 'idle'
                    ]
                  )}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>

      <Dialog open={exitDialogOpen} onOpenChange={setExitDialogOpen}>
        <DialogContent
          showCloseButton={false}
          className="mx-6 w-[320px] gap-4 rounded-xl border-2 border-grey-02 bg-white p-5"
        >
          <DialogHeader>
            <DialogTitle className="text-center text-grey-80 text-body04">
              {t('write.exitDialogTitle')}
            </DialogTitle>
            <DialogDescription className="hidden" />
          </DialogHeader>
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setExitDialogOpen(false)}
              className="h-[36px] flex-1 items-center justify-center rounded-[8px] border border-grey-10 bg-white"
            >
              <Text className="text-grey-40 text-body05">{t('common:actions.cancel')}</Text>
            </Pressable>
            <Pressable
              onPress={() => router.back()}
              className="h-[36px] flex-1 items-center justify-center rounded-[8px] bg-blue-35"
            >
              <Text className="text-white text-body05">{t('common:actions.confirm')}</Text>
            </Pressable>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}

function KeywordGroup({
  group,
  keywords,
  selectedKeywordIds,
  onToggleKeyword,
}: {
  group: keyof typeof KEYWORD_GROUP_LABEL_KEYS;
  keywords: PlaceReviewKeyword[];
  selectedKeywordIds: string[];
  onToggleKeyword: (keywordId: string) => void;
}) {
  const { t } = useTranslation(['reviews', 'common']);
  if (keywords.length === 0) return null;

  return (
    <View>
      <Text className="mb-1 text-grey-80 text-body06">{t(KEYWORD_GROUP_LABEL_KEYS[group])}</Text>
      <View className="gap-2">
        {chunkKeywords(keywords, KEYWORD_GROUP_ROWS[group]).map((row, rowIndex) => (
          <View key={`${group}-${rowIndex}`} className="flex-row items-start gap-2">
            {row.map((keyword) => {
              const selected = selectedKeywordIds.includes(keyword.id);
              return (
                <Pressable
                  key={keyword.id}
                  onPress={() => onToggleKeyword(keyword.id)}
                  className={cn(
                    'h-[30px] items-center justify-center rounded-full border px-2',
                    selected ? 'border-blue-10 bg-blue-05' : 'border-transparent bg-white'
                  )}
                  style={CHIP_SHADOW_STYLE}
                >
                  <Text
                    className={cn(
                      'text-center text-caption02',
                      selected ? 'text-blue-35' : 'text-grey-60'
                    )}
                  >
                    {[keyword.emoji, getPlaceReviewKeywordLabel(keyword.id)]
                      .filter(Boolean)
                      .join(' ')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

function getVisibleReviewKeywords(categoryCode?: string) {
  if (!categoryCode) return PLACE_REVIEW_KEYWORDS;

  if (isFoodCategoryCode(categoryCode)) return PLACE_REVIEW_KEYWORDS;

  return PLACE_REVIEW_KEYWORDS.filter(
    (keyword) => keyword.group !== 'food' && !FNB_ONLY_KEYWORD_IDS.has(keyword.id)
  );
}

function isFoodCategoryCode(categoryCode: string) {
  const normalizedCategoryCode = categoryCode.toLowerCase();
  return (
    FOOD_CATEGORY_CODES.has(normalizedCategoryCode) || normalizedCategoryCode.startsWith('daedong-')
  );
}

function getImageUrlsFromMediaItems(mediaItems: PlaceReviewMediaItem[]) {
  return mediaItems.filter((item) => item.type === 'image').map((item) => item.url);
}

function chunkKeywords<T>(items: T[], rowSizes: number[]) {
  const rows: T[][] = [];
  let start = 0;

  for (const size of rowSizes) {
    rows.push(items.slice(start, start + size));
    start += size;
  }

  if (start < items.length) rows.push(items.slice(start));
  return rows;
}

function getReviewSubmitErrorMessage(error: unknown): string | null {
  if (
    error &&
    typeof error === 'object' &&
    'response' in error &&
    error.response &&
    typeof error.response === 'object' &&
    'data' in error.response
  ) {
    const data = error.response.data as { message?: unknown };
    if (typeof data.message === 'string' && data.message.trim()) {
      if (data.message.includes('썸네일 이미지가 필요')) return null; // i18n-ignore: 서버 오류 문구 비교
      return data.message;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    if (error.message.includes('썸네일 이미지가 필요')) return null; // i18n-ignore: 서버 오류 문구 비교
    return error.message;
  }
  return i18n.t('common:errors.tryAgainLater');
}
