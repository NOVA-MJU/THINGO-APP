import { client } from '@/api/client';
import i18n from '@/lib/i18n';
import koReviews from '@/locales/ko/reviews.json';
import { forgetReviewPhotos } from '@/lib/maps/uploaded-review-photos';

export type PlaceReviewKeywordGroup = 'food' | 'mood' | 'etc';

export type PlaceReviewKeyword = {
  id: string;
  emoji: string;
  group: PlaceReviewKeywordGroup;
};

export type PlaceReviewMediaItem = {
  id: string;
  url: string;
  type: 'image' | 'video';
  thumbnailUrl?: string | null;
  // 내 사진첩에서 골라 올린 사진의 사진첩 id. 서버로는 보내지 않고, 리뷰를 올린 뒤 "여기서 찍은 내 사진"에서 빼는 데만 쓴다 (lib/maps/uploaded-review-photos.ts)
  libraryPhotoId?: string | null;
};

export type PlaceReview = {
  id: string;
  placeId: number;
  placeName: string;
  authorUuid?: string | null;
  nickname: string;
  profileImageUrl: string | null;
  content: string;
  imageUrls: string[];
  mediaItems: PlaceReviewMediaItem[];
  keywordIds: string[];
  likeCount: number;
  // 목록·스토리에서 화면에 보인 횟수 (recordPlaceReviewViews로 올린다)
  viewCount: number;
  liked: boolean;
  isMine?: boolean;
  canDelete?: boolean;
  createdAt: string;
};

// 내가 쓴 리뷰와 그 장소 (GET /reviews/me)
export type MyPlaceReview = {
  placeId: number;
  placeName: string;
  latitude: number;
  longitude: number;
  review: PlaceReview;
};

export type CreatePlaceReviewInput = {
  placeId: number;
  placeName: string;
  authorUuid: string | null;
  nickname: string;
  profileImageUrl: string | null;
  content: string;
  imageUrls: string[];
  mediaItems?: PlaceReviewMediaItem[];
  keywordIds: string[];
};

export type UpdatePlaceReviewInput = Pick<
  CreatePlaceReviewInput,
  'content' | 'imageUrls' | 'mediaItems' | 'keywordIds'
>;

export type PlaceReviewSort = 'latest' | 'likes';

export type PlaceReviewPage = {
  reviews: PlaceReview[];
  nextCursor: string | null;
  hasNext: boolean;
  totalElements: number;
  sort: PlaceReviewSort;
};

export type PlaceReviewMediaStripItem = {
  reviewId: string;
  mediaItem: PlaceReviewMediaItem;
};

type ApiSuccess<T> = {
  data: T;
};

type BackendReviewKeywordCode =
  | 'TASTY'
  | 'REVISIT'
  | 'VALUE'
  | 'GENEROUS'
  | 'FRESH'
  | 'NOT_BAD'
  | 'CLEAN_LOOK'
  | 'COZY'
  | 'GOOD_VIBE'
  | 'LUXURIOUS'
  | 'FOCUS'
  | 'SOLO_DINING'
  | 'KIND'
  | 'HYGIENIC'
  | 'CLEAN_RESTROOM'
  | 'GROUP_OK'
  | 'ADULT_MEAL'
  | 'NONE_APPROPRIATE';

type BackendMediaType = 'IMAGE' | 'VIDEO';

type BackendKeywordTag = {
  code?: string | null;
  emoji?: string | null;
  label?: string | null;
};

type BackendMediaInfo = {
  url?: string | null;
  thumbnailUrl?: string | null;
  mediaType?: BackendMediaType | string | null;
  sortOrder?: number | null;
};

type BackendAuthorInfo = {
  authorUuid?: string | null;
  nickname?: string | null;
  profileImageUrl?: string | null;
};

