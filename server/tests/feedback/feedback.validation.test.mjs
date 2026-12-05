import assert from 'node:assert/strict';
import test from 'node:test';
import { validateFeedback } from '../../src/modules/feedback/feedback.validation.js';

const valid = { name: ' Анна Петрова ', email: ' anna@example.ru ', message: ' Хочу обсудить строительство дома. ' };

test('feedback accepts Cyrillic and trims fields before storage', () => {
  const result = validateFeedback(valid);
  assert.deepEqual(result, {
    value: { name: 'Анна Петрова', email: 'anna@example.ru', message: 'Хочу обсудить строительство дома.' },
    fields: {},
  });
  assert.equal(valid.name, ' Анна Петрова ');
});

test('feedback rejects missing, blank and non-string fields', async (t) => {
  for (const field of ['name', 'email', 'message']) {
    for (const invalid of [undefined, null, '', ' \n\t ', 42, true, [], { $ne: null }]) {
      await t.test(`${field}: ${JSON.stringify(invalid)}`, () => {
        const result = validateFeedback({ ...valid, [field]: invalid });
        assert.equal(result.value, null);
        assert.equal(typeof result.fields[field], 'string');
        assert.ok(result.fields[field].length > 0);
      });
    }
  }
});

test('feedback rejects malformed root payloads and email addresses', () => {
  for (const body of [undefined, null, 'text', 23, [], true]) {
    const result = validateFeedback(body);
    assert.equal(result.value, null);
    assert.deepEqual(Object.keys(result.fields).sort(), ['email', 'message', 'name']);
  }
  for (const email of ['no-at.example.ru', 'user@', '@example.ru', 'a@@example.ru', 'a b@example.ru', 'a@example']) {
    const result = validateFeedback({ ...valid, email });
    assert.equal(result.value, null);
    assert.equal(typeof result.fields.email, 'string');
  }
});

test('feedback accepts a short name and does not store untrusted extra fields', () => {
  const result = validateFeedback({ name: 'Я', email: 'a@b.ru', message: 'Дом', createdAt: 'fake', status: 'saved', $set: { role: 'admin' } });
  assert.deepEqual(result.value, { name: 'Я', email: 'a@b.ru', message: 'Дом' });
  assert.deepEqual(result.fields, {});
});
