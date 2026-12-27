import i18n from '@/lib/i18n';

// 서버에 보내는 단과대·학과 값(영문 enum). 화면 이름은 locales/<언어>/departments.json에서 값으로 찾는다
const COLLEGE_DEPARTMENT_VALUES = [
  {
    college: 'HUMANITIES',
    departments: [
      'ASIA_MIDDLE_EAST_LANGUAGES',
      'CHINESE_LITERATURE',
      'JAPANESE_LITERATURE',
      'ARABIC_STUDIES',
      'KOREAN_STUDIES',
      'CULTURAL_CONTENT_STUDIES',
      'KOREAN_LITERATURE',
      'ENGLISH_LITERATURE',
      'ART_HISTORY',
      'ART_HISTORY_DEPARTMENT',
      'HISTORY_DEPARTMENT',
      'LIBRARY_SCIENCE',
      'GLOBAL_CULTURAL_CONTENT_STUDIES',
      'CREATIVE_WRITING',
      'PHILOSOPHY',
    ],
  },
  {
    college: 'SOCIAL_SCIENCES',
    departments: [
      'SCHOOL_OF_PUBLIC_SERVICE',
      'PUBLIC_ADMINISTRATION',
      'POLITICAL_DIPLOMACY',
      'ECONOMICS_STATISTICS',
      'ECONOMICS',
      'INTERNATIONAL_TRADE',
      'APPLIED_STATISTICS',
      'LAW',
    ],
  },
  {
    college: 'BUSINESS',
    departments: [
      'BUSINESS_DEPARTMENT',
      'BUSINESS_ADMINISTRATION',
      'GLOBAL_BUSINESS_STUDIES',
      'MANAGEMENT_INFORMATION_SYSTEMS',
    ],
  },
  {
    college: 'MEDIA_HUMANLIFE',
    departments: [
      'DIGITAL_MEDIA_STUDIES',
      'YOUTH_GUIDANCE_CHILD_STUDIES',
      'YOUTH_GUIDANCE_STUDIES',
      'CHILD_STUDIES',
    ],
  },
  {
    college: 'AI_SOFTWARE',
    departments: [
      'CONVERGENT_SOFTWARE_STUDIES',
      'APPLICATION_SOFTWARE',
      'DATA_SCIENCE',
      'AI',
      'DIGITAL_CONTENT_DESIGN_STUDIES',
    ],
  },
  {
    college: 'FUTURE_CONVERGENCE',
    departments: [
      'CREATIVE_CONVERGENCE_TALENT_DEPARTMENT',
      'SOCIAL_WELFARE',
      'REAL_ESTATE',
      'LAW_ADMINISTRATION',
      'PSYCHOLOGY_THERAPY',
      'FUTURE_CONVERGENCE_BUSINESS',
      'MULTI_DESIGN',
      'ACCOUNTING_TAXATION',
      'CONTRACT',
    ],
  },
  {
    college: 'HONOR',
    departments: ['FREE_MAJOR'],
  },
] as const;

type CollegeValue = (typeof COLLEGE_DEPARTMENT_VALUES)[number]['college'];
type DepartmentValue = (typeof COLLEGE_DEPARTMENT_VALUES)[number]['departments'][number];

export function getCollegeLabel(college: CollegeValue): string {
  return i18n.t(`departments:colleges.${college}`);
}

export function getDepartmentLabel(department: DepartmentValue): string {
  return i18n.t(`departments:departments.${department}`);
}

// label은 읽을 때마다 지금 언어로 번역한다. 화면은 렌더 중에 읽으므로 언어를 바꾸면 새 이름이 나온다
export const DEPARTMENT_OPTIONS = COLLEGE_DEPARTMENT_VALUES.map(({ college, departments }) => ({
  college: {
    value: college,
    get label() {
      return getCollegeLabel(college);
    },
  },
  departments: departments.map((department) => ({
    value: department,
    get label() {
      return getDepartmentLabel(department);
    },
  })),
}));

export const COLLEGE_OPTIONS = DEPARTMENT_OPTIONS.map((d) => d.college);
