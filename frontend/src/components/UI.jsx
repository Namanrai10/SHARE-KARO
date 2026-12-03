import { motion } from 'framer-motion';
import { LoaderCircle, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function FullPageLoader() {
  const { t } = useTranslation();
  return <div className="full-loader"><LoaderCircle className="spin" size={30} /><span>{t('common.loading')}</span></div>;
}

export function PageHeading({ eyebrow, title, subtitle, action }) {
  return <div className="page-heading">
    <div>{eyebrow && <div className="eyebrow"><Sparkles size={14} />{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {action && <div className="heading-action">{action}</div>}
  </div>;
}

export function Button({ variant = 'primary', className = '', loading = false, children, ...props }) {
  return <motion.button whileTap={{ scale: 0.98 }} className={`button button-${variant} ${className}`} disabled={loading || props.disabled} {...props}>
    {loading && <LoaderCircle className="spin" size={17} />}{children}
  </motion.button>;
}

export function SkeletonCard() {
  return <div className="skeleton-card"><div className="skeleton skeleton-image" /><div className="skeleton skeleton-line wide" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" /></div>;
}

export function EmptyState({ children }) {
  return <div className="empty-state"><div className="empty-icon">✦</div><p>{children}</p></div>;
}

export function StatusBadge({ status }) {
  const { t } = useTranslation();
  const key = {
    pending: 'requests.pending', accepted: 'requests.accepted', paid: 'requests.paid', rejected: 'requests.rejected',
    returned: 'requests.returned', cancelled: 'requests.cancelled', expired: 'requests.expired', paid_out: 'admin.paidOut',
    created: 'payments.created', failed: 'payments.failed', refunded: 'payments.refunded', partial_refund: 'payments.partialRefund',
  }[status];
  return <span className={`status-badge status-${status}`}>{key ? t(key) : status.replaceAll('_', ' ')}</span>;
}
