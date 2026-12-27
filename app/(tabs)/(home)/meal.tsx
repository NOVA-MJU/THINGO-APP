import Head from 'expo-router/head';
import MealScreen from './_components/meal-screen';

// i18n-ignore-start: 웹 SEO 문구는 한국어 검색 색인을 위해 한국어로 둔다
const TITLE = '명지대 학식 식단표 | 띵고 Thingo';
const DESCRIPTION =
  '오늘 뭐 먹지? 메뉴 고민은 끝, 명지대 학생식당 조식·중식·석식을 한눈에 확인해보세요!';
// i18n-ignore-end

// web 라우팅용 링크임다
export default function MealPage() {
  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
      </Head>
      <MealScreen />
    </>
  );
}
