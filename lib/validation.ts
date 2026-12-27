import i18n from '@/lib/i18n';

export const PASSWORD_REGEX =
  /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;

export function getPasswordMessage(): string {
  return i18n.t('auth:validation.passwordRule');
}
