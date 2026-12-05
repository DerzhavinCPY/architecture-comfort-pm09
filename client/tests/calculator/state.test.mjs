import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalculatorSession } from '../../src/modules/calculator/calculator-state.js';

const choices = {
  foundation: [{ value: 'strip', label: 'Ленточный' }, { value: 'slab', label: 'Плитный' }, { value: 'column', label: 'Столбчатый' }],
  wallMaterial: [{ value: 'brick', label: 'Кирпич' }, { value: 'wood', label: 'Дерево' }, { value: 'aerated', label: 'Газобетон' }],
  roof: [{ value: 'flat', label: 'Плоская' }, { value: 'pitched', label: 'Скатная' }],
  options: [{ value: 'balcony', label: 'Балкон' }, { value: 'terrace', label: 'Терраса' }, { value: 'garage', label: 'Гараж' }],
  currency: 'RUB', rulesVersion: 'rates-v1', pricingAvailable: true,
};
const params = { area: 100, floors: 2, foundation: 'strip', wallMaterial: 'brick', roof: 'pitched', options: [] };
const preview = {
  params, breakdown: [{ code: 'foundation', label: 'Фундамент', amount: 400000 }, { code: 'walls', label: 'Стены', amount: 2400000 }, { code: 'roof', label: 'Крыша', amount: 450000 }],
  total: 3250000, currency: 'RUB', rulesVersion: 'rates-v1',
};
const saved = { id: '0123456789abcdef01234567', accessToken: 'private-test-token', calculation: preview, createdAt: '2026-12-05T10:00:00.000Z' };
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

async function setup(respond = () => preview) {
  const calls = [];
  const session = createCalculatorSession(async (path, options = {}) => {
    calls.push({ path, ...options });
    return path.endsWith('/options') ? structuredClone(choices) : respond(path, options);
  });
  await session.loadOptions();
  for (const [name, value] of Object.entries(params)) session.change(name, typeof value === 'number' ? String(value) : value);
  calls.length = 0;
  return { session, calls };
}

test('запрашивает варианты и отправляет на preview только шесть нормализованных параметров', async () => {
  const { session, calls } = await setup();
  await session.calculate();
  assert.equal(session.getSnapshot().options.foundation[2].value, 'column');
  assert.equal(calls[0].path, '/api/calculations/preview');
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body, { params });
  assert.equal(session.getSnapshot().preview.total, 3250000);
});

for (const [name, value] of [['area', ''], ['area', '0'], ['area', 'Infinity'], ['floors', '1.5'], ['floors', '9007199254740992'], ['foundation', 'unknown'], ['wallMaterial', 'unknown'], ['roof', 'unknown'], ['options', ['garage', 'garage']], ['options', ['unknown']]]) {
  test(`не отправляет некорректное поле ${name}=${JSON.stringify(value)}`, async () => {
    const { session, calls } = await setup();
    session.change(name, value);
    await session.calculate();
    assert.ok(session.getSnapshot().fields[name]);
    assert.equal(calls.length, 0);
    assert.deepEqual(session.getSnapshot().values[name], value);
  });
}

for (const [name, value] of [['area', '101'], ['floors', '3'], ['foundation', 'slab'], ['wallMaterial', 'wood'], ['roof', 'flat'], ['options', ['garage']]]) {
  test(`изменение ${name} сбрасывает preview и доступ к сохранённому расчёту`, async () => {
    const { session } = await setup((path) => path === '/api/calculations' ? saved : preview);
    await session.calculate();
    await session.save();
    session.change(name, value);
    const state = session.getSnapshot();
    assert.equal(state.preview, null);
    assert.equal(state.saved, null);
    assert.equal(state.emailReceipt, null);
    assert.equal(state.conflict, false);
  });
}

test('запоздавший preview после изменения и возврата поля не восстанавливает результат', async () => {
  const pending = deferred();
  const { session, calls } = await setup(() => pending.promise);
  const work = session.calculate();
  session.change('area', '101');
  session.change('area', '100');
  assert.equal(calls[0].signal.aborted, true);
  pending.resolve(preview);
  await work;
  assert.equal(session.getSnapshot().preview, null);
  assert.equal(session.getSnapshot().busy, '');
});

