import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { ArrowRight, Check, ClipboardList, Printer, RefreshCw, Star, WalletCards } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, PageHeading, SkeletonCard, StatusBadge } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api, errorKey, inr } from '../lib/api';

function apiError(error, t) {
  return t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') });
}

function useRequests() {
  const [sent, setSent] = useState([]);
  const [received, setReceived] = useState([]);
  const [loading, setLoading] = useState(true);
  const refresh = () => Promise.all([api.get('/requests/sent'), api.get('/requests/received')])
    .then(([a, b]) => { setSent(a.data.requests || []); setReceived(b.data.requests || []); })
    .catch(() => { setSent([]); setReceived([]); })
    .finally(() => setLoading(false));
  useEffect(() => { refresh(); }, []);
  return { sent, received, loading, refresh };
}

export function RequestsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { sent, received, loading, refresh } = useRequests();
  const [tab, setTab] = useState('sent');
  const run = async (url, method = 'put', body = {}) => {
    try { await api[method](url, body); toast.success(t('toast.saved')); await refresh(); }
    catch (error) { toast.error(apiError(error, t)); }
  };
  return <div><PageHeading title={t('requests.title')} subtitle={t('home.subtitle')} />
    <div className="tab-bar"><button className={tab === 'sent' ? 'active' : ''} onClick={() => setTab('sent')}>{t('requests.sent')} <span>{sent.length}</span></button><button className={tab === 'received' ? 'active' : ''} onClick={() => setTab('received')}>{t('requests.received')} <span>{received.length}</span></button></div>
    {loading ? <div className="requests-list"><SkeletonCard /><SkeletonCard /></div> : (tab === 'sent' ? sent : received).length ? <div className="requests-list">{(tab === 'sent' ? sent : received).map((request) => <RequestCard key={request.id} request={request} side={tab} user={user} t={t} onAction={run} onRefresh={refresh} />)}</div> : <EmptyState>{tab === 'sent' ? t('requests.noSent') : t('requests.noReceived')}</EmptyState>}
  </div>;
}

function RequestCard({ request, side, t, onAction, onRefresh }) {
  const { i18n } = useTranslation();
  const title = i18n.language === 'hi' && request.title_hi ? request.title_hi : request.title_en;
  const person = side === 'sent' ? request.owner_name : request.borrower_name;
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const review = async () => {
    try { await api.post('/reviews', { requestId: request.id, rating: Number(rating), comment }); toast.success(t('toast.saved')); onRefresh(); }
    catch (error) { toast.error(apiError(error, t)); }
  };
  const dateText = `${request.start_date} — ${request.end_date}`;
  const canCancel = ['pending', 'accepted'].includes(request.status) || (request.status === 'paid' && request.start_date > new Date().toISOString().slice(0, 10));
  return <article className="request-card"><div className="request-card-thumb">{categoryEmoji(request.category_slug)}</div><div className="request-card-body"><div className="request-title-row"><div><Link to={`/items/${request.item_id}`}><h3>{title}</h3></Link><span>{t(side === 'sent' ? 'requests.owner' : 'requests.borrower', { defaultValue: person })}: {person}</span></div><StatusBadge status={request.status} /></div><div className="request-details"><span><ClipboardList size={14} />{dateText}</span><span>{inr.format(request.rent_per_day)}{t('common.perDay')}</span><span>{t('common.deposit')}: {inr.format(request.deposit)}</span></div>
    {request.contact_phone && <div className="contact-reveal"><strong>{t('items.ownerContact')}:</strong> <a href={`tel:${request.contact_phone}`}>{request.contact_phone}</a></div>}
    {side === 'received' && request.status === 'accepted' && request.payment_status === 'created' && request.upi_txn_ref && <div className="utr-review"><span>{t('payments.utr')}: <b>{request.upi_txn_ref}</b></span><Button variant="soft" onClick={() => onAction('/payments/confirm-upi', 'post', { requestId: request.id })}>{t('admin.confirm')}</Button></div>}
    {request.refund_status === 'pending_manual' && <span className="refund-note">{t('payments.refundPending')}</span>}
    <div className="request-actions">
      {side === 'received' && request.status === 'pending' && <><Button variant="soft" onClick={() => onAction(`/requests/${request.id}/accept`)}><Check size={15} />{t('requests.accept')}</Button><Button variant="quiet" onClick={() => onAction(`/requests/${request.id}/reject`)}>{t('requests.reject')}</Button></>}
      {side === 'sent' && request.status === 'accepted' && <Link className="button button-primary button-small" to={`/checkout/${request.id}`}>{t('requests.pay')} <ArrowRight size={15} /></Link>}
      {side === 'received' && request.status === 'paid' && <Button variant="soft" onClick={() => onAction(`/requests/${request.id}/return`)}><RefreshCw size={15} />{t('requests.return')}</Button>}
      {canCancel && <Button variant="quiet" onClick={() => onAction(`/requests/${request.id}/cancel`)}>{t('requests.cancel')}</Button>}
      {request.status === 'returned' && <ReviewForm rating={rating} setRating={setRating} comment={comment} setComment={setComment} onSubmit={review} t={t} />}
    </div>
  </div></article>;
}