type BackendReviewSummary = {
  reviewUuid?: string | null;
  pinId?: number | null;
  author?: BackendAuthorInfo | null;
  keywords?: BackendKeywordTag[] | null;
  content?: string | null;
  media?: BackendMediaInfo[] | null;
  likeCount?: number | null;
  viewCount?: number | null;
  isLiked?: boolean | null;
  isMine?: boolean | null;
  canDelete?: boolean | null;
  createdAt?: string | null;
};

type BackendMyReview = {
  pinId?: number | null;
  pinName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  review?: BackendReviewSummary | null;
};

type BackendReviewCursorPage = {
  content?: BackendReviewSummary[] | null;
  nextCursor?: string | null;
  hasNext?: boolean | null;
  totalElements?: number | null;
  sort?: PlaceReviewSort | string | null;
};

type BackendLikeResult = {
  liked?: boolean | null;
  likeCount?: number | null;
};

type BackendMediaStripItem = BackendMediaInfo & {
  reviewUuid?: string | null;
};

type BackendKeywordGroup = 'FOOD_PRICE' | 'MOOD' | 'ETC';

type BackendGroupCatalog = {
  group?: BackendKeywordGroup | string | null;
  label?: string | null;
  keywords?: BackendKeywordTag[] | null;
};

type BackendKeywordCatalog = {
  groups?: BackendGroupCatalog[] | null;
};

type ReviewCreateRequest = {
  pinId: number;
  keywords: BackendReviewKeywordCode[];
  content: string;
  media?: {
    url: string;
    thumbnailUrl?: string | null;
    mediaType: BackendMediaType;
  }[];
};

const DEFAULT_REVIEW_PAGE_SIZE = 50;

const BACKEND_KEYWORD_BY_LOCAL_ID: Record<string, BackendReviewKeywordCode> = {
  tasty: 'TASTY',
  again: 'REVISIT',
  value: 'VALUE',
  generous: 'GENEROUS',
  fresh: 'FRESH',
  'not-bad': 'NOT_BAD',
  neat: 'CLEAN_LOOK',
  cozy: 'COZY',
  open: 'GOOD_VIBE',
  premium: 'LUXURIOUS',
  focus: 'FOCUS',
  solo: 'SOLO_DINING',
  kind: 'KIND',
  clean: 'HYGIENIC',
  'toilet-clean': 'CLEAN_RESTROOM',
  takeout: 'GROUP_OK',
  adult: 'ADULT_MEAL',
  none: 'NONE_APPROPRIATE',
};

const LOCAL_ID_BY_BACKEND_KEYWORD = Object.fromEntries(
  Object.entries(BACKEND_KEYWORD_BY_LOCAL_ID).map(([localId, backendCode]) => [
    backendCode,
    localId,
  ])
) as Record<string, string>;

export const PLACE_REVIEW_KEYWORDS: PlaceReviewKeyword[] = [
  { id: 'tasty', emoji: '😋', group: 'food' },
  { id: 'again', emoji: '✌🏻', group: 'food' },
  { id: 'value', emoji: '💸', group: 'food' },
  { id: 'generous', emoji: '🍚', group: 'food' },
  { id: 'fresh', emoji: '🌿', group: 'food' },
  { id: 'not-bad', emoji: '😌', group: 'food' },
  { id: 'neat', emoji: '✨', group: 'mood' },
  { id: 'cozy', emoji: '🛋️', group: 'mood' },
  { id: 'open', emoji: '🎧', group: 'mood' },
  { id: 'premium', emoji: '👑', group: 'mood' },
  { id: 'focus', emoji: '💻', group: 'mood' },
  { id: 'solo', emoji: '👤', group: 'mood' },
  { id: 'kind', emoji: '🥰', group: 'etc' },
  { id: 'clean', emoji: '🫧', group: 'etc' },
  { id: 'toilet-clean', emoji: '🚻', group: 'etc' },
  { id: 'takeout', emoji: '👥', group: 'etc' },
  { id: 'adult', emoji: '🙇🏻', group: 'etc' },
  { id: 'none', emoji: '', group: 'etc' },
];

