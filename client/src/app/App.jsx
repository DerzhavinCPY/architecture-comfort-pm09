import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Header from '../shared/ui/Header.jsx';
import Footer from '../shared/ui/Footer.jsx';
import { getContent } from '../shared/api/content.js';
import AppRoutes from './routes.jsx';

const pageTitles = { '/': 'Строительство домов', '/calculator': 'Калькулятор стоимости', '/services': 'Наши услуги', '/about': 'О нас', '/contacts': 'Контакты' };

export default function App() {
  const [content, setContent] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const mainRef = useRef(null);

  useEffect(() => {
    let active = true;
    setError('');
    getContent().then(data => {
      if (!data?.company || !Array.isArray(data.services) || !Array.isArray(data.reviews) || !Array.isArray(data.gallery)) {
        throw new Error('Не удалось получить содержимое сайта. Повторите попытку.');
      }
      if (active) setContent(data);
    }).catch(reason => {
      if (active) setError(reason.message || 'Не удалось загрузить содержимое сайта.');
    });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    document.title = `${pageTitles[pathname] || 'Страница не найдена'} — Архитектура Комфорта`;
    if (previousPath.current !== pathname) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      mainRef.current?.focus({ preventScroll: true });
      previousPath.current = pathname;
    }
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main-content">Перейти к содержимому</a>
      <Header company={content?.company} />
      <main id="main-content" ref={mainRef} tabIndex={-1}>
        {content ? <AppRoutes content={content} /> : error ? (
          <div className="container app-status" role="alert">
            <p className="eyebrow">Не удалось загрузить сайт</p><h1>Попробуем ещё раз?</h1><p>{error}</p>
            <button type="button" className="button button--primary" onClick={() => setAttempt(value => value + 1)}>Повторить загрузку <span aria-hidden="true">↻</span></button>
          </div>
        ) : <div className="container app-status" role="status"><span className="app-spinner" aria-hidden="true" /><p>Загружаем информацию о компании…</p></div>}
      </main>
      <Footer company={content?.company} />
    </>
  );
}