test('повторное нажатие расчёта не создаёт параллельный запрос', async () => {
  const pending = deferred();
  const { session, calls } = await setup(() => pending.promise);
  const work = session.calculate();
  await session.calculate();
  assert.equal(calls.length, 1);
  pending.resolve(preview);
  await work;
});

test('сохранение передаёт показанные серверные params и rulesVersion без клиентской цены', async () => {
  const shown = { ...preview, params: { ...params, area: 99 } };
  const { session, calls } = await setup((path) => path === '/api/calculations' ? { ...saved, calculation: shown } : shown);
  await session.calculate();
  await session.save();
  assert.deepEqual(calls[1].body, { params: { ...params, area: 99 }, rulesVersion: 'rates-v1' });
  assert.equal(session.getSnapshot().saved.id, saved.id);
});

test('409 показывает новый preview и ждёт отдельного подтверждения сохранения', async () => {
  const updated = { ...preview, rulesVersion: 'rates-v2', total: 3300000, breakdown: [{ code: 'foundation', label: 'Фундамент', amount: 450000 }, ...preview.breakdown.slice(1)] };
  let saves = 0;
  const { session, calls } = await setup((path) => {
    if (path !== '/api/calculations') return preview;
    if (++saves === 1) throw Object.assign(new Error('changed'), { status: 409, code: 'RULES_CHANGED', preview: updated });
    return { ...saved, calculation: updated };
  });
  await session.calculate();
  await session.save();
  assert.equal(saves, 1);
  assert.equal(session.getSnapshot().saved, null);
  assert.equal(session.getSnapshot().preview.total, 3300000);
  assert.equal(session.getSnapshot().conflict, true);
  await session.save();
  assert.equal(calls[2].body.rulesVersion, 'rates-v2');
  assert.equal(session.getSnapshot().saved.calculation.total, 3300000);
});

test('позднее подтверждение сохранения не возвращает доступ после правки параметров', async () => {
  const pending = deferred();
  const { session } = await setup((path) => path === '/api/calculations' ? pending.promise : preview);
  await session.calculate();
  const work = session.save();
  session.change('options', ['terrace']);
  pending.resolve(saved);
  await work;
  assert.equal(session.getSnapshot().saved, null);
  assert.equal(session.getSnapshot().preview, null);
});

test('отказ БД сохраняет ввод и preview, повторное сохранение доступно', async () => {
  const { session } = await setup((path) => {
    if (path === '/api/calculations') throw Object.assign(new Error('offline'), { status: 503, code: 'DATABASE_UNAVAILABLE' });
    return preview;
  });
  await session.calculate();
  await session.save();
  const state = session.getSnapshot();
  assert.equal(state.saved, null);
  assert.equal(state.preview.total, 3250000);
  assert.equal(state.values.area, '100');
  assert.equal(state.busy, '');
  assert.ok(state.error);
});

test('email использует только сохранённый id, email и закрытый заголовок', async () => {
  const { session, calls } = await setup((path) => path.endsWith('/email') ? { status: 'accepted', testMode: true, previewUrl: 'https://mail.example.test/message' } : path === '/api/calculations' ? saved : preview);
  await session.calculate();
  await session.save();
  session.changeEmail('  user@example.test  ');
  await session.sendEmail();
  const sent = calls[2];
  assert.equal(sent.path, `/api/calculations/${saved.id}/email`);
  assert.equal(sent.path.includes(saved.accessToken), false);
  assert.deepEqual(sent.body, { email: 'user@example.test' });
  assert.deepEqual(sent.headers, { 'X-Calculation-Token': saved.accessToken });
  assert.equal(session.getSnapshot().emailReceipt.testMode, true);
});

test('невалидный email не уходит на сервер и не сбрасывает сохранение', async () => {
  const { session, calls } = await setup((path) => path === '/api/calculations' ? saved : preview);
  await session.calculate();
  await session.save();
  session.changeEmail('wrong');
  await session.sendEmail();
  assert.equal(calls.length, 2);
  assert.ok(session.getSnapshot().emailError);
  assert.equal(session.getSnapshot().saved.id, saved.id);
});

