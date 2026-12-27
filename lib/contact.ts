import { showAlert } from '@/lib/alert';
import i18n from '@/lib/i18n';
import { Linking } from 'react-native';

const CONTACT_MAIL_ADDRESS = 'mjsearch2025@gmail.com';

// 메일 제목·본문 틀은 사용자가 채워 쓰는 글이라 지금 화면 언어로 만든다
function createContactMailUrl() {
  const subject = encodeURIComponent(i18n.t('profile:contact.mailSubject'));
  const body = encodeURIComponent(i18n.t('profile:contact.mailBody'));
  return `mailto:${CONTACT_MAIL_ADDRESS}?subject=${subject}&body=${body}`;
}

function showMailAppMissingAlert() {
  showAlert(i18n.t('labels.notification'), i18n.t('profile:contact.mailAppMissing'));
}

export async function openContactMail() {
  const contactMailUrl = createContactMailUrl();
  const supported = await Linking.canOpenURL(contactMailUrl);
  if (!supported) {
    showMailAppMissingAlert();
    return;
  }
  try {
    await Linking.openURL(contactMailUrl);
  } catch {
    showMailAppMissingAlert();
  }
}