function ReviewForm({ rating, setRating, comment, setComment, onSubmit, t }) {
  return <div className="review-form"><select value={rating} onChange={(event) => setRating(event.target.value)} aria-label={t('common.rating')}><option value="5">★★★★★</option><option value="4">★★★★☆</option><option value="3">★★★☆☆</option><option value="2">★★☆☆☆</option><option value="1">★☆☆☆☆</option></select><input value={comment} onChange={(event) => setComment(event.target.value)} placeholder={t('items.reportReason')} maxLength={1000} /><Button variant="soft" onClick={onSubmit}><Star size={14} />{t('common.submit')}</Button></div>;
}

export function CheckoutPage() {
  const { t } = useTranslation();
  const { requestId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [checkout, setCheckout] = useState(null);
  const [utr, setUtr] = useState('');
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const load = () => api.post('/payments/create-order', { requestId }).then(({ data }) => {
    if (data.free || data.status === 'paid') { toast.success(t('payments.success')); navigate('/requests'); return; }
    setCheckout(data);
  }).catch((error) => toast.error(apiError(error, t))).finally(() => setLoading(false));
  useEffect(() => { load(); }, [requestId]);
  const runRazorpay = async () => {
    setPaying(true);
    try {
      await loadRazorpayScript();
      const options = {
        key: checkout.keyId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: 'ShareKaro',
        description: t('payments.checkout'),
        order_id: checkout.orderId,
        prefill: { name: user?.name, email: user?.email, contact: user?.phone },
        theme: { color: '#FF7A1A' },
        handler: async (response) => {
          try {
            const { data } = await api.post('/payments/verify', { requestId: Number(requestId), ...response });
            toast.success(t('payments.success'));
            navigate(`/receipt/${data.paymentId}`);
          } catch (error) { toast.error(apiError(error, t)); }
        },
      };
      const instance = new window.Razorpay(options);
      instance.on('payment.failed', () => toast.error(t('errors.PAYMENT_INVALID')));
      instance.open();
    } catch { toast.error(t('errors.PAYMENT_CONFIG')); }
    finally { setPaying(false); }
  };
  const submitUtr = async (event) => {
    event.preventDefault();
    setPaying(true);
    try {
      await api.post('/payments/upi-confirm', { requestId: Number(requestId), upiTxnRef: utr });
      toast.success(t('payments.manual'));
      navigate('/requests');
    } catch (error) { toast.error(apiError(error, t)); }
    finally { setPaying(false); }
  };
  if (loading) return <div className="item-grid"><SkeletonCard /></div>;
  if (!checkout) return <EmptyState>{t('errors.PAYMENT_CONFIG')}</EmptyState>;
  return <div className="checkout-page"><PageHeading title={t('payments.checkout')} subtitle={t('requests.accepted')} />
    <div className="checkout-grid"><section className="checkout-details form-panel"><div className="checkout-icon"><WalletCards size={22} /></div><h2>{t('payments.breakdown')}</h2><p>{t('payments.depositNote')}</p><div className="price-breakdown"><div><span>{t('payments.rentTotal', { count: checkout.quote.days })}</span><b>{inr.format(checkout.quote.rent)}</b></div><div><span>{t('common.fee')} ({checkout.quote.feePercent}%)</span><b>{inr.format(checkout.quote.platformFee)}</b></div><div><span>{t('common.deposit')}</span><b>{inr.format(checkout.quote.deposit)}</b></div><div className="total-row"><span>{t('common.total')}</span><b>{inr.format(checkout.quote.total)}</b></div></div>
      {checkout.mode === 'upi_qr' ? <><div className="manual-label">{t('payments.manual')}</div><p>{t('payments.manualText')}</p><div className="qr-box"><QRCodeSVG value={checkout.upiLink} size={212} includeMargin /></div><a className="button button-primary button-full" href={checkout.upiLink}>{t('payments.manual')}</a><form className="utr-form" onSubmit={submitUtr}><label className="form-field"><span>{t('payments.utr')}</span><input required minLength={6} maxLength={100} value={utr} onChange={(event) => setUtr(event.target.value)} /></label><Button loading={paying} type="submit" className="button-full">{t('payments.submitUtr')} <ArrowRight size={16} /></Button></form></> : <Button className="button-full" loading={paying} onClick={runRazorpay}>{t('payments.payNow')} <ArrowRight size={16} /></Button>}
      <Link className="plain-button cancel-checkout" to="/requests">{t('common.back')}</Link></section>
      <aside className="checkout-side"><div className="safe-payment-icon">🛡️</div><h3>{t('common.verified')}</h3><p>{t('items.hidden')}</p><span className="side-rule" /><p>{t('payments.depositNote')}</p></aside>
    </div></div>;
}

export function PaymentsPage() {
  const { t, i18n } = useTranslation();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get('/payments/history').then(({ data }) => setPayments(data.payments || [])).catch(() => setPayments([])).finally(() => setLoading(false)); }, []);
  return <div><PageHeading title={t('payments.history')} />
    {loading ? <div className="requests-list"><SkeletonCard /></div> : payments.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>{t('items.titleEn')}</th><th>{t('common.total')}</th><th>{t('common.condition')}</th><th>{t('common.from')}</th><th>{t('common.details')}</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td>{i18n.language === 'hi' && payment.title_hi ? payment.title_hi : payment.title_en}</td><td>{inr.format(payment.total)}</td><td><StatusBadge status={payment.status} /></td><td>{format(new Date(payment.created_at), 'dd MMM yyyy')}</td><td><Link className="text-link" to={`/receipt/${payment.id}`}>{t('payments.receipt')} <ArrowRight size={14} /></Link></td></tr>)}</tbody></table></div> : <EmptyState>{t('common.noResults')}</EmptyState>}
  </div>;
}

