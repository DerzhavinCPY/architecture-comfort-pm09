import { useId } from 'react';
import './result.css';

export default function CalculatorResult({
  preview,
  saved,
  busy = '',
  conflict = false,
  message = '',
  error = '',
  email = '',
  emailError = '',
  emailReceipt = null,
  onSave,
  onEmailChange,
  onEmailSubmit,
}) {
  const componentId = useId();
  const titleId = `${componentId}-title`;
  const emailId = `${componentId}-email`;
  const emailHintId = `${componentId}-email-hint`;
  const emailErrorId = `${componentId}-email-error`;
  const disabled = Boolean(busy);
  const money = preview
    ? new Intl.NumberFormat('ru-RU', {
        style: 'currency',
        currency: preview.currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })
    : null;

  let testLetterUrl = null;
  if (emailReceipt?.testMode === true && emailReceipt.previewUrl) {
    try {
      const url = new URL(emailReceipt.previewUrl);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        testLetterUrl = url.href;
      }
    } catch {
      testLetterUrl = null;
    }
  }

  return (
    <section className="calc-result" aria-labelledby={titleId} aria-busy={disabled}>
      <header className="calc-result__header">
        <p className="calc-result__eyebrow">Результат расчёта</p>
        <h2 id={titleId}>
          {preview ? 'Предварительная стоимость' : 'Стоимость вашего дома'}
        </h2>
      </header>

      {!preview ? (
        <div className="calc-result__empty">
          <div className="calc-result__illustration" aria-hidden="true">
            <svg viewBox="0 0 96 96" fill="none">
              <path d="M16 43 48 17l32 26M25 37v42h46V37M40 79V55h16v24" />
              <path d="M12 85h72M63 27v-9h9v17" />
            </svg>
          </div>
          <p className="calc-result__intro">
            Задайте параметры дома — здесь появятся стоимость строительства и
            подробная разбивка расходов.
          </p>
          <ol className="calc-result__steps">
            <li><span>01</span>Параметры дома</li>
            <li><span>02</span>Расчёт стоимости</li>
            <li><span>03</span>Сохранение и email</li>
          </ol>
        </div>
      ) : (
        <>
          <div className="calc-result__total">
            <span className="calc-result__total-label">Итого</span>
            <strong>{money.format(preview.total)}</strong>
            <span className="calc-result__currency">{preview.currency} · Тарифы проекта</span>
          </div>

          <dl className="calc-result__breakdown" aria-label="Статьи расходов">
            {preview.breakdown.map((item) => (
              <div className="calc-result__line" key={item.code}>
                <dt>{item.label}</dt>
                <dd>{money.format(item.amount)}</dd>
              </div>
            ))}
          </dl>

          <p className="calc-result__note">
            Предварительный расчёт по выбранным параметрам. Окончательная смета
            определяется после уточнения проекта и условий строительства.
          </p>

          {conflict && (
            <p className="calc-result__notice" role="status">
              Тарифы проекта изменились. Проверьте обновлённую стоимость и
              подтвердите сохранение.
            </p>
          )}

          {saved ? (
            <div className="calc-result__saved" role="status">
              <span aria-hidden="true">✓</span>
              <div>
                <strong>Расчёт сохранён</strong>
                <p>Теперь его можно отправить на email.</p>
              </div>
            </div>
          ) : (
            <button
              className="calc-result__button"
              type="button"
              disabled={disabled}
              onClick={onSave}
            >
              {busy === 'save'
                ? 'Сохраняем…'
                : conflict
                  ? 'Подтвердить и сохранить'
                  : 'Сохранить расчёт'}
            </button>
          )}

          {saved && (
            <form className="calc-result__email-form" onSubmit={onEmailSubmit} noValidate>
              <label htmlFor={emailId}>Отправить расчёт на email</label>
              <p className="calc-result__email-hint" id={emailHintId}>
                В письме будет сохранённый расчёт с разбивкой расходов.
              </p>
              <div className="calc-result__email-controls">
                <input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.ru"
                  required
                  value={email}
                  disabled={disabled}
                  onChange={(event) => onEmailChange(event.target.value)}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={`${emailHintId}${emailError ? ` ${emailErrorId}` : ''}`}
                />
                <button className="calc-result__button" type="submit" disabled={disabled}>
                  {busy === 'email' ? 'Отправляем…' : 'Отправить'}
                </button>
              </div>
              {emailError && (
                <p className="calc-result__field-error" id={emailErrorId} role="alert">
                  {emailError}
                </p>
              )}
            </form>
          )}

          {saved && emailReceipt?.status === 'accepted' && (
            <div className="calc-result__receipt" role="status">
              <p>
                {emailReceipt.testMode
                  ? 'Письмо принято тестовой почтой. Доставка на внешний адрес не подтверждена.'
                  : 'Письмо принято почтовым сервером.'}
              </p>
              {testLetterUrl && (
                <a href={testLetterUrl} target="_blank" rel="noopener noreferrer">
                  Открыть тестовое письмо <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
          )}
        </>
      )}

      <div className="calc-result__status" aria-live="polite" aria-atomic="true">
        {busy === 'preview' && <p>Рассчитываем стоимость…</p>}
        {message && <p>{message}</p>}
      </div>
      {error && <p className="calc-result__error" role="alert">{error}</p>}
    </section>
  );
}
