import { zodResolver } from '@hookform/resolvers/zod';
import { addDays, differenceInCalendarDays, parseISO } from 'date-fns';
import { ArrowRight, Camera, Check, ChevronDown, LocateFixed, MapPin, Search, ShieldAlert, Sparkles, Star, UploadCloud } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import colleges from '../data/colleges.json';
import statesCities from '../data/india-states-cities.json';
import ItemCard from '../components/ItemCard';
import MapPreview from '../components/MapPreview';
import { Button, EmptyState, PageHeading, SkeletonCard } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api, errorKey, inr } from '../lib/api';

const categories = [
  ['books', 'books'], ['electronics', 'electronics'], ['tools', 'tools'], ['sports', 'sports'],
  ['stationery', 'stationery'], ['kitchen', 'kitchen'], ['lab-equipment', 'labEquipment'], ['others', 'others'],
];
const cities = [...new Set(statesCities.flatMap((entry) => entry.cities))].sort((a, b) => a.localeCompare(b));
const cityKey = Object.fromEntries(statesCities.flatMap(({ state, cities: stateCities }) => stateCities.map((city) => [city, state])));

function Field({ label, error, children, hint }) {
  return <label className={`form-field ${error ? 'field-error' : ''}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}{error && <small className="error-text">{error}</small>}</label>;
}

function toastApiError(error, t) {
  toast.error(t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') }));
}

function categoryName(slug, t) {
  const key = categories.find(([value]) => value === slug)?.[1] || 'others';
  return t(`category.${key}`);
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  useEffect(() => {
    api.get('/search/recommendations').then(({ data }) => setItems(data.items || [])).catch(() => setItems([])).finally(() => setLoading(false));
  }, []);
  const search = (event) => { event.preventDefault(); window.location.assign(`/search?q=${encodeURIComponent(query)}`); };
  return <div className="dashboard-page">
    <section className="dashboard-welcome"><div><span className="eyebrow"><Sparkles size={14} />{t('landing.impact')}</span><h1>{t('home.greeting', { name: user?.name?.split(' ')[0] })}</h1><p>{t('home.subtitle')}</p><form className="dashboard-search" onSubmit={search}><Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('home.searchHint')} /><button aria-label={t('common.search')}><ArrowRight size={18} /></button></form></div><div className="welcome-illustration"><div className="welcome-blob" /><span className="welcome-emoji">🧺</span><span className="welcome-floating floating-one">📚</span><span className="welcome-floating floating-two">🧮</span><span className="welcome-floating floating-three">🎾</span><div className="welcome-caption">{t('landing.cardCaption')}</div></div></section>
    <div className="quick-category-row">{categories.map(([slug, key]) => <Link key={slug} to={`/items?category=${slug}`} className="quick-category"><span>{categoryEmoji(slug)}</span><small>{t(`category.${key}`)}</small></Link>)}</div>
    <div className="content-title-row"><div><div className="eyebrow">✦ {t('home.nearby')}</div><h2>{t('home.nearby')}</h2></div><Link className="text-link" to="/items">{t('home.browseAll')} <ArrowRight size={15} /></Link></div>
    {loading ? <div className="item-grid">{[0, 1, 2, 3].map((key) => <SkeletonCard key={key} />)}</div> : items.length ? <div className="item-grid">{items.slice(0, 4).map((item, index) => <ItemCard key={item.id} item={item} index={index} />)}</div> : <EmptyState>{t('common.noResults')}</EmptyState>}
    <div className="dashboard-bottom-grid"><section className="dashboard-tip"><div className="tip-emoji">🌿</div><div><span className="eyebrow">{t('landing.impact')}</span><h3>{t('home.welcome')}</h3><Link to="/items/new" className="text-link">{t('nav.add')} <ArrowRight size={15} /></Link></div></section><section className="dashboard-map-card"><div className="map-card-heading"><div><span className="eyebrow">{t('items.openMap')}</span><h3>{user?.city}</h3></div><MapPin size={19} /></div><MapPreview city={user?.city} label={user?.city} /></section></div>
  </div>;
}

export function BrowsePage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ category: params.get('category') || '', city: params.get('city') || '', maxPrice: '', maxDistance: '', q: '', free: false, startDate: '', endDate: '' });
  const [coords, setCoords] = useState(null);
  const loadItems = (searchFilters = filters) => {
    setLoading(true);
    api.get('/items', { params: { ...searchFilters, ...coords, free: searchFilters.free || undefined } })
      .then(({ data }) => setItems(data.items || [])).catch(() => setItems([])).finally(() => setLoading(false));
  };
  useEffect(() => { loadItems(filters); }, []);
  const apply = (event) => { event.preventDefault(); const next = new URLSearchParams(); Object.entries(filters).forEach(([key, value]) => { if (value) next.set(key, String(value)); }); setParams(next); loadItems(filters); };
  const set = (key, value) => setFilters((previous) => ({ ...previous, [key]: value }));
  const locate = () => {
    if (!navigator.geolocation) return toast.error(t('common.error'));
    navigator.geolocation.getCurrentPosition((position) => { setCoords({ lat: position.coords.latitude, lng: position.coords.longitude }); }, () => toast.error(t('common.error')));
  };
  return <div><PageHeading title={t('items.title')} subtitle={t('items.subtitle')} action={<Link className="button button-primary" to="/items/new">{t('nav.add')} <ArrowRight size={16} /></Link>} />
    <form className="filter-bar" onSubmit={apply}><label className="filter-search"><Search size={16} /><input placeholder={t('items.search')} value={filters.q} onChange={(event) => set('q', event.target.value)} /></label><select aria-label={t('items.category')} value={filters.category} onChange={(event) => set('category', event.target.value)}><option value="">{t('common.all')} · {t('items.category')}</option>{categories.map(([slug, key]) => <option key={slug} value={slug}>{t(`category.${key}`)}</option>)}</select><select aria-label={t('common.city')} value={filters.city} onChange={(event) => set('city', event.target.value)}><option value="">{t('common.all')} · {t('common.city')}</option>{cities.map((city) => <option key={city}>{city}</option>)}</select><input type="number" min="0" placeholder={t('items.priceMax')} value={filters.maxPrice} onChange={(event) => set('maxPrice', event.target.value)} /><input type="date" aria-label={t('items.startDate')} value={filters.startDate} onChange={(event) => set('startDate', event.target.value)} /><input type="date" aria-label={t('items.endDate')} min={filters.startDate} value={filters.endDate} onChange={(event) => set('endDate', event.target.value)} /><input type="number" min="1" placeholder={t('items.maxDistance')} value={filters.maxDistance} onChange={(event) => set('maxDistance', event.target.value)} /><Button type="button" variant="soft" onClick={locate}><MapPin size={15} />{t('items.useLocation')}</Button><label className="check-filter"><input type="checkbox" checked={filters.free} onChange={(event) => set('free', event.target.checked)} />{t('items.freeOnly')}</label><Button type="submit">{t('items.apply')}</Button></form>
    {loading ? <div className="item-grid">{[0, 1, 2, 3].map((key) => <SkeletonCard key={key} />)}</div> : items.length ? <div className="item-grid">{items.map((item, index) => <ItemCard key={item.id} item={item} index={index} />)}</div> : <EmptyState>{t('items.empty')}</EmptyState>}
  </div>;
}

export function ItemDetailPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState(localDate(new Date()));
  const [endDate, setEndDate] = useState(localDate(addDays(new Date(), 1)));
  const [reason, setReason] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => { api.get(`/items/${id}`).then(({ data }) => { setItem(data.item); setReviews(data.reviews || []); }).catch(() => setItem(null)).finally(() => setLoading(false)); }, [id]);
  const days = startDate && endDate ? Math.max(1, differenceInCalendarDays(parseISO(endDate), parseISO(startDate)) + 1) : 1;
  const rent = Number(item?.rent_per_day || 0) * days;
  const fee = Number((rent * 0.05).toFixed(2));
  const title = item && i18n.language === 'hi' && item.title_hi ? item.title_hi : item?.title_en;
  const image = item?.has_image ? `${import.meta.env.VITE_API_URL || '/api'}/items/${item.id}/image` : null;
  const request = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/requests', { itemId: item.id, startDate, endDate });
      localStorage.setItem(`sharekaro_quote_${data.id}`, JSON.stringify(data.quote));
      toast.success(t('items.requested'));
      navigate('/requests');
    } catch (error) { toastApiError(error, t); }
    finally { setSubmitting(false); }
  };
  const report = async () => {
    if (!reason.trim()) return;
    try { await api.post('/reports', { itemId: item.id, userId: item.owner_id, reason }); toast.success(t('items.reportSent')); setShowReport(false); }
    catch (error) { toastApiError(error, t); }
  };
  const block = async () => {
    try { await api.post('/blocks', { userId: item.owner_id }); toast.success(t('toast.saved')); }
    catch (error) { toastApiError(error, t); }
  };
  if (loading) return <div className="detail-skeleton"><SkeletonCard /><SkeletonCard /></div>;
  if (!item) return <EmptyState>{t('errors.ITEM_NOT_FOUND')}</EmptyState>;
  const categoryKey = item.category_slug === 'lab-equipment' ? 'labEquipment' : item.category_slug;
  return <div className="detail-page"><Link className="back-link" to="/items"><ArrowRight className="back-arrow" size={15} />{t('nav.browse')}</Link><div className="detail-grid">
    <section className="detail-main"><div className="detail-image">{image ? <img src={image} alt={title} /> : <div className={`item-placeholder placeholder-${item.category_slug}`}><span>{categoryEmoji(item.category_slug)}</span></div>}<span className="availability-pill">{t('common.available')}</span></div><div className="detail-description"><div className="item-category">{t(`category.${categoryKey}`)}</div><h1>{title}</h1><p>{item.description}</p><div className="detail-owner"><img src={`https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(item.owner_name)}`} alt={item.owner_name} /><div><strong>{item.owner_name}</strong><span><Star size={14} fill="currentColor" />{Number(item.owner_rating).toFixed(1)} · {item.review_count} {t('common.rating')}</span></div><span className="verified-tag">✓ {t('common.verified')}</span></div><div className="detail-meta-grid"><div><span>{t('common.condition')}</span><b>{t(`items.condition${item.item_condition === 'like_new' ? 'LikeNew' : item.item_condition[0].toUpperCase() + item.item_condition.slice(1)}`)}</b></div><div><span>{t('common.city')}</span><b>{[item.area, item.city].filter(Boolean).join(', ')}</b></div><div><span>{t('common.from')}</span><b>{item.available_from || t('common.available')}</b></div><div><span>{t('common.till')}</span><b>{item.available_till || t('common.available')}</b></div></div>
      <h3 className="section-subheading">{t('items.map')}</h3><MapPreview lat={item.lat} lng={item.lng} city={item.city} label={item.area || item.city} />
      <div className="contact-privacy">{item.owner_phone ? <><strong>{t('items.ownerContact')}</strong><a href={`tel:${item.owner_phone}`}>{item.owner_phone}</a><span>{item.pickup_address}</span></> : <span>{t('items.hidden')}</span>}</div>
      <div className="safety-actions"><button className="plain-button" onClick={() => setShowReport((value) => !value)}><ShieldAlert size={15} />{t('items.report')}</button><button className="plain-button" onClick={block}>{t('items.block')}</button></div>
      {showReport && <div className="report-box"><label className="form-field"><span>{t('items.reportReason')}</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} /></label><Button onClick={report}>{t('common.submit')}</Button></div>}
      {reviews.length > 0 && <div className="review-list"><h3>{t('common.rating')}</h3>{reviews.map((review) => <article key={`${review.reviewer_name}-${review.created_at}`}><strong>{review.reviewer_name}</strong><span><Star size={13} fill="currentColor" /> {review.rating}</span><p>{review.comment}</p></article>)}</div>}
      </div>
    </section>
    <aside className="booking-card"><div className="booking-price"><strong>{Number(item.rent_per_day) === 0 ? t('common.freeLabel') : inr.format(item.rent_per_day)}</strong>{Number(item.rent_per_day) > 0 && <small>{t('common.perDay')}</small>}</div><div className="booking-deposit"><span>{t('common.deposit')}</span><b>{inr.format(item.deposit)}</b></div>
      {item.owner_id === user?.id ? <div className="owner-notice"><Check size={18} />{t('items.myItems')}</div> : <form onSubmit={request}><h3>{t('items.requestTitle')}</h3><Field label={t('items.startDate')}><input required type="date" min={localDate(new Date())} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></Field><Field label={t('items.endDate')}><input required type="date" min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></Field><div className="price-breakdown compact"><div><span>{t('payments.rentTotal', { count: days })}</span><b>{inr.format(rent)}</b></div><div><span>{t('common.fee')}</span><b>{inr.format(fee)}</b></div><div><span>{t('common.deposit')}</span><b>{inr.format(item.deposit)}</b></div><div className="total-row"><span>{t('common.total')}</span><b>{inr.format(rent + fee + Number(item.deposit))}</b></div></div><Button className="button-full" loading={submitting} type="submit">{t('items.request')} <ArrowRight size={16} /></Button><small className="booking-note">{t('requests.pending')}</small></form>}
    </aside>
  </div></div>;
}

export function AddItemPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [coords, setCoords] = useState(null);
  const schema = z.object({
    titleEn: z.string().min(2).max(180), titleHi: z.string().max(180).optional(), category: z.string().min(1),
    description: z.string().min(8).max(4000), rentPerDay: z.coerce.number().min(0), deposit: z.coerce.number().min(0),
    condition: z.enum(['new', 'like_new', 'good', 'fair']), city: z.string().min(2), state: z.string().optional(), area: z.string().optional(),
    pickupAddress: z.string().min(5).max(300), pincode: z.string().regex(/^\d{6}$/).optional().or(z.literal('')),
    availableFrom: z.string().optional(), availableTill: z.string().optional(),
  });
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { city: user?.city || '', rentPerDay: 0, deposit: 0, condition: 'good', category: 'books' } });
  const pin = watch('pincode');
  const city = watch('city');
  const area = watch('area');
  const onPhoto = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error(t('items.photo')); return; }
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };
  const lookupPin = async () => {
    if (!/^\d{6}$/.test(pin || '')) return;
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
      const data = await response.json();
      const office = data?.[0]?.PostOffice?.[0];
      if (office) { setValue('city', office.District || office.Block, { shouldValidate: true }); setValue('area', office.Block || office.Name); setValue('state', office.State || ''); toast.success(t('items.pinFilled')); }
    } catch { toast.error(t('common.error')); }
  };
  const useLocation = () => {
    if (!navigator.geolocation) return toast.error(t('common.error'));
    navigator.geolocation.getCurrentPosition((position) => { setCoords({ lat: position.coords.latitude, lng: position.coords.longitude }); toast.success(t('items.located')); }, () => toast.error(t('common.error')));
  };
  const geocode = async () => {
    if (!city) return toast.error(t('errors.INVALID_INPUT'));
    try {
      const { data } = await api.post('/location/geocode', { city, area, pincode: pin });
      if (!data.found) return toast.error(t('common.noResults'));
      setCoords({ lat: data.lat, lng: data.lng });
      toast.success(t('items.located'));
    } catch { toast.error(t('common.error')); }
  };
  const suggestCategory = async () => {
    if (!photo) return toast.error(t('items.photo'));
    const form = new FormData(); form.append('image', photo);
    try {
      const { data } = await api.post('/items/classify-image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      if (data.category && categories.some(([slug]) => slug === data.category)) setValue('category', data.category);
      toast.success(t(`category.${categories.find(([, key]) => key === data.category)?.[1] || 'others'}`));
    } catch { toast.error(t('common.error')); }
  };
  const submit = async (values) => {
    const form = new FormData();
    Object.entries(values).forEach(([key, value]) => value !== undefined && form.append(key, value));
    if (photo) form.append('photo', photo);
    if (coords) { form.append('lat', coords.lat); form.append('lng', coords.lng); }
    try {
      await api.post('/items', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(t('items.added'));
      navigate('/items/mine');
    } catch (error) { toastApiError(error, t); }
  };
  return <div><PageHeading title={t('items.addTitle')} subtitle={t('items.addSubtitle')} />
    <form className="listing-form" onSubmit={handleSubmit(submit)}>
      <section className="form-panel"><h2>{t('items.titleEn')}</h2><div className="form-grid-two"><Field label={t('items.titleEn')} error={errors.titleEn && t('errors.INVALID_INPUT')}><input {...register('titleEn')} /></Field><Field label={t('items.titleHi')}><input {...register('titleHi')} /></Field></div>
        <div className="form-grid-two"><Field label={t('items.category')} error={errors.category && t('errors.INVALID_INPUT')}><select {...register('category')}>{categories.map(([slug, key]) => <option key={slug} value={slug}>{t(`category.${key}`)}</option>)}</select></Field><Field label={t('common.condition')}><select {...register('condition')}><option value="new">{t('items.conditionNew')}</option><option value="like_new">{t('items.conditionLikeNew')}</option><option value="good">{t('items.conditionGood')}</option><option value="fair">{t('items.conditionFair')}</option></select></Field></div>
        <Field label={t('items.description')} error={errors.description && t('errors.INVALID_INPUT')}><textarea rows={4} {...register('description')} /></Field>
        <div className="form-grid-two"><Field label={t('items.rent')} error={errors.rentPerDay && t('errors.INVALID_INPUT')}><input type="number" min="0" step="1" {...register('rentPerDay')} /></Field><Field label={t('items.deposit')} error={errors.deposit && t('errors.INVALID_INPUT')}><input type="number" min="0" step="1" {...register('deposit')} /></Field></div>
      </section>
      <section className="form-panel"><h2>{t('items.availability')}</h2><div className="form-grid-two"><Field label={t('common.city')} error={errors.city && t('errors.INVALID_INPUT')}><input list="india-cities" {...register('city')} /><datalist id="india-cities">{cities.map((city) => <option key={city} value={city}>{cityKey[city]}</option>)}</datalist></Field><Field label={t('common.state')}><input list="india-states" {...register('state')} /><datalist id="india-states">{statesCities.map(({ state }) => <option key={state}>{state}</option>)}</datalist></Field><Field label={t('common.area')}><input {...register('area')} /></Field></div>
        <div className="form-grid-two"><Field label={t('items.pin')} error={errors.pincode && t('errors.INVALID_INPUT')} hint={t('items.pinHint')}><div className="input-with-button"><input inputMode="numeric" maxLength={6} {...register('pincode')} /><button type="button" onClick={lookupPin}><ChevronDown size={16} /></button></div></Field><Field label={t('items.pickup')} error={errors.pickupAddress && t('errors.INVALID_INPUT')}><input {...register('pickupAddress')} /></Field></div>
        <div className="location-actions"><Button type="button" variant="soft" onClick={useLocation}><LocateFixed size={16} />{t('items.useLocation')}</Button><Button type="button" variant="soft" onClick={geocode}><MapPin size={16} />{t('items.geocode')}</Button><span>{coords ? t('items.located') : t('items.openMap')}</span></div>
        <div className="form-grid-two"><Field label={t('common.from')}><input type="date" {...register('availableFrom')} /></Field><Field label={t('common.till')}><input type="date" {...register('availableTill')} /></Field></div>
      </section>
      <section className="form-panel upload-panel"><h2>{t('items.photo')}</h2><label className="upload-drop">{preview ? <img src={preview} alt={t('items.photo')} /> : <><UploadCloud size={30} /><span>{t('items.photo')}</span><small>{t('items.photo')}</small></>}<input type="file" accept="image/*" onChange={onPhoto} /></label><div className="upload-actions"><Button type="button" variant="soft" onClick={suggestCategory}><Sparkles size={16} />{t('items.suggest')}</Button>{photo && <span><Camera size={15} />{photo.name}</span>}</div></section>
      <div className="form-submit-row"><p>{t('items.hidden')}</p><Button loading={isSubmitting} type="submit">{t('common.submit')} <ArrowRight size={17} /></Button></div>
    </form>
  </div>;
}

export function SearchPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [items, setItems] = useState([]);
  const [intent, setIntent] = useState({});
  const [loading, setLoading] = useState(false);
  const search = async (event) => {
    event?.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setParams({ q: query });
    try { const { data } = await api.post('/search', { query }); setItems(data.items || []); setIntent(data.intent || {}); }
    catch { setItems([]); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (query) search(); }, []);
  return <div><PageHeading title={t('search.title')} subtitle={t('search.subtitle')} />
    <form className="smart-search-form" onSubmit={search}><Sparkles size={20} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('search.placeholder')} /><Button type="submit" loading={loading}>{t('common.search')} <ArrowRight size={16} /></Button></form>
    {Object.keys(intent).length > 0 && <div className="intent-strip"><span>{t('search.intent')}</span>{intent.duration_days && <b>{t('search.duration', { count: intent.duration_days })}</b>}{intent.free && <b>{t('search.freeIntent')}</b>}{intent.max_price && <b>{t('search.max', { amount: intent.max_price })}</b>}{intent.near_me && <b>{t('search.near')}</b>}</div>}
    <div className="content-title-row"><h2>{t('search.results')}</h2></div>
    {loading ? <div className="item-grid">{[0, 1, 2].map((key) => <SkeletonCard key={key} />)}</div> : items.length ? <div className="item-grid">{items.map((item, index) => <ItemCard key={item.id} item={item} index={index} />)}</div> : <EmptyState>{query ? t('items.empty') : t('home.welcome')}</EmptyState>}
  </div>;
}

export function MyItemsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const refresh = () => api.get('/items/mine').then(({ data }) => setItems(data.items || [])).catch(() => setItems([])).finally(() => setLoading(false));
  useEffect(() => { refresh(); }, []);
  const remove = async (id) => { try { await api.delete(`/items/${id}`); toast.success(t('toast.saved')); refresh(); } catch (error) { toastApiError(error, t); } };
  return <div><PageHeading title={t('items.myItems')} action={<Link className="button button-primary" to="/items/new">{t('nav.add')} <ArrowRight size={16} /></Link>} />
    {loading ? <div className="item-grid">{[0, 1, 2].map((key) => <SkeletonCard key={key} />)}</div> : items.length ? <div className="item-grid">{items.map((item, index) => <div key={item.id}><ItemCard item={item} index={index} />{item.is_available ? <button className="plain-button remove-item" onClick={() => remove(item.id)}>{t('common.cancel')}</button> : <span className="status-badge status-cancelled">{t('common.unavailable')}</span>}</div>)}</div> : <EmptyState>{t('common.noResults')}</EmptyState>}
  </div>;
}

export function ProfilePage() {
  const { t } = useTranslation();
  const { user, updateUser } = useAuth();
  const profileSchema = z.object({ name: z.string().min(2), phone: z.string().regex(/^\+?91[6-9]\d{9}$/), city: z.string().min(2), college: z.string().min(2) });
  const passwordSchema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(72) });
  const profile = useForm({ resolver: zodResolver(profileSchema), defaultValues: { name: user?.name || '', phone: user?.phone || '', city: user?.city || '', college: user?.college || '' } });
  const password = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: '', newPassword: '' } });
  const saveProfile = async (values) => {
    try { const { data } = await api.put('/auth/profile', values); updateUser(data.user); toast.success(t('profile.updated')); }
    catch (error) { toastApiError(error, t); }
  };
  const savePassword = async (values) => {
    try { const { data } = await api.post('/auth/change-password', values); toast.success(t(`errors.${data.code}`, { defaultValue: t('errors.PASSWORD_UPDATED') })); password.reset(); }
    catch (error) { toastApiError(error, t); }
  };
  return <div><PageHeading title={t('profile.title')} subtitle={user?.email} /><div className="profile-grid"><form className="form-panel" onSubmit={profile.handleSubmit(saveProfile)}><h2>{t('profile.edit')}</h2><Field label={t('auth.name')}><input {...profile.register('name')} /></Field><Field label={t('auth.phone')}><input {...profile.register('phone')} /></Field><div className="form-grid-two"><Field label={t('auth.city')}><input list="profile-cities" {...profile.register('city')} /><datalist id="profile-cities">{cities.map((city) => <option key={city}>{city}</option>)}</datalist></Field><Field label={t('auth.college')}><input list="profile-colleges" {...profile.register('college')} /><datalist id="profile-colleges">{colleges.map((college) => <option key={college}>{college}</option>)}</datalist></Field></div><Button loading={profile.formState.isSubmitting} type="submit">{t('common.save')}</Button></form>
    <form className="form-panel" onSubmit={password.handleSubmit(savePassword)}><h2>{t('profile.changePassword')}</h2><Field label={t('profile.currentPassword')}><input type="password" autoComplete="current-password" {...password.register('currentPassword')} /></Field><Field label={t('auth.newPassword')} hint={t('auth.passwordHelp')}><input type="password" autoComplete="new-password" {...password.register('newPassword')} /></Field><Button loading={password.formState.isSubmitting} type="submit">{t('profile.changePassword')}</Button></form></div></div>;
}

function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function categoryEmoji(slug) {
  return { books: '📚', electronics: '🔌', tools: '🛠️', sports: '🏸', stationery: '✏️', kitchen: '🍲', 'lab-equipment': '🧪', others: '🎒' }[slug] || '✨';
}