type PlaceReviewKeywordId = keyof typeof koReviews.keywords;

function isTranslatedKeywordId(id: string): id is PlaceReviewKeywordId {
  return id in koReviews.keywords;
}

// 키워드 이름은 앱 언어로 보여준다. 서버 카탈로그의 label은 한국어뿐이라 화면에 쓰지 않고 코드(id)로 번역을 찾는다
export function getPlaceReviewKeywordLabel(keywordId: string) {
  return isTranslatedKeywordId(keywordId) ? i18n.t(`reviews:keywords.${keywordId}`) : keywordId;
}

export function getPlaceReviewKeyword(id: string) {
  const localId = LOCAL_ID_BY_BACKEND_KEYWORD[id] ?? id;
  return PLACE_REVIEW_KEYWORDS.find((keyword) => keyword.id === localId) ?? null;
}

export function getPlaceReviewMediaItems(review: Pick<PlaceReview, 'imageUrls' | 'mediaItems'>) {
  if (review.mediaItems.length > 0) return review.mediaItems;

  return review.imageUrls.map((url, index) => ({
    id: `legacy-image-${index}`,
    url,
    type: 'image' as const,
  }));
}

export async function getPlaceReviews(
  placeId: number,
  options: { sort?: PlaceReviewSort; cursor?: string | null; size?: number } = {}
): Promise<PlaceReview[]> {
  const page = await getPlaceReviewPage(placeId, options);
  return page.reviews;
}

export async function getPlaceReviewPage(
  placeId: number,
  {
    sort = 'latest',
    cursor,
    size = DEFAULT_REVIEW_PAGE_SIZE,
  }: {
    sort?: PlaceReviewSort;
    cursor?: string | null;
    size?: number;
  } = {}
): Promise<PlaceReviewPage> {
  const { data } = await client.get<ApiSuccess<BackendReviewCursorPage>>('/reviews', {
    params: {
      pinId: placeId,
      sort,
      cursor: cursor || undefined,
      size,
    },
  });
  const page = data.data;

  return {
    reviews: (page.content ?? []).map((review) => normalizeReview(review, placeId)),
    nextCursor: page.nextCursor ?? null,
    hasNext: Boolean(page.hasNext),
    totalElements: Number(page.totalElements ?? page.content?.length ?? 0),
    sort: page.sort === 'likes' ? 'likes' : 'latest',
  };
}

export async function getPlaceReview(reviewId: string): Promise<PlaceReview | null> {
  const { data } = await client.get<ApiSuccess<BackendReviewSummary>>(
    `/reviews/${encodeURIComponent(reviewId)}`
  );
  return normalizeReview(data.data);
}

export async function createPlaceReview(input: CreatePlaceReviewInput): Promise<PlaceReview> {
  const body: ReviewCreateRequest = {
    pinId: input.placeId,
    keywords: input.keywordIds.map(toBackendKeywordCode).filter(isBackendKeywordCode),
    content: input.content,
    media: createMediaRequest(input.mediaItems ?? createImageMediaItems(input.imageUrls)),
  };

  const { data } = await client.post<ApiSuccess<BackendReviewSummary>>('/reviews', body);
  return normalizeReview(data.data, input.placeId);
}

// 본문·키워드·사진을 통째로 바꾼다 (서버가 빠진 사진은 지운다). 장소는 바꿀 수 없다
export async function updatePlaceReview(
  reviewId: string,
  input: UpdatePlaceReviewInput
): Promise<PlaceReview | null> {
  const body: Omit<ReviewCreateRequest, 'pinId'> = {
    keywords: input.keywordIds.map(toBackendKeywordCode).filter(isBackendKeywordCode),
    content: input.content,
    media: createMediaRequest(input.mediaItems ?? createImageMediaItems(input.imageUrls)),
  };
  const { data } = await client.patch<ApiSuccess<BackendReviewSummary>>(
    `/reviews/${encodeURIComponent(reviewId)}`,
    body
  );
  return normalizeReview(data.data);
}

