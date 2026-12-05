import { useId } from 'react';
import './form.css';

export default function CalculatorForm({
  values,
  options,
  errors = {},
  busy = false,
  disabled = false,
  onChange,
  onSubmit,
}) {
  const formId = useId();
  const fieldId = (name) => `${formId}-${name}`;
  const errorId = (name) => `${fieldId(name)}-error`;

  function renderError(name) {
    return errors[name] ? (
      <p className="calc-form-error" id={errorId(name)} role="alert">
        {errors[name]}
      </p>
    ) : null;
  }

  function renderSelect(name, label) {
    return (
      <div className="calc-form-field">
        <label htmlFor={fieldId(name)}>{label}</label>
        <select
          id={fieldId(name)}
          name={name}
          value={values[name]}
          required
          aria-invalid={Boolean(errors[name])}
          aria-describedby={errors[name] ? errorId(name) : undefined}
          onChange={(event) => onChange(name, event.target.value)}
        >
          <option value="">Выберите вариант</option>
          {(options?.[name] ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {renderError(name)}
      </div>
    );
  }

  function toggleOption(value, checked) {
    const selected = values.options;
    onChange(
      'options',
      checked
        ? [...new Set([...selected, value])]
        : selected.filter((item) => item !== value),
    );
  }

  return (
    <form className="calc-form" onSubmit={onSubmit} noValidate aria-labelledby={`${formId}-title`}>
      <div className="calc-form-heading">
        <p className="calc-form-eyebrow">Параметры будущего дома</p>
        <h2 id={`${formId}-title`}>Каким будет ваш дом?</h2>
        <p>Укажите размеры и выберите материалы. Дополнительные опции можно оставить пустыми.</p>
      </div>

      <div className="calc-form-grid">
        <div className="calc-form-field">
          <label htmlFor={fieldId('area')}>Общая площадь всех этажей, м²</label>
          <input
            id={fieldId('area')}
            name="area"
            type="number"
            inputMode="decimal"
            step="any"
            required
            value={values.area}
            aria-invalid={Boolean(errors.area)}
            aria-describedby={`${formId}-area-hint${errors.area ? ` ${errorId('area')}` : ''}`}
            onChange={(event) => onChange('area', event.target.value)}
          />
          <p className="calc-form-hint" id={`${formId}-area-hint`}>
            Суммарная площадь всех этажей, больше нуля.
          </p>
          {renderError('area')}
        </div>

        <div className="calc-form-field">
          <label htmlFor={fieldId('floors')}>Количество этажей</label>
          <input
            id={fieldId('floors')}
            name="floors"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            required
            value={values.floors}
            aria-invalid={Boolean(errors.floors)}
            aria-describedby={`${formId}-floors-hint${errors.floors ? ` ${errorId('floors')}` : ''}`}
            onChange={(event) => onChange('floors', event.target.value)}
          />
          <p className="calc-form-hint" id={`${formId}-floors-hint`}>Целое число от одного.</p>
          {renderError('floors')}
        </div>

        {renderSelect('foundation', 'Тип фундамента')}
        {renderSelect('wallMaterial', 'Материал стен')}
        {renderSelect('roof', 'Тип крыши')}
      </div>

      <fieldset
        className="calc-form-options"
        aria-invalid={Boolean(errors.options)}
        aria-describedby={`${formId}-options-hint${errors.options ? ` ${errorId('options')}` : ''}`}
      >
        <legend>Дополнительные опции</legend>
        <p className="calc-form-hint" id={`${formId}-options-hint`}>Можно выбрать несколько.</p>
        <div className="calc-form-option-grid">
          {(options?.options ?? []).map((option) => (
            <label className="calc-form-option" key={option.value}>
              <input
                type="checkbox"
                name="options"
                value={option.value}
                checked={values.options.includes(option.value)}
                aria-invalid={Boolean(errors.options)}
                aria-describedby={errors.options ? errorId('options') : undefined}
                onChange={(event) => toggleOption(option.value, event.target.checked)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        {renderError('options')}
      </fieldset>

      <div className="calc-form-actions">
        <button className="calc-form-submit" type="submit" disabled={busy || disabled} aria-busy={busy}>
          Рассчитать стоимость
          <span aria-hidden="true">↗</span>
        </button>
        {busy && <p className="calc-form-hint" role="status">Рассчитываем стоимость…</p>}
      </div>
    </form>
  );
}