test('отказ почты сохраняет снимок и адрес; успешная повторная отправка возможна', async () => {
  let attempts = 0;
  const { session } = await setup((path) => {
    if (path.endsWith('/email')) {
      if (++attempts === 1) throw Object.assign(new Error('mail failed'), { code: 'EMAIL_FAILED', status: 502 });
      return { status: 'accepted', testMode: false };
    }
    return path === '/api/calculations' ? saved : preview;
  });
  await session.calculate();
  await session.save();
  session.changeEmail('user@example.test');
  await session.sendEmail();
  assert.equal(session.getSnapshot().saved.id, saved.id);
  assert.equal(session.getSnapshot().email, 'user@example.test');
  assert.equal(session.getSnapshot().emailReceipt, null);
  await session.sendEmail();
  assert.equal(session.getSnapshot().emailReceipt.testMode, false);
});

test('очистка сеанса отменяет запрос и игнорирует запоздавший ответ', async () => {
  const pending = deferred();
  const { session, calls } = await setup(() => pending.promise);
  const work = session.calculate();
  session.dispose();
  pending.resolve(preview);
  await work;
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(session.getSnapshot().preview, null);
});

test('запоздавшая ошибка preview не стирает более новый результат', async () => {
  const pending = deferred();
  let requests = 0;
  const { session } = await setup(() => ++requests === 1 ? pending.promise : preview);
  const old = session.calculate();
  session.change('area', '101');
  await session.calculate();
  pending.reject(new Error('old network failure'));
  await old;
  assert.equal(session.getSnapshot().preview.total, 3250000);
  assert.equal(session.getSnapshot().error, '');
});

test('сохранение и отправка email защищены от повторного нажатия', async () => {
  const saving = deferred();
  const mailing = deferred();
  const { session, calls } = await setup((path) => path.endsWith('/email') ? mailing.promise : path === '/api/calculations' ? saving.promise : preview);
  await session.calculate();
  const saveWork = session.save();
  await session.save();
  assert.equal(calls.length, 2);
  saving.resolve(saved);
  await saveWork;
  session.changeEmail('user@example.test');
  const emailWork = session.sendEmail();
  await session.sendEmail();
  assert.equal(calls.length, 3);
  mailing.resolve({ status: 'accepted', testMode: true });
  await emailWork;
});

test('поздний email-ответ после правки параметров не показывает успех', async () => {
  const pending = deferred();
  const { session } = await setup((path) => path.endsWith('/email') ? pending.promise : path === '/api/calculations' ? saved : preview);
  await session.calculate();
  await session.save();
  session.changeEmail('user@example.test');
  const work = session.sendEmail();
  session.change('floors', '3');
  pending.resolve({ status: 'accepted', testMode: true });
  await work;
  assert.equal(session.getSnapshot().emailReceipt, null);
  assert.equal(session.getSnapshot().saved, null);
});

test('пустой ответ сохранения не выдаётся за успех', async () => {
  const { session } = await setup((path) => path === '/api/calculations' ? {} : preview);
  await session.calculate();
  await session.save();
  assert.equal(session.getSnapshot().saved, null);
  assert.ok(session.getSnapshot().error);
  assert.equal(session.getSnapshot().preview.total, 3250000);
});

test('неизвестный ответ почты не выдаётся за accepted', async () => {
  const { session } = await setup((path) => path.endsWith('/email') ? { status: 'saved' } : path === '/api/calculations' ? saved : preview);
  await session.calculate();
  await session.save();
  session.changeEmail('user@example.test');
  await session.sendEmail();
  assert.equal(session.getSnapshot().emailReceipt, null);
  assert.ok(session.getSnapshot().error);
  assert.equal(session.getSnapshot().saved.id, saved.id);
});

test('недоступные тарифы блокируют preview, варианты можно загрузить повторно', async () => {
  let available = false;
  const calls = [];
  const session = createCalculatorSession(async (path) => {
    calls.push(path);
    return { ...choices, pricingAvailable: available };
  });
  await session.loadOptions();
  await session.calculate();
  assert.deepEqual(calls, ['/api/calculations/options']);
  assert.ok(session.getSnapshot().error);
  available = true;
  await session.loadOptions();
  assert.equal(session.getSnapshot().options.pricingAvailable, true);
});

