import { motion } from 'framer-motion';
import { MapPin, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { inr } from '../lib/api';

const categoryIcon = { books: '📚', electronics: '🔌', tools: '🛠️', sports: '🏸', stationery: '✏️', kitchen: '🍲', 'lab-equipment': '🧪', others: '🎒' };

export default function ItemCard({ item, index = 0 }) {
  const { t, i18n } = useTranslation();
  const itemTitle = i18n.language === 'hi' && item.title_hi ? item.title_hi : item.title_en;
  const categoryKey = item.category_slug === 'lab-equipment' ? 'labEquipment' : item.category_slug;
  const location = item.distance_km !== null && item.distance_km !== undefined
    ? `${Number(item.distance_km).toFixed(1)} ${t('common.distance')}`
    : [item.area, item.city, item.state].filter(Boolean).join(', ');
  const image = item.has_image ? `${import.meta.env.VITE_API_URL || '/api'}/items/${item.id}/image` : null;
  return <motion.article className="item-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.04, 0.25) }} whileHover={{ y: -5 }}>
    <Link to={`/items/${item.id}`} className="item-image-wrap">
      {image ? <img className="item-image" src={image} alt={itemTitle} loading="lazy" /> : <div className={`item-placeholder placeholder-${item.category_slug}`}><span>{categoryIcon[item.category_slug] || '✨'}</span></div>}
      <span className={`availability-pill ${item.is_available === 0 ? 'off' : ''}`}>{item.is_available === 0 ? t('common.unavailable') : t('common.available')}</span>
    </Link>
    <div className="item-content">
      <div className="item-category">{t(`category.${categoryKey}`, item.category_en)}</div>
      <Link className="item-title" to={`/items/${item.id}`}>{itemTitle}</Link>
      <div className="item-meta"><span><MapPin size={13} />{location}</span><span><Star size={13} fill="currentColor" />{Number(item.owner_rating || 0).toFixed(1)}</span></div>
      <div className="item-card-footer"><div><strong>{Number(item.rent_per_day) === 0 ? t('common.freeLabel') : inr.format(item.rent_per_day)}</strong>{Number(item.rent_per_day) !== 0 && <small>{t('common.perDay')}</small>}</div><div className="deposit-mini">{t('common.deposit')}<b>{inr.format(item.deposit)}</b></div></div>
    </div>
  </motion.article>;
}
