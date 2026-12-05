import React from 'react';
import { Link } from 'react-router-dom';
import ServiceList from './ui/ServiceList.jsx';
import Gallery from './ui/Gallery.jsx';
import './services.css';

export default function ServicesPage({ content }) {
  const services = Array.isArray(content?.services) ? content.services : [];
  const gallery = Array.isArray(content?.gallery) ? content.gallery : [];

  return (
    <div className="services-page">
      <header className="services-header">
        <p className="services-eyebrow">От проекта до отделки</p>
        <h1>Услуги</h1>
        <p className="services-lead">
          Строительство домов под ключ, проектирование, отделка и ремонт.
          Консультации и поддержка на каждом этапе создания вашего дома.
        </p>
      </header>

      <ServiceList services={services} />

      <aside className="services-calculator" aria-labelledby="services-calculator-heading">
        <div>
          <h2 id="services-calculator-heading">Узнайте предварительную стоимость</h2>
          <p>
            Выберите площадь и количество этажей, фундамент, материал стен,
            крышу и дополнительные опции в калькуляторе строительства.
          </p>
        </div>
        <Link className="services-calculator-link" to="/calculator">
          Перейти к калькулятору
        </Link>
      </aside>

      <Gallery items={gallery} />
    </div>
  );
}
