import { Link } from 'react-router-dom';
import { navigationItems } from './navigation.js';

export default function Footer({ company }) {
  return (
    <footer className="site-footer">
      <div className="container site-footer__grid">
        <div className="site-footer__intro">
          <Link className="site-footer__brand" to="/">{company?.logoText || 'Архитектура Комфорта'}</Link>
          <p>Проектирование, строительство и отделка.<br />От идеи — к пространству для жизни.</p>
          <Link className="site-footer__cta" to="/calculator">Рассчитать стоимость <span aria-hidden="true">↗</span></Link>
        </div>
        <nav className="site-footer__nav" aria-label="Навигация в подвале">
          <h2>Разделы сайта</h2>
          {navigationItems.map(item => <Link key={item.to} to={item.to}>{item.label}</Link>)}
        </nav>
        <div className="site-footer__contacts">
          <h2>Свяжитесь с нами</h2>
          {company?.phone && <a href={`tel:${company.phone.replace(/[^\d+]/g, '')}`}>{company.phone}</a>}
          {company?.email && <a href={`mailto:${company.email}`}>{company.email}</a>}
          {company?.address && <p>{company.address}</p>}
          {company?.hours?.length > 0 && <ul>{company.hours.map(hour => <li key={hour}>{hour}</li>)}</ul>}
        </div>
      </div>
      <div className="container site-footer__bottom"><span>© {new Date().getFullYear()} {company?.name || 'Архитектура Комфорта'}</span><span>Строим пространство для вашей жизни</span></div>
    </footer>
  );
}