test('ошибка загрузки вариантов допускает повторную загрузку без потери ввода', async () => {
  let attempts = 0;
  const session = createCalculatorSession(async () => {
    if (++attempts === 1) throw new Error('network');
    return choices;
  });
  session.change('area', '150');
  await session.loadOptions();
  assert.equal(session.getSnapshot().optionsStatus, 'error');
  await session.loadOptions();
  assert.equal(session.getSnapshot().optionsStatus, 'ready');
  assert.equal(session.getSnapshot().values.area, '150');
});

test('повторный эффект после очистки StrictMode загружает варианты и игнорирует первый ответ', async () => {
  const first = deferred();
  let attempts = 0;
  const signals = [];
  const session = createCalculatorSession(async (_path, { signal }) => {
    signals.push(signal);
    if (++attempts === 1) return first.promise;
    return { ...choices, rulesVersion: 'rates-v2' };
  });
  const initialMount = session.loadOptions();
  session.dispose();
  await session.loadOptions();
  assert.equal(signals[0].aborted, true);
  assert.equal(signals[1].aborted, false);
  assert.equal(session.getSnapshot().optionsStatus, 'ready');
  first.resolve(choices);
  await initialMount;
  assert.equal(session.getSnapshot().options.rulesVersion, 'rates-v2');
  assert.equal(session.getSnapshot().optionsStatus, 'ready');
});

for (const [description, invalid] of [
  ['дробный итог', { ...preview, total: 3250000.25 }],
  ['дробная статья', { ...preview, breakdown: [{ ...preview.breakdown[0], amount: 400000.25 }, ...preview.breakdown.slice(1)] }],
  ['две дробные статьи с целой суммой', { ...preview, breakdown: [{ ...preview.breakdown[0], amount: 400000.25 }, { ...preview.breakdown[1], amount: 2399999.75 }, preview.breakdown[2]] }],
  ['небезопасный итог', { ...preview, total: 9007199254740992 }],
  ['небезопасная статья', { ...preview, breakdown: [{ code: 'foundation', label: 'Фундамент', amount: 9007199254740992 }] }],
  ['несовпадающая сумма статей', { ...preview, total: 3250001 }],
  ['переполнение суммы статей', { ...preview, total: Number.MAX_SAFE_INTEGER, breakdown: [{ code: 'foundation', label: 'Фундамент', amount: Number.MAX_SAFE_INTEGER }, { code: 'roof', label: 'Крыша', amount: 1 }] }],
]) {
  test(`не показывает некорректный ответ API в целых рублях: ${description}`, async () => {
    const { session } = await setup(() => invalid);
    await session.calculate();
    assert.equal(session.getSnapshot().preview, null);
    assert.ok(session.getSnapshot().error);
    assert.equal(session.getSnapshot().busy, '');
  });
}

test('rates-v2 сохраняет дробную площадь и принимает целые рублёвые статьи и их сумму', async () => {
  const fractional = {
    ...preview,
    params: { ...params, area: 100.0001 },
    rulesVersion: 'rates-v2',
    breakdown: [{ code: 'foundation', label: 'Фундамент', amount: 400000 }, { code: 'walls', label: 'Стены', amount: 2400002 }, { code: 'roof', label: 'Крыша', amount: 450000 }],
    total: 3250002,
  };
  const { session, calls } = await setup((path) => path === '/api/calculations' ? { ...saved, calculation: fractional } : fractional);
  session.change('area', '100.0001');
  await session.calculate();
  assert.equal(session.getSnapshot().values.area, '100.0001');
  assert.equal(session.getSnapshot().preview.total, 3250002);
  assert.deepEqual(calls[0].body.params.area, 100.0001);
  await session.save();
  assert.equal(calls[1].body.params.area, 100.0001);
  assert.equal(calls[1].body.rulesVersion, 'rates-v2');
});

test('нулевые рублёвые статьи и итог допустимы для малой положительной площади', async () => {
  const zero = { ...preview, params: { ...params, area: 0.000001 }, total: 0, breakdown: preview.breakdown.map((row) => ({ ...row, amount: 0 })), rulesVersion: 'rates-v2' };
  const { session } = await setup(() => zero);
  session.change('area', '0.000001');
  await session.calculate();
  assert.equal(session.getSnapshot().preview.total, 0);
  assert.equal(session.getSnapshot().error, '');
});
