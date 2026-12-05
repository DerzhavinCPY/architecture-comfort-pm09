import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { request } from '../../shared/api/http.js';
import { createCalculatorSession } from './calculator-state.js';
import CalculatorForm from './form/index.jsx';
import CalculatorResult from './result/index.jsx';
import './calculator.css';

export default function CalculatorPage() {
  const [session] = useState(() => createCalculatorSession(request));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const pageRef = useRef(null);

  useEffect(() => {
    session.loadOptions();
    return () => session.dispose();
  }, [session]);

  useEffect(() => {
    if (Object.keys(state.fields).length) {
      pageRef.current?.querySelector('input[aria-invalid="true"], select[aria-invalid="true"]')?.focus();
    }
  }, [state.fields]);

  function calculate(event) {
    event.preventDefault();
    session.calculate();
  }

  function sendEmail(event) {
    event.preventDefault();
    session.sendEmail();
  }

  return (
    <section className="calc-page" ref={pageRef} aria-labelledby="calc-page-title">
      <header className="calc-page-heading">
        <p className="calc-page-eyebrow">От идеи — к вашему дому</p>
        <h1 id="calc-page-title">Рассчитайте стоимость строительства</h1>
        <p>Выберите параметры будущего дома и получите предварительную стоимость с разбивкой по статьям расходов.</p>
      </header>

      {state.optionsStatus === 'loading' && (
        <div className="calc-page-notice" role="status">Загружаем варианты строительства…</div>
      )}

      {state.optionsStatus === 'error' && (
        <div className="calc-page-notice calc-page-notice-error" role="alert">
          <p>Не удалось загрузить параметры калькулятора. {state.optionsError}</p>
          <button type="button" className="calc-page-retry" onClick={session.loadOptions}>Повторить загрузку</button>
        </div>
      )}

      {state.optionsStatus === 'ready' && (
        <>
          {!state.options.pricingAvailable && (
            <div className="calc-page-notice" role="status">
              Тарифы проекта временно недоступны. Расчёт можно будет выполнить после восстановления сервиса.
              <button type="button" className="calc-page-retry" onClick={session.loadOptions}>Обновить параметры</button>
            </div>
          )}
          <div className="calc-page-layout">
            <CalculatorForm
              values={state.values}
              options={state.options}
              errors={state.fields}
              busy={state.busy === 'preview'}
              disabled={Boolean(state.busy) || !state.options.pricingAvailable}
              onChange={session.change}
              onSubmit={calculate}
            />
            <CalculatorResult
              preview={state.preview}
              saved={state.saved}
              busy={state.busy}
              conflict={state.conflict}
              message={state.message}
              error={state.error}
              email={state.email}
              emailError={state.emailError}
              emailReceipt={state.emailReceipt}
              onSave={session.save}
              onEmailChange={session.changeEmail}
              onEmailSubmit={sendEmail}
            />
          </div>
        </>
      )}
    </section>
  );
}
