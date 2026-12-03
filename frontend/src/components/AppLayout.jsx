import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BookOpen, Boxes, BarChart3, UserCircle2, Compass, Home, LogOut, Menu, PackagePlus, Search, Shield, WalletCards, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import LanguageToggle from './LanguageToggle';
import ThemeToggle from './ThemeToggle';
import { api } from '../lib/api';

const navItems = [
  { to: '/app', key: 'home', icon: Home },
  { to: '/items', key: 'browse', icon: Compass },
  { to: '/search', key: 'search', icon: Search },
  { to: '/items/new', key: 'add', icon: PackagePlus },
  { to: '/items/mine', key: 'myItems', icon: Boxes },
  { to: '/requests', key: 'requests', icon: BookOpen },
  { to: '/payments', key: 'history', icon: WalletCards },
  { to: '/earnings', key: 'earnings', icon: BarChart3 },
  { to: '/profile', key: 'profile', icon: UserCircle2 },
];

export default function AppLayout() {
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const links = [...navItems, ...(user?.role === 'admin' ? [{ to: '/admin', key: 'admin', icon: Shield }] : [])];
  const avatar = user?.avatar_url || `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(user?.name || 'ShareKaro')}`;

  const doLogout = async () => {
    signOut();
    navigate('/login');
  };

  const sideNav = <>
    <div className="sidebar-brand"><div className="brand-mark">S</div><div><strong>{t('brand')}</strong><small>{t('taglineHi')}</small></div></div>
    <div className="sidebar-label">{t('nav.home')}</div>
    <nav className="sidebar-links">
      {links.map(({ to, key, icon: Icon }) => <NavLink key={to} to={to} end={to === '/app'} onClick={() => setMobileOpen(false)} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
        <Icon size={18} strokeWidth={1.8} /><span>{t(`nav.${key}`)}</span>{key === 'add' && <span className="side-plus">+</span>}
      </NavLink>)}
    </nav>
    <div className="sidebar-bottom"><div className="sidebar-help"><span>🌱</span><p>{t('landing.impact')}</p></div><button className="side-link logout-link" onClick={doLogout}><LogOut size={18} /><span>{t('nav.logout')}</span></button></div>
  </>;

  return <div className="app-layout">
    <aside className="sidebar">{sideNav}</aside>
    {mobileOpen && <div className="mobile-nav-backdrop" onClick={() => setMobileOpen(false)}><aside className="mobile-sidebar" onClick={(event) => event.stopPropagation()}>{sideNav}</aside></div>}
    <div className="app-main">
      <header className="topbar">
        <button className="icon-button mobile-menu" onClick={() => setMobileOpen((value) => !value)} aria-label={t('common.filter')}>{mobileOpen ? <X size={20} /> : <Menu size={20} />}</button>
        <form className="top-search" onSubmit={(event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('q'); navigate(`/search?q=${encodeURIComponent(value)}`); }}>
          <Search size={17} /><input name="q" placeholder={t('home.quickSearch')} /><span>⌘ K</span>
        </form>
        <div className="topbar-actions"><ThemeToggle /><LanguageToggle /><button className="profile-chip" onClick={() => navigate('/profile')}><img src={avatar} alt={user?.name || t('nav.profile')} onError={(event) => { event.currentTarget.style.display = 'none'; }} /><span>{user?.name?.split(' ')[0]}</span></button></div>
      </header>
      <main className="page-main"><Outlet /></main>
      <nav className="mobile-bottom-nav">{links.slice(0, 4).map(({ to, key, icon: Icon }) => <NavLink key={to} to={to} end={to === '/app'} className={({ isActive }) => isActive ? 'active' : ''}><Icon size={19} /><small>{t(`nav.${key}`)}</small></NavLink>)}</nav>
    </div>
  </div>;
}
