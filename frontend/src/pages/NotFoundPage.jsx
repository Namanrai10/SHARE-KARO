import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return <section className="empty-state">
    <div className="empty-icon">404</div>
    <h1>{t('common.pageNotFound')}</h1>
    <p>{t('errors.NOT_FOUND')}</p>
    <Link className="button button-primary" to="/app">{t('common.goHome')}</Link>
  </section>;
}
