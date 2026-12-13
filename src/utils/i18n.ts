import { useCardStore } from '../store/useCardStore';

export type Lang = 'zh' | 'en';

export function useI18n() {
  const lang = useCardStore((s) => s.lang);
  const setLang = useCardStore((s) => s.setLang);
  const t = (zh: string, en: string) => (lang === 'en' ? en : zh);
  return { lang, setLang, t };
}
