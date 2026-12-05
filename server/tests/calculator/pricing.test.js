import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePreview, buildCalculationEmail } from '../../src/modules/calculator/calculator.service.js';

const params = { area: 100, floors: 2, foundation: 'strip', wallMaterial: 'brick', roof: 'pitched', options: [] };

test('approved model uses total floor area once and returns the three exact base articles', () => {
  const result = calculatePreview(params);
  assert.equal(result.total, 3250000);
  assert.equal(result.currency, 'RUB');
  assert.equal(result.rulesVersion, 'rates-v2');
  assert.deepEqual(result.breakdown.map((article) => article.amount), [400000, 2400000, 450000]);
});

test('independent selected options produce separate articles', () => {
  const result = calculatePreview({ ...params, options: ['balcony', 'terrace', 'garage'] });
  assert.equal(result.total, 4000000);
  assert.equal(result.breakdown.length, 6);
  assert.equal(calculatePreview({ ...params, options: ['balcony'] }).total, 3400000);
});

test('all supported materials influence actual server prices', () => {
  const result = calculatePreview({ ...params, foundation: 'slab', wallMaterial: 'wood', roof: 'flat' });
  assert.equal(result.total, 2650000);
  assert.deepEqual(result.breakdown.map((article) => article.amount), [500000, 1800000, 350000]);
  const columns = calculatePreview({ ...params, foundation: 'column', wallMaterial: 'aerated', roof: 'flat' });
  assert.equal(columns.total, 2650000);
});

test('rounding is performed to whole rubles per article before summing money', () => {
  const result = calculatePreview({ ...params, area: 1, floors: 3 });
  assert.deepEqual(result.breakdown.map((article) => article.amount), [2667, 24000, 3000]);
  assert.equal(result.total, 29667);
});

test('fractional area yields whole ruble articles according to the updated model', () => {
  const result = calculatePreview({ ...params, area: 100.0001 });
  assert.deepEqual(result.breakdown.map((article) => article.amount), [400000, 2400002, 450000]);
  assert.equal(result.total, 3250002);
  assert.ok(Number.isSafeInteger(result.total));
  assert.ok(result.breakdown.every((item) => Number.isSafeInteger(item.amount)));
});

test('safe integer limit is applied to rubles rather than obsolete kopecks', () => {
  assert.equal(calculatePreview({ ...params, area: 200000000000 }).total, 6500000000000000);
  assert.throws(() => calculatePreview({ ...params, area: 300000000000 }), (error) => error.status === 400 && error.code === 'VALIDATION_ERROR');
});

test('historical email has whole ruble presentation without mutating its saved snapshot', () => {
  const snapshot = { params, breakdown: [{ code: 'foundation', label: 'Фундамент', amount: 10.51 }, { code: 'roof', label: 'Крыша', amount: 10.51 }], total: 21.02, currency: 'RUB', rulesVersion: 'rates-v1' };
  const original = JSON.stringify(snapshot);
  const message = buildCalculationEmail(snapshot);
  assert.match(message.text, /стоимость: 21\s*₽/);
  assert.doesNotMatch(message.text, /,\d{2}\s*₽/);
  assert.match(message.text, /с округлением до целых рублей/);
  assert.equal(JSON.stringify(snapshot), original);
});

for (const [label, invalid] of [
  ['zero area', { area: 0 }],
  ['negative area', { area: -1 }],
  ['string area', { area: '100' }],
  ['infinite area', { area: Infinity }],
  ['non-integer floors', { floors: 1.5 }],
  ['unsafe floors', { floors: 9007199254740992 }],
  ['object in a code field', { foundation: { $ne: null } }],
  ['unknown wall material', { wallMaterial: 'concrete' }],
  ['unknown roof', { roof: 'other' }],
  ['non-array options', { options: 'balcony' }],
  ['duplicate options', { options: ['balcony', 'balcony'] }],
  ['unknown option', { options: ['pool'] }],
  ['unsafe money amount', { area: Number.MAX_VALUE }],
]) {
  test(`server rejects ${label}`, () => {
    assert.throws(() => calculatePreview({ ...params, ...invalid }), (error) => error.status === 400 && error.code === 'VALIDATION_ERROR');
  });
}
