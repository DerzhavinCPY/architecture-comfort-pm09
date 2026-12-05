import { lazy, Suspense } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import PageErrorBoundary from '../shared/ui/PageErrorBoundary.jsx';

const HomePage = lazy(() => import('../modules/home/index.jsx'));
const CalculatorPage = lazy(() => import('../modules/calculator/index.jsx'));
const ServicesPage = lazy(() => import('../modules/services/index.jsx'));
const AboutPage = lazy(() => import('../modules/about/index.jsx'));
const ContactsPage = lazy(() => import('../modules/contacts/index.jsx'));

export default function AppRoutes({ content }) {
  const { pathname } = useLocation();
  return (
    <PageErrorBoundary key={pathname} showHomeLink={pathname !== '/'}>
    <Suspense fallback={<div className="container app-status" role="status"><span className="app-spinner" aria-hidden="true" /><p>Открываем страницу…</p></div>}>
      <Routes>
        <Route path="/" element={<HomePage content={content} />} />
        <Route path="/calculator" element={<CalculatorPage />} />
        <Route path="/services" element={<ServicesPage content={content} />} />
        <Route path="/about" element={<AboutPage content={content} />} />
        <Route path="/contacts" element={<ContactsPage content={content} />} />
        <Route path="*" element={<div className="container app-status"><p className="eyebrow">404</p><h1>Страница не найдена</h1><p>Проверьте адрес или перейдите на главную.</p><Link className="button button--primary" to="/">На главную <span aria-hidden="true">↗</span></Link></div>} />
      </Routes>
    </Suspense>
    </PageErrorBoundary>
  );
}
