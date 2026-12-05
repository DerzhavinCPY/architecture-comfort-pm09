import { httpError } from '../../shared/error-handler.js';
import { validateParams } from './calculator.validation.js';
import { getOptionLabel, houseOptions } from './house-options.js';
import { currency, rulesVersion, tariffs } from './tariffs.js';

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Сохраняет десятичное значение площади при расчёте стоимости.
function decimalFraction(value) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const digits = BigInt(whole + fraction);
  const scale = Number(exponent) - fraction.length;
  if (scale >= 0) {
    return { numerator: digits * 10n ** BigInt(scale), denominator: 1n };
  }
  return { numerator: digits, denominator: 10n ** BigInt(-scale) };
}

function calculateRoundedRubles(numerator, denominator, tariff) {
  const unrounded = numerator * BigInt(tariff);
  return (unrounded * 2n + denominator) / (denominator * 2n);
}

function toSafeNumber(amount) {
  const rubles = Number(amount);
  if (Number.isSafeInteger(rubles)) {
    return rubles;
  }
  throw httpError(400, 'VALIDATION_ERROR', 'Сумма превышает допустимую точность расчёта.', {
    fields: { area: 'Уменьшите общую площадь для точного расчёта стоимости.' },
  });
}

export function getCalculatorOptions() {
  return { ...houseOptions, rulesVersion, currency, pricingAvailable: true };
}

export function calculatePreview(input) {
  const params = validateParams(input);
  const { area, floors, foundation, wallMaterial, roof, options } = params;
  const { numerator, denominator } = decimalFraction(area);
  const foundationDenominator = denominator * BigInt(floors);
  const items = [
    {
      code: 'foundation',
      label: `Фундамент — ${getOptionLabel('foundation', foundation)}`,
      amount: calculateRoundedRubles(numerator, foundationDenominator, tariffs.foundation[foundation]),
    },
    {
      code: 'wallMaterial',
      label: `Стены — ${getOptionLabel('wallMaterial', wallMaterial)}`,
      amount: calculateRoundedRubles(numerator, denominator, tariffs.wallMaterial[wallMaterial]),
    },
    {
      code: 'roof',
      label: `Крыша — ${getOptionLabel('roof', roof)}`,
      amount: calculateRoundedRubles(numerator, foundationDenominator, tariffs.roof[roof]),
    },
    ...options.map((option) => ({
      code: option,
      label: getOptionLabel('options', option),
      amount: BigInt(tariffs.options[option]),
    })),
  ];

  const breakdown = items.map(({ code, label, amount }) => ({ code, label, amount: toSafeNumber(amount) }));
  const total = toSafeNumber(items.reduce((sum, { amount }) => sum + amount, 0n));
  return { params, breakdown, total, currency, rulesVersion };
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

export function buildCalculationEmail(snapshot) {
  const { params, breakdown, currency: snapshotCurrency, total, rulesVersion: version } = snapshot;
  const money = new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: snapshotCurrency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  const subject = 'Предварительный расчёт стоимости строительства';
  const lines = [
    `Общая площадь всех этажей: ${params.area} м²`,
    `Количество этажей: ${params.floors}`,
    ...breakdown.map(({ label, amount }) => `${label}: ${money.format(amount)}`),
    `Предварительная стоимость: ${money.format(total)}`,
    `Версия тарифов проекта: ${version}`,
  ];
  if (!Number.isInteger(total) || breakdown.some(({ amount }) => !Number.isInteger(amount))) {
    lines.push('Суммы сохранённого расчёта показаны с округлением до целых рублей.');
  }

  return {
    subject,
    text: [subject, '', ...lines].join('\n'),
    html: `<h1>${escapeHtml(subject)}</h1>${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}`,
  };
}
