import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function LanguageToggle() {
  const { i18n } = useTranslation();
  const change = () => i18n.changeLanguage(i18n.language === 'en' ? 'hi' : 'en');
  return <button className="icon-button language-button" onClick={change} aria-label={i18n.language === 'en' ? 'हिन्दी' : 'English'}>
    <Languages size={17} /><span>{i18n.language === 'en' ? 'EN' : 'हिन्दी'}</span>
  </button>;
}
