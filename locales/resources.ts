import enAuth from './en/auth.json';
import enCommon from './en/common.json';
import enDepartments from './en/departments.json';
import enFavorites from './en/favorites.json';
import enHome from './en/home.json';
import enMaps from './en/maps.json';
import enNavigation from './en/navigation.json';
import enNotifications from './en/notifications.json';
import enPosts from './en/posts.json';
import enProfile from './en/profile.json';
import enReviews from './en/reviews.json';
import enSearch from './en/search.json';
import jaAuth from './ja/auth.json';
import jaCommon from './ja/common.json';
import jaDepartments from './ja/departments.json';
import jaFavorites from './ja/favorites.json';
import jaHome from './ja/home.json';
import jaMaps from './ja/maps.json';
import jaNavigation from './ja/navigation.json';
import jaNotifications from './ja/notifications.json';
import jaPosts from './ja/posts.json';
import jaProfile from './ja/profile.json';
import jaReviews from './ja/reviews.json';
import jaSearch from './ja/search.json';
import koAuth from './ko/auth.json';
import koCommon from './ko/common.json';
import koDepartments from './ko/departments.json';
import koFavorites from './ko/favorites.json';
import koHome from './ko/home.json';
import koMaps from './ko/maps.json';
import koNavigation from './ko/navigation.json';
import koNotifications from './ko/notifications.json';
import koPosts from './ko/posts.json';
import koProfile from './ko/profile.json';
import koReviews from './ko/reviews.json';
import koSearch from './ko/search.json';
import viAuth from './vi/auth.json';
import viCommon from './vi/common.json';
import viDepartments from './vi/departments.json';
import viFavorites from './vi/favorites.json';
import viHome from './vi/home.json';
import viMaps from './vi/maps.json';
import viNavigation from './vi/navigation.json';
import viNotifications from './vi/notifications.json';
import viPosts from './vi/posts.json';
import viProfile from './vi/profile.json';
import viReviews from './vi/reviews.json';
import viSearch from './vi/search.json';
import zhAuth from './zh/auth.json';
import zhCommon from './zh/common.json';
import zhDepartments from './zh/departments.json';
import zhFavorites from './zh/favorites.json';
import zhHome from './zh/home.json';
import zhMaps from './zh/maps.json';
import zhNavigation from './zh/navigation.json';
import zhNotifications from './zh/notifications.json';
import zhPosts from './zh/posts.json';
import zhProfile from './zh/profile.json';
import zhReviews from './zh/reviews.json';
import zhSearch from './zh/search.json';

// 한국어가 원문이고 타입 기준이다. 다른 언어 파일의 키 구성은 scripts/check-i18n.mjs가 한국어와 같은지 확인한다
export const koResources = {
  auth: koAuth,
  common: koCommon,
  departments: koDepartments,
  favorites: koFavorites,
  home: koHome,
  maps: koMaps,
  navigation: koNavigation,
  notifications: koNotifications,
  posts: koPosts,
  profile: koProfile,
  reviews: koReviews,
  search: koSearch,
};

export const resources = {
  ko: koResources,
  en: {
    auth: enAuth,
    common: enCommon,
    departments: enDepartments,
    favorites: enFavorites,
    home: enHome,
    maps: enMaps,
    navigation: enNavigation,
    notifications: enNotifications,
    posts: enPosts,
    profile: enProfile,
    reviews: enReviews,
    search: enSearch,
  },
  ja: {
    auth: jaAuth,
    common: jaCommon,
    departments: jaDepartments,
    favorites: jaFavorites,
    home: jaHome,
    maps: jaMaps,
    navigation: jaNavigation,
    notifications: jaNotifications,
    posts: jaPosts,
    profile: jaProfile,
    reviews: jaReviews,
    search: jaSearch,
  },
  zh: {
    auth: zhAuth,
    common: zhCommon,
    departments: zhDepartments,
    favorites: zhFavorites,
    home: zhHome,
    maps: zhMaps,
    navigation: zhNavigation,
    notifications: zhNotifications,
    posts: zhPosts,
    profile: zhProfile,
    reviews: zhReviews,
    search: zhSearch,
  },
  vi: {
    auth: viAuth,
    common: viCommon,
    departments: viDepartments,
    favorites: viFavorites,
    home: viHome,
    maps: viMaps,
    navigation: viNavigation,
    notifications: viNotifications,
    posts: viPosts,
    profile: viProfile,
    reviews: viReviews,
    search: viSearch,
  },
};