export function ReceiptPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get(`/payments/${id}/receipt`).then(({ data }) => setReceipt(data.receipt)).catch(() => setReceipt(null)).finally(() => setLoading(false)); }, [id]);
  if (loading) return <div className="item-grid"><SkeletonCard /></div>;
  if (!receipt) return <EmptyState>{t('errors.PAYMENT_NOT_FOUND')}</EmptyState>;
  const title = i18n.language === 'hi' && receipt.title_hi ? receipt.title_hi : receipt.title_en;
  return <div className="receipt-page"><div className="receipt-actions"><Link className="plain-button" to="/payments">{t('common.back')}</Link><Button variant="soft" onClick={() => window.print()}><Printer size={16} />{t('payments.print')}</Button></div><article className="receipt-paper"><div className="receipt-top"><div className="brand-mark">S</div><div><strong>{t('brand')}</strong><small>{t('taglineHi')}</small></div><StatusBadge status={receipt.status} /></div><div className="receipt-title"><span>{t('payments.receipt')}</span><h1>{title}</h1><small>{t('common.city')}: {receipt.city}{receipt.area ? ` · ${receipt.area}` : ''}</small></div><div className="receipt-meta"><div><small>{t('requests.sent')}</small><b>{receipt.borrower_name}</b></div><div><small>{t('requests.received')}</small><b>{receipt.owner_name}</b></div><div><small>{t('items.startDate')}</small><b>{receipt.start_date}</b></div><div><small>{t('items.endDate')}</small><b>{receipt.end_date}</b></div><div><small>{t('common.details')}</small><b>{receipt.created_at ? format(new Date(receipt.created_at), 'dd MMM yyyy, p') : ''}</b></div><div><small>{t('payments.manual')}</small><b>{receipt.mode}</b></div></div><div className="price-breakdown"><div><span>{t('common.rent')}</span><b>{inr.format(receipt.amount_rent)}</b></div><div><span>{t('common.fee')}</span><b>{inr.format(receipt.platform_fee)}</b></div><div><span>{t('common.deposit')}</span><b>{inr.format(receipt.amount_deposit)}</b></div><div className="total-row"><span>{t('common.total')}</span><b>{inr.format(receipt.total)}</b></div></div><div className="receipt-footer">{t('tagline')}</div></article></div>;
}

export function EarningsPage() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState({ earnings: [], totals: { pending: 0, paidOut: 0 } });
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get('/payments/earnings').then(({ data: result }) => setData(result)).catch(() => {}).finally(() => setLoading(false)); }, []);
  return <div><PageHeading title={t('payments.earnings')} subtitle={t('payments.simulated')} />
    <div className="earnings-stats"><div className="earnings-stat"><span>{t('requests.pending')}</span><strong>{inr.format(data.totals.pending)}</strong></div><div className="earnings-stat"><span>{t('admin.paidOut')}</span><strong>{inr.format(data.totals.paidOut)}</strong></div></div>
    {loading ? <div className="requests-list"><SkeletonCard /></div> : data.earnings.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>{t('items.titleEn')}</th><th>{t('common.rent')}</th><th>{t('common.condition')}</th></tr></thead><tbody>{data.earnings.map((earning) => <tr key={earning.id}><td>{i18n.language === 'hi' && earning.title_hi ? earning.title_hi : earning.title_en}</td><td>{inr.format(earning.amount)}</td><td><StatusBadge status={earning.status} /></td></tr>)}</tbody></table></div> : <EmptyState>{t('common.noResults')}</EmptyState>}
  </div>;
}

function loadRazorpayScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error('CHECKOUT_LOAD_FAILED'));
    document.body.appendChild(script);
  });
}

function categoryEmoji(slug) {
  return { books: '📚', electronics: '🔌', tools: '🛠️', sports: '🏸', stationery: '✏️', kitchen: '🍲', 'lab-equipment': '🧪', others: '🎒' }[slug] || '✨';
}
