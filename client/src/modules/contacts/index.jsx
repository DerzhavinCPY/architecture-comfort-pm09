import React, { useEffect, useId, useRef, useState } from "react";
import { request } from "../../shared/api/http.js";
import { validateFeedbackForm } from "./validation.js";
import "./contacts.css";

const EMPTY_FIELDS = { name: "", email: "", message: "" };
const FORM_FIELDS = [
  { name: "name", label: "Имя", type: "text", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "message", label: "Сообщение" },
];

function ContactDetails({ company }) {
  const { address, phone, email, hours = [] } = company;

  return (
    <section className="contacts-panel contacts-details" aria-labelledby="contacts-office-title">
      <h2 id="contacts-office-title">Как с нами связаться</h2>
      {address || phone || email || hours.length > 0 ? (
        <dl className="contacts-details-list">
          {phone && (
            <div>
              <dt>Телефон</dt>
              <dd><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></dd>
            </div>
          )}
          {email && (
            <div>
              <dt>Email</dt>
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
                <ul className="contacts-hours">
                  {hours.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p>Контактные данные сейчас недоступны.</p>
      )}
    </section>
  );
}

function OfficeMap({ company }) {
  const { address, mapImage, mapVerified } = company;
  const locationIsVerified = mapVerified === true;
  const addressSearch = address && `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  return (
    <section className="contacts-panel contacts-map" aria-labelledby="contacts-map-title">
      <h2 id="contacts-map-title">Расположение офиса</h2>
      {mapImage && (
        <img
          className="contacts-map-image"
          src={mapImage}
          alt={locationIsVerified ? "Карта расположения офиса" : "Схема из предоставленных материалов"}
          width={800}
          height={314}
          loading="lazy"
          decoding="async"
        />
      )}
      {!locationIsVerified && (
        <p className="contacts-map-note">
          {mapImage && "Схема из предоставленных материалов. "}
          Точное местоположение офиса пока не подтверждено.
        </p>
      )}
      {!mapImage && locationIsVerified && <p className="contacts-map-note">Изображение карты недоступно.</p>}
      {addressSearch && <a className="contacts-map-link" href={addressSearch}>Найти адрес на карте</a>}
    </section>
  );
}

function FeedbackForm() {
  const formId = useId();
  const formRef = useRef(null);
  const fieldToFocus = useRef(null);
  const submitting = useRef(false);
  const [values, setValues] = useState(EMPTY_FIELDS);
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (fieldToFocus.current) {
      formRef.current?.elements.namedItem(fieldToFocus.current)?.focus();
      fieldToFocus.current = null;
    }
  }, [fieldErrors]);

  function showFieldErrors(errors) {
    fieldToFocus.current = FORM_FIELDS.find(({ name }) => errors[name])?.name;
    setFieldErrors(errors);
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => current[name] ? { ...current, [name]: undefined } : current);
    setNotice(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current) return;

    setNotice(null);
    const errors = validateFeedbackForm(values);
    if (Object.keys(errors).length > 0) {
      showFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    submitting.current = true;
    setIsSubmitting(true);

    try {
      const response = await request("/api/feedback", {
        method: "POST",
        body: {
          name: values.name.trim(),
          email: values.email.trim(),
          message: values.message.trim(),
        },
      });

      if (response?.status === "saved" && typeof response.id === "string" && response.id.trim()) {
        setValues(EMPTY_FIELDS);
        setNotice({ kind: "success", text: "Сообщение сохранено." });
      } else {
        setNotice({ kind: "error", text: "Сервер не подтвердил сохранение сообщения." });
      }
    } catch (error) {
      const errors = {};
      if (error?.status === 400) {
        for (const { name } of FORM_FIELDS) {
          const text = error.fields?.[name];
          if (typeof text === "string" && text.trim()) errors[name] = text;
        }
      }
      if (Object.keys(errors).length > 0) {
        showFieldErrors(errors);
        setNotice({ kind: "error", text: "Проверьте выделенные поля." });
      } else if (error?.status === 503 || error?.code === "DATABASE_UNAVAILABLE") {
        setNotice({ kind: "error", text: "Сохранение временно недоступно. Попробуйте позже." });
      } else {
        setNotice({ kind: "error", text: "Не удалось получить подтверждение сохранения сообщения." });
      }
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section className="contacts-panel contacts-feedback" aria-labelledby={`${formId}-title`}>
      <h2 id={`${formId}-title`}>Обратная связь</h2>
      <form className="contacts-form" aria-labelledby={`${formId}-title`} ref={formRef} onSubmit={handleSubmit} noValidate aria-busy={isSubmitting}>
        {FORM_FIELDS.map(({ name, label, type, autoComplete }) => {
          const id = `${formId}-${name}`;
          const error = fieldErrors[name];
          const attributes = {
            id,
            name,
            value: values[name],
            onChange: handleChange,
            required: true,
            readOnly: isSubmitting,
            "aria-invalid": error ? true : undefined,
            "aria-describedby": error ? `${id}-error` : undefined,
          };

          return (
            <div className="contacts-field" key={name}>
              <label htmlFor={id}>{label}</label>
              {type ? (
                <input {...attributes} type={type} autoComplete={autoComplete} />
              ) : (
                <textarea {...attributes} rows={5} />
              )}
              {error && <p className="contacts-field-error" id={`${id}-error`}>{error}</p>}
            </div>
          );
        })}
        <button className="contacts-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Сохраняем сообщение…" : "Отправить сообщение"}
        </button>
      </form>
      <p className="contacts-status" role="status">
        {isSubmitting ? "Сохранение сообщения…" : notice?.kind === "success" && notice.text}
      </p>
      <p className="contacts-alert" role="alert">
        {notice?.kind === "error" && notice.text}
      </p>
    </section>
  );
}

export default function ContactsPage({ content }) {
  const company = content?.company ?? {};

  return (
    <div className="contacts-page">
      <h1 className="contacts-title">Контакты</h1>
      <div className="contacts-layout">
        <ContactDetails company={company} />
        <FeedbackForm />
        <OfficeMap company={company} />
      </div>
    </div>
  );
}
