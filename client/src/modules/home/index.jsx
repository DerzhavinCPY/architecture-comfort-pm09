import { Link } from 'react-router-dom';
import './home.css';

export default function HomePage({ content }) {
  const { company, services = [], reviews = [], heroImage } = content ?? {};
  const { description, phone, email, address, hours = [] } = company ?? {};

  return (
    <div className="home-page">
      <div className="container">
        <section
          className={heroImage ? 'home-hero home-hero--with-image' : 'home-hero'}
          aria-labelledby="home-title"
        >
          <div className="home-hero-content">
            <h1 id="home-title">Строительство домов под ключ</h1>
            <p>
              От проекта и фундамента до отделки. Узнайте предварительную
              стоимость дома по своим параметрам.
            </p>
            <Link className="button home-hero-action" to="/calculator">
              Рассчитать стоимость <span aria-hidden="true">↗</span>
            </Link>
          </div>
          {heroImage && (
            <img
              className="home-hero-image"
              src={heroImage}
              alt="Светлый двухэтажный дом с плоской крышей"
              width="1024"
              height="683"
              fetchPriority="high"
            />
          )}
        </section>

        {description && (
          <section className="home-section home-company" aria-labelledby="home-company-title">
            <h2 className="section-title" id="home-company-title">О компании</h2>
            <div className="home-company-content">
              <p>{description}</p>
              <Link className="home-text-link" to="/about">
                Подробнее о компании <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </section>
        )}

        {services.length > 0 && (
          <section className="home-section" aria-labelledby="home-services-title">
            <div className="home-section-heading">
              <h2 className="section-title" id="home-services-title">Услуги</h2>
              <Link className="home-text-link" to="/services">
                Все услуги <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <ul className="home-services">
              {services.map((service) => (
                <li className="home-service" key={service.id}>
                  <h3>{service.title}</h3>
                  <p>{service.intro.trim().replace(/:$/, '.')}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {reviews.length > 0 && (
          <section className="home-section" aria-labelledby="home-reviews-title">
            <h2 className="section-title" id="home-reviews-title">Отзывы клиентов</h2>
            <div className="home-reviews">
              {reviews.map((review) => (
                <figure className="home-review" key={review.id}>
                  <blockquote>
                    <p>{review.text}</p>
                  </blockquote>
                  <figcaption>{review.author}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {(phone || email || address || hours.length > 0) && (
          <section className="home-section home-contact" aria-labelledby="home-contact-title">
            <div className="home-section-heading">
              <h2 className="section-title" id="home-contact-title">Контакты</h2>
              <Link className="home-text-link" to="/contacts">
                Написать нам <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <address className="home-contact-address">
              <dl className="home-contact-details">
                {phone && (
                  <div>
                    <dt>Телефон</dt>
                    <dd><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></dd>
                  </div>
                )}
                {email && (
                  <div>
                    <dt>Электронная почта</dt>
                    <dd><a href={`mailto:${email}`}>{email}</a></dd>
                  </div>
                )}
                {address && (
                  <div>
                    <dt>Адрес</dt>
                    <dd>{address}</dd>
                  </div>
                )}
                {hours.length > 0 && (
                  <div>
                    <dt>Часы работы</dt>
                    <dd>
                      <ul className="home-contact-hours">
                        {hours.map((entry) => <li key={entry}>{entry}</li>)}
                      </ul>
                    </dd>
                  </div>
                )}
              </dl>
            </address>
          </section>
        )}
      </div>
    </div>
  );
}