// 내가 쓴 리뷰 전체 (최신순, 로그인 필요). 지도 "내가 리뷰한 곳" 핀과 장소 상세에서 내 리뷰를 맨 위에 보여줄 때 쓴다
export async function getMyPlaceReviews(): Promise<MyPlaceReview[]> {
  const { data } = await client.get<ApiSuccess<BackendMyReview[]>>('/reviews/me');
  return (data.data ?? [])
    .filter((item) => item.review && item.pinId != null)
    .map((item) => ({
      placeId: Number(item.pinId),
      placeName: String(item.pinName ?? ''),
      latitude: Number(item.latitude ?? 0),
      longitude: Number(item.longitude ?? 0),
      review: {
        ...normalizeReview(item.review!, Number(item.pinId)),
        placeName: String(item.pinName ?? ''),
        isMine: true,
      },
    }));
}

// 화면에 보인 리뷰들의 조회수를 올린다 (로그인 없이 된다, 한 번에 최대 50개)
export async function recordPlaceReviewViews(reviewIds: string[]): Promise<void> {
  if (!reviewIds.length) return;
  await client.post('/reviews/views', { reviewUuids: reviewIds.slice(0, 50) });
}

// 지운 리뷰에 올렸던 내 사진첩 사진은 다시 "여기서 찍은 내 사진"으로 권한다
export async function deletePlaceReview(reviewId: string): Promise<void> {
  await client.delete(`/reviews/${encodeURIComponent(reviewId)}`);
  // 기억을 못 지워도 리뷰는 이미 지워졌으니 실패로 보지 않는다 (사진만 다시 안 보일 뿐이다)
  await forgetReviewPhotos(reviewId).catch(() => undefined);
}

export async function togglePlaceReviewLike(reviewId: string): Promise<PlaceReview | null> {
  const { data } = await client.post<ApiSuccess<BackendLikeResult>>(
    `/reviews/${encodeURIComponent(reviewId)}/like`
  );
  const detail = await getPlaceReview(reviewId);
  if (!detail) return null;

  return {
    ...detail,
    liked: Boolean(data.data.liked),
    likeCount: Number(data.data.likeCount ?? detail.likeCount),
  };
}

export async function getPlaceReviewMediaStrip(
  placeId: number,
  limit = 10
): Promise<PlaceReviewMediaStripItem[]> {
  const { data } = await client.get<ApiSuccess<BackendMediaStripItem[]>>('/reviews/media', {
    params: { pinId: placeId, limit },
  });

  return (data.data ?? [])
    .map((item, index) => {
      const mediaItem = normalizeMediaItem(item, index, item.reviewUuid ?? 'strip');
      if (!item.reviewUuid || !mediaItem) return null;
      return { reviewId: item.reviewUuid, mediaItem };
    })
    .filter(isNonNullable);
}

export async function getPlaceReviewKeywordCatalog(
  placeId?: number
): Promise<PlaceReviewKeyword[]> {
  const { data } = await client.get<ApiSuccess<BackendKeywordCatalog>>('/reviews/keywords', {
    params: Number.isFinite(placeId) ? { pinId: placeId } : undefined,
  });

  const keywords = (data.data.groups ?? [])
    .flatMap((group) =>
      (group.keywords ?? []).map((keyword) => normalizeKeyword(keyword, group.group))
    )
    .filter(isNonNullable);

  return keywords.length > 0 ? keywords : PLACE_REVIEW_KEYWORDS;
}

