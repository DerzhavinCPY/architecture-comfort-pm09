import assert from 'node:assert/strict';
import test from 'node:test';
import { validateFeedbackForm } from '../../src/modules/contacts/validation.js';

const valid = { name: ' Анна Петрова ', email: ' anna@example.ru ', message: ' Хочу построить дом. ' };

test('contacts accepts valid trimmed values without changing entered text', () => {
  assert.deepEqual(validateFeedbackForm(valid), {});
  assert.equal(valid.name, ' Анна Петрова ');
  assert.deepEqual(validateFeedbackForm({ name: 'Я', email: 'a@b.ru', message: 'Дом' }), {});
});

test('contacts marks every required field and rejects non-string values', () => {
  for (const field of ['name', 'email', 'message']) {
    for (const invalid of [undefined, null, '', ' \n\t ', 1, [], { $ne: null }]) {
      const fields = validateFeedbackForm({ ...valid, [field]: invalid });
      assert.equal(typeof fields[field], 'string');
      assert.ok(fields[field].length > 0);
    }
  }
});

test('contacts rejects malformed email addresses', () => {
  for (const email of ['not-email', 'a@', '@example.ru', 'a@@b.ru', 'a b@example.ru', 'a@example']) {
    assert.equal(typeof validateFeedbackForm({ ...valid, email }).email, 'string');
  }
});
