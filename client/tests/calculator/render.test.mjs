import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Render the real JSX components in Node without writing a second build.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    if (url.endsWith('.jsx')) return {
      format: 'module',
      source: transformSync(readFileSync(new URL(url), 'utf8'), { loader: 'jsx', jsx: 'automatic' }).code,
      shortCircuit: true,
    };
    return nextLoad(url, context);
  },
});

const { default: CalculatorForm } = await import('../../src/modules/calculator/form/index.jsx');
const { default: CalculatorResult } = await import('../../src/modules/calculator/result/index.jsx');
const options = {
  foundation: [{ value: 'strip', label: 'Ленточный' }, { value: 'slab', label: 'Плитный' }, { value: 'column', label: 'Столбчатый' }],
  wallMaterial: [{ value: 'brick', label: 'Кирпич' }, { value: 'wood', label: 'Дерево' }, { value: 'aerated', label: 'Газобетон' }],
  roof: [{ value: 'flat', label: 'Плоская' }, { value: 'pitched', label: 'Скатная' }],
  options: [{ value: 'balcony', label: 'Балкон' }, { value: 'terrace', label: 'Терраса' }, { value: 'garage', label: 'Гараж' }],
};
const values = { area: '100', floors: '2', foundation: 'strip', wallMaterial: 'brick', roof: 'pitched', options: ['balcony', 'garage'] };
const preview = { params: values, breakdown: [{ code: 'foundation', label: 'Фундамент', amount: 400000 }, { code: 'walls', label: 'Стены', amount: 2400000 }, { code: 'roof', label: 'Крыша', amount: 450000 }], total: 3250000, currency: 'RUB', rulesVersion: 'rates-v1' };
const saved = { id: 'secret-id', accessToken: 'secret-token', calculation: preview, createdAt: '2026-12-05T10:00:00Z' };
const noop = () => {};
const form = (props = {}) => renderToStaticMarkup(createElement(CalculatorForm, { values, options, onChange: noop, onSubmit: noop, ...props }));
const result = (props = {}) => renderToStaticMarkup(createElement(CalculatorResult, { preview, onSave: noop, onEmailChange: noop, onEmailSubmit: noop, ...props }));

test('реальная форма показывает шесть групп и все серверные варианты', () => {
  const html = form();
  for (const name of ['area', 'floors', 'foundation', 'wallMaterial', 'roof', 'options']) assert.ok(html.includes(`name="${name}"`));
  for (const list of Object.values(options)) for (const option of list) assert.ok(html.includes(option.label));
  assert.ok(html.includes('Общая площадь всех этажей, м²'));
  assert.ok(html.includes('Рассчитать стоимость'));
  assert.equal((html.match(/type="checkbox"/g) || []).length, 3);
  assert.equal((html.match(/checked=""/g) || []).length, 2);
});

test('ожидание блокирует только submit, а ошибки связаны с доступными полями', () => {
  const html = form({ busy: true, errors: { area: 'Введите площадь', roof: 'Выберите крышу' } });
  assert.match(html, /<button[^>]*disabled=""/);
  assert.doesNotMatch(html, /<(?:input|select)[^>]*disabled/);
  const areaInput = html.match(/<input\b[^>]*name="area"[^>]*>/)?.[0];
  assert.ok(areaInput);
  assert.match(areaInput, /aria-invalid="true"/);
  const describedBy = areaInput.match(/aria-describedby="([^"]+)"/)?.[1].split(' ');
  assert.ok(describedBy?.some((id) => id.endsWith('-area-error') && html.includes(`id="${id}" role="alert"`)));
  assert.ok(html.includes('Введите площадь'));
});

test('блокировка во время сохранения не называется расчётом', () => {
  const html = form({ disabled: true });
  assert.match(html, /<button[^>]*disabled=""/);
  assert.ok(!html.includes('Рассчитываем стоимость…'));
  assert.doesNotMatch(html, /<(?:input|select)[^>]*disabled/);
});

test('результат показывает серверные статьи, итог и валюту, а email ждёт сохранения', () => {
  const html = result();
  assert.ok(html.includes('Предварительная стоимость'));
  for (const item of preview.breakdown) assert.ok(html.includes(item.label));
  assert.ok(html.includes('3 250 000'));
  assert.doesNotMatch(html, /\d,\d{2}/);
  assert.ok(html.includes('RUB'));
  assert.ok(!html.includes('type="email"'));
  assert.ok(html.includes('Сохранить расчёт'));
});

test('409 требует подтверждения нового расчёта без фиктивного сохранения', () => {
  const html = result({ conflict: true });
  assert.ok(html.includes('Подтвердить и сохранить'));
  assert.ok(html.includes('Тарифы проекта изменились'));
  assert.ok(!html.includes('Расчёт сохранён'));
});

test('сохранённый результат даёт email, но не выводит id и токен', () => {
  const html = result({ saved, email: 'user@example.test', error: 'Ошибка почты' });
  assert.ok(html.includes('Расчёт сохранён'));
  assert.ok(html.includes('type="email"'));
  assert.ok(html.includes('Ошибка почты'));
  assert.ok(!html.includes(saved.id));
  assert.ok(!html.includes(saved.accessToken));
});

test('тестовый SMTP обозначен явно, ссылка письма допускает только http и https', () => {
  const html = result({ saved, emailReceipt: { status: 'accepted', testMode: true, previewUrl: 'https://mail.example.test/message' } });
  assert.ok(html.includes('Письмо принято тестовой почтой'));
  assert.ok(html.includes('Доставка на внешний адрес не подтверждена'));
  assert.ok(html.includes('href="https://mail.example.test/message"'));
  const unsafe = result({ saved, emailReceipt: { status: 'accepted', testMode: true, previewUrl: 'javascript:alert(1)' } });
  assert.ok(!unsafe.includes('href='));
});

test('accepted обычного SMTP не обещает доставку и не показывает тестовую ссылку', () => {
  const html = result({ saved, emailReceipt: { status: 'accepted', testMode: false, previewUrl: 'https://mail.example.test/message' } });
  assert.ok(html.includes('Письмо принято почтовым сервером'));
  assert.ok(!html.includes('доставлено'));
  assert.ok(!html.includes('href='));
});

test('начальное состояние не показывает придуманную цену или сохранение', () => {
  const html = result({ preview: null });
  assert.ok(html.includes('Параметры дома'));
  assert.ok(!html.includes('Сохранить расчёт'));
  assert.ok(!html.includes('type="email"'));
  assert.ok(!html.includes('₽'));
});
