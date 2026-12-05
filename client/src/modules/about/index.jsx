import { Link } from "react-router-dom";
import "./about.css";

function Paragraphs({ text }) {
  return text
    .split(/\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => <p key={paragraph}>{paragraph}</p>);
}

export default function AboutPage({ content }) {
  const { company, gallery } = content;
  const image = gallery?.[0];
  const phone = company.phone.replace(/[^\d+]/g, "").replace(/^8(?=\d{10}$)/, "+7");

  return (
    <article className="about-page" aria-labelledby="about-title">
      <div className="container">
        <div className={image ? "about-intro about-intro--with-image" : "about-intro"}>
          <div className="about-intro-copy">
            <p className="eyebrow">О компании</p>
            <h1 id="about-title" className="about-title">{company.name}</h1>
            <div className="about-copy">
              <Paragraphs text={company.description} />
            </div>
          </div>
          {image && (
            <img className="about-image" src={image.src} alt={image.alt} decoding="async" />
          )}
        </div>

        <section className="about-history" aria-labelledby="about-history">
          <h2 id="about-history" className="section-title">История компании</h2>
          <ol className="about-timeline" role="list">
            {company.history.map(({ year, text }) => (
              <li className="about-milestone" key={text}>
                {year !== null && <time dateTime={String(year)}>{year}</time>}
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="about-profile">
          <section className="about-team" aria-labelledby="about-team">
            <h2 id="about-team" className="section-title">Команда</h2>
            <div className="about-copy">
              <Paragraphs text={company.team} />
            </div>
          </section>
          <section className="about-mission" aria-labelledby="about-mission">
            <h2 id="about-mission" className="section-title">Миссия</h2>
            <div className="about-copy">
              <Paragraphs text={company.mission} />
            </div>
          </section>
        </div>

        <section className="about-values" aria-labelledby="about-values">
          <h2 id="about-values" className="section-title">Ценности</h2>
          <ul className="about-values-list" role="list">
            {company.values.map((value) => {
              const separator = value.indexOf(":");
              return (
                <li className="about-value" key={value}>
                  {separator < 0 ? value : (
                    <>
                      <strong>{value.slice(0, separator + 1)}</strong>
                      {value.slice(separator + 1)}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="about-contacts" aria-labelledby="about-contacts">
          <div className="about-contact-heading">
            <h2 id="about-contacts" className="section-title">Контакты</h2>
            <Link className="button button--primary" to="/contacts">Написать нам</Link>
          </div>
          <address className="about-address">
            <dl className="about-contact-list">
              <div>
                <dt>Телефон</dt>
                <dd><a href={`tel:${phone}`}>{company.phone}</a></dd>
              </div>
              <div>
                <dt>Электронная почта</dt>
                <dd><a href={`mailto:${company.email}`}>{company.email}</a></dd>
              </div>
              <div>
                <dt>Адрес</dt>
                <dd>{company.address}</dd>
              </div>
              <div>
                <dt>Часы работы</dt>
                <dd>
                  <ul className="about-hours" role="list">
                    {company.hours.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                </dd>
              </div>
            </dl>
          </address>
        </section>
      </div>
    </article>
  );
}
