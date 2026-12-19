import { getCurrentLanguage } from '@/lib/i18n/app-language';
import { client } from './client';

export type NoticeCategory =
  | 'all'
  | 'general'
  | 'academic'
  | 'scholarship'
  | 'career'
  | 'activity'
  | 'rule';
export type NoticeSort = 'asc' | 'desc';

export type Notice = {
  title: string;
  date: string;
  category: string;
  link: string;
};

export type NoticesParams = {
  category: NoticeCategory;
  year?: number;
  page?: number;
  size?: number;
  sort?: NoticeSort;
};

type PageSort = {
  empty: boolean;
  sorted: boolean;
  unsorted: boolean;
};

type Pageable = {
  pageNumber: number;
  pageSize: number;
  sort: PageSort;
  offset: number;
  paged: boolean;
  unpaged: boolean;
};

export type NoticesResponse = {
  content: Notice[];
  pageable: Pageable;
  totalElements: number;
  totalPages: number;
  last: boolean;
  size: number;
  number: number;
  sort: PageSort;
  numberOfElements: number;
  first: boolean;
  empty: boolean;
};

export type HotNotice = {
  title: string;
  date: string;
  category: string;
  link: string;
  viewCount: number;
};

type HotNoticesResponse = {
  status: string;
  data: HotNotice[];
  timestamp: string;
};

// 공지사항 목록 조회. lang은 서버가 공지 제목을 그 언어로 번역해 줄 때 쓴다 (모르는 파라미터는 서버가 무시한다)
export async function getNotices(params: NoticesParams): Promise<NoticesResponse> {
  const { data } = await client.get<NoticesResponse>('/notices', {
    params: { ...params, lang: getCurrentLanguage() },
  });
  return data;
}

// HOT 공지사항 조회 (최근 1개월 조회수 상위)
export async function getHotNotices(params?: {
  page?: number;
  size?: number;
}): Promise<HotNotice[]> {
  const { data } = await client.get<HotNoticesResponse>('/notices/hot', {
    params: { ...params, lang: getCurrentLanguage() },
  });
  return data.data;
}
