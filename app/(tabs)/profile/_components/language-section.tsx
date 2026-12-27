import { RadioIcon } from '@/components/icons';
import { Text } from '@/components/ui/text';
import { changeAppLanguage, getCurrentLanguage } from '@/lib/i18n/app-language';
import { LANGUAGE_NATIVE_NAMES, SUPPORTED_LANGUAGES } from '@/lib/i18n/languages';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';

// 마이페이지의 언어 선택. 로그인하지 않아도 바꿀 수 있어야 해서 별도 화면(로그인 필요) 대신 마이페이지 안에 둔다
export default function LanguageSection() {
  const { t } = useTranslation();
  // useTranslation이 언어가 바뀔 때 다시 그려 주므로 현재 언어를 렌더 중에 읽는다
  const currentLanguage = getCurrentLanguage();

  return (
    <>
      <Text className="mt-4 text-grey-80 text-title03">{t('language.title')}</Text>
      <Text className="mt-1 text-grey-40 text-caption02">{t('language.description')}</Text>
      <View className="mt-2 rounded-xl bg-white px-4" accessibilityRole="radiogroup">
        {SUPPORTED_LANGUAGES.map((language, index) => {
          const isSelected = language === currentLanguage;
          return (
            <TouchableOpacity
              key={language}
              className={cn(
                'flex-row items-center justify-between py-3',
                index < SUPPORTED_LANGUAGES.length - 1 && 'border-b border-grey-02'
              )}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              onPress={() => void changeAppLanguage(language)}
            >
              <Text className="text-black text-body06">{LANGUAGE_NATIVE_NAMES[language]}</Text>
              <RadioIcon size={20} checked={isSelected} />
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
}
