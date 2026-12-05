import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { navigationItems } from './navigation.js';

export default function Header({ company }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => { setMenuOpen(false); }, [pathname]);

  function closeOnEscape(event) {
    if (event.key === 'Escape' && menuOpen) {
      setMenuOpen(false);
      menuButton.current?.focus();
    }
  }

  function selectPage(to) {
    if (to === pathname && menuOpen && menuButton.current?.getClientRects().length) {
      menuButton.current.focus();
    }
    setMenuOpen(false);
  }

  return (
    <header className="site-header" onKeyDown={closeOnEscape}>
      <div className="container site-header__inner">
        <Link className="site-brand" to="/" aria-label={`${company?.name || 'Архитектура Комфорта'} — главная`} onClick={() => setMenuOpen(false)}>
          <span className="site-brand__mark" aria-hidden="true"><span /></span>
          <span className="site-brand__text">{company?.logoText || 'Архитектура Комфорта'}<small>Проектирование и строительство</small></span>
        </Link>
        <button ref={menuButton} className="site-menu-button" type="button" aria-expanded={menuOpen} aria-controls="site-navigation" onClick={() => setMenuOpen(value => !value)}>
          <span>{menuOpen ? 'Закрыть' : 'Меню'}</span><span className={menuOpen ? 'site-menu-icon is-open' : 'site-menu-icon'} aria-hidden="true"><i /><i /></span>
        </button>
        <nav id="site-navigation" className={`site-navigation${menuOpen ? ' is-open' : ''}`} aria-label="Основная навигация">
          {navigationItems.map(item => <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={() => selectPage(item.to)}>{item.label}</NavLink>)}
        </nav>
        {company?.phone && <a className="site-header__phone" href={`tel:${company.phone.replace(/[^\d+]/g, '')}`}>{company.phone}<span>Обсудить ваш проект ↗</span></a>}
      </div>
    </header>
  );
}
