import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export default function ThemeToggle() {
  const { t } = useTranslation();
  const [dark, setDark] = useState(() => localStorage.getItem('sharekaro_theme') === 'dark');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('sharekaro_theme', dark ? 'dark' : 'light');
  }, [dark]);
  return <button className="icon-button" onClick={() => setDark((value) => !value)} aria-label={t('nav.home')}>
    {dark ? <Sun size={17} /> : <Moon size={17} />}
  </button>;
}
