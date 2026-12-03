import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { IndianRupee, ClipboardCheck, Flag, Package, Users, Wallet, BarChart3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, PageHeading, SkeletonCard } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api, errorKey, inr } from '../lib/api';

const statIcons = [Users, Package, ClipboardCheck, IndianRupee];

export default function AdminPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [payments, setPayments] = useState([]);
  const [reports, setReports] = useState([]);
  const [earnings, setEarnings] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const refresh = () => Promise.all([
    api.get('/admin/stats'), api.get('/admin/payments'), api.get('/admin/reports'), api.get('/admin/earnings'), api.get('/admin/refunds'),
  ]).then(([a, b, c, d, e]) => {
    setStats(a.data.stats); setPayments(b.data.payments || []); setReports(c.data.reports || []); setEarnings(d.data.earnings || []); setRefunds(e.data.refunds || []);
  }).catch((error) => toast.error(t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') }))).finally(() => setLoading(false));
  useEffect(() => { if (user?.role === 'admin') refresh(); else setLoading(false); }, [user?.role]);
  if (user?.role !== 'admin') return <EmptyState>{t('admin.noAdmin')}</EmptyState>;
  if (loading) return <div className="item-grid"><SkeletonCard /><SkeletonCard /></div>;
  const metricData = [
    { key: 'users', value: stats?.users || 0, icon: statIcons[0], color: 'peach' },
    { key: 'listings', value: stats?.items || 0, icon: statIcons[1], color: 'lilac' },
    { key: 'requests', value: stats?.requests || 0, icon: statIcons[2], color: 'mint' },
    { key: 'fees', value: inr.format(stats?.fees || 0), icon: statIcons[3], color: 'butter' },
  ];
  const confirmUpi = async (requestId) => {
    try { await api.post('/payments/confirm-upi', { requestId }); toast.success(t('payments.success')); refresh(); }
    catch (error) { toast.error(t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') })); }
  };
  const resolveReport = async (id) => {
    try { await api.put(`/admin/reports/${id}/resolve`); toast.success(t('toast.saved')); refresh(); }
    catch (error) { toast.error(t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') })); }
  };
  const markPaidOut = async (id) => {
    try { await api.put(`/admin/earnings/${id}/paid-out`, {}); toast.success(t('toast.saved')); refresh(); }
    catch (error) { toast.error(t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') })); }
  };
  const completeRefund = async (id) => {
    try { await api.put(`/admin/refunds/${id}/complete`); toast.success(t('toast.saved')); refresh(); }
    catch (error) { toast.error(t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') })); }
  };
  const categories = stats?.categories || [];
  return <div><PageHeading title={t('admin.title')} subtitle={t('landing.impact')} />
    <section className="admin-metrics">{metricData.map(({ key, value, icon: Icon, color }) => <article className="metric-card" key={key}><div className={`metric-icon ${color}`}><Icon size={19} /></div><span>{t(`admin.${key}`)}</span><strong>{value}</strong></article>)}</section>
    <div className="admin-chart-grid"><section className="form-panel chart-panel"><h2>{t('admin.popular')}</h2><div className="chart-container"><ResponsiveContainer width="100%" height="100%"><BarChart data={categories} margin={{ top: 12, right: 8, left: 0, bottom: 4 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey={i18n.language === 'hi' ? 'name_hi' : 'name_en'} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="total" fill="#ff7a1a" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></div></section><section className="admin-savings"><div className="savings-icon"><Wallet size={20} /></div><span>{t('admin.saved')}</span><strong>{inr.format(stats?.estimatedSavings || 0)}</strong><small>{t('payments.simulated')}</small></section></div>
    <section className="admin-section"><div className="content-title-row"><h2>{t('admin.payments')} <span className="count-bubble">{payments.length}</span></h2></div>{payments.length ? <div className="admin-card-list">{payments.map((payment) => <article className="admin-row-card" key={payment.id}><div><strong>{payment.title_en}</strong><span>{payment.borrower_name} · {payment.owner_name}</span><small>{payment.upi_txn_ref || t('requests.pending')}</small></div><b>{inr.format(payment.total)}</b>{payment.upi_txn_ref && <Button variant="soft" onClick={() => confirmUpi(payment.request_id)}>{t('admin.confirm')} <ClipboardCheck size={15} /></Button>}</article>)}</div> : <EmptyState>{t('common.noResults')}</EmptyState>}</section>
    <section className="admin-section"><div className="content-title-row"><h2>{t('admin.reports')} <span className="count-bubble">{reports.length}</span></h2></div>{reports.length ? <div className="admin-card-list">{reports.map((report) => <article className="admin-row-card" key={report.id}><div><strong>{report.title_en || report.reported_name}</strong><span>{report.reporter_name} · {report.reason}</span></div><Button variant="soft" onClick={() => resolveReport(report.id)}><Flag size={15} />{t('admin.resolve')}</Button></article>)}</div> : <EmptyState>{t('common.noResults')}</EmptyState>}</section>
    <section className="admin-section"><div className="content-title-row"><h2>{t('admin.refunds')} <span className="count-bubble">{refunds.length}</span></h2></div>{refunds.length ? <div className="admin-card-list">{refunds.map((refund) => <article className="admin-row-card" key={refund.id}><div><strong>{refund.title_en}</strong><span>{refund.borrower_name} · {refund.owner_name}</span></div><b>{inr.format(refund.amount_deposit)}</b><Button variant="soft" onClick={() => completeRefund(refund.id)}>{t('admin.markRefunded')}</Button></article>)}</div> : <EmptyState>{t('common.noResults')}</EmptyState>}</section>
    <section className="admin-section"><div className="content-title-row"><h2>{t('admin.paidOut')} <span className="count-bubble">{earnings.length}</span></h2></div>{earnings.length ? <div className="admin-card-list">{earnings.map((earning) => <article className="admin-row-card" key={earning.id}><div><strong>{earning.title_en}</strong><span>{earning.owner_name}</span></div><b>{inr.format(earning.amount)}</b><Button variant="soft" onClick={() => markPaidOut(earning.id)}>{t('admin.paidOut')}</Button></article>)}</div> : <EmptyState>{t('common.noResults')}</EmptyState>}</section>
  </div>;
}