function normalizeReview(review: BackendReviewSummary, fallbackPlaceId = 0): PlaceReview {
  const reviewId = String(review.reviewUuid ?? '');
  const mediaItems = (review.media ?? [])
    .slice()
    .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
    .map((mediaItem, index) => normalizeMediaItem(mediaItem, index, reviewId))
    .filter(isNonNullable);

  return {
    id: reviewId,
    placeId: Number(review.pinId ?? fallbackPlaceId),
    placeName: '',
    authorUuid: review.author?.authorUuid ?? null,
    // 닉네임이 없으면 비워 두고, 화면(resolveReviewNickname)이 지금 언어의 "닉네임"으로 채운다
    nickname: review.author?.nickname?.trim() || '',
    profileImageUrl: review.author?.profileImageUrl ?? null,
    content: String(review.content ?? ''),
    imageUrls: mediaItems.filter((item) => item.type === 'image').map((item) => item.url),
    mediaItems,
    keywordIds: (review.keywords ?? [])
      .map((keyword) => LOCAL_ID_BY_BACKEND_KEYWORD[String(keyword.code ?? '')])
      .filter(isString),
    likeCount: Number(review.likeCount ?? 0),
    viewCount: Number(review.viewCount ?? 0),
    liked: Boolean(review.isLiked),
    isMine: Boolean(review.isMine),
    canDelete: Boolean(review.canDelete),
    createdAt: String(review.createdAt ?? new Date().toISOString()),
  };
}

function normalizeMediaItem(
  mediaItem: BackendMediaInfo,
  index: number,
  reviewId: string
): PlaceReviewMediaItem | null {
  if (!mediaItem.url) return null;
  const type = mediaItem.mediaType === 'VIDEO' ? 'video' : 'image';

  return {
    id: `${reviewId}-media-${mediaItem.sortOrder ?? index}`,
    url: mediaItem.url,
    type,
    thumbnailUrl:
      type === 'video' && mediaItem.thumbnailUrl === mediaItem.url
        ? null
        : (mediaItem.thumbnailUrl ?? (type === 'image' ? mediaItem.url : null)),
  };
}

function normalizeKeyword(
  keyword: BackendKeywordTag,
  backendGroup?: BackendKeywordGroup | string | null
): PlaceReviewKeyword | null {
  const backendCode = String(keyword.code ?? '');
  const localId = LOCAL_ID_BY_BACKEND_KEYWORD[backendCode];
  if (!localId) return null;

  const fallbackKeyword = getPlaceReviewKeyword(localId);
  return {
    id: localId,
    emoji: keyword.emoji ?? fallbackKeyword?.emoji ?? '',
    group: toLocalKeywordGroup(backendGroup) ?? fallbackKeyword?.group ?? 'etc',
  };
}

function toLocalKeywordGroup(
  group?: BackendKeywordGroup | string | null
): PlaceReviewKeywordGroup | null {
  switch (group) {
    case 'FOOD_PRICE':
      return 'food';
    case 'MOOD':
      return 'mood';
    case 'ETC':
      return 'etc';
    default:
      return null;
  }
}

function createMediaRequest(mediaItems: PlaceReviewMediaItem[]): ReviewCreateRequest['media'] {
  return mediaItems.map((item) => ({
    url: item.url,
    thumbnailUrl: item.thumbnailUrl ?? item.url,
    mediaType: item.type === 'video' ? 'VIDEO' : 'IMAGE',
  }));
}

function createImageMediaItems(imageUrls: string[]): PlaceReviewMediaItem[] {
  return imageUrls.map((url, index) => ({
    id: `image-${index}`,
    url,
    thumbnailUrl: url,
    type: 'image',
  }));
}

function toBackendKeywordCode(keywordId: string) {
  return BACKEND_KEYWORD_BY_LOCAL_ID[keywordId] ?? keywordId;
}

function isBackendKeywordCode(value: string): value is BackendReviewKeywordCode {
  return Object.values(BACKEND_KEYWORD_BY_LOCAL_ID).includes(value as BackendReviewKeywordCode);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNonNullable<T>(value: T | null | undefined): value is T {
  return value != null;
}
