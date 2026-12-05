import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SMTPServer } from 'smtp-server';

test('ethereal mode refuses an unrelated SMTP host before any message can be sent', async () => {
  let received = 0;
  const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['AUTH', 'STARTTLS'], onData(stream, session, done) {
    stream.on('data', () => {});
    stream.once('end', () => { received++; done(); });
  } });
  await new Promise((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  process.env.SMTP_MODE = 'ethereal';
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(smtp.server.address().port);
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
  process.env.SMTP_TEST_MODE = 'true';
  const { sendCalculationEmail, closeMail } = await import('../../src/shared/mail.js');
  try {
    await assert.rejects(sendCalculationEmail('check@example.invalid', { subject: 'Проверка', text: 'Тест режима' }), (error) => error.code === 'MAIL_UNAVAILABLE' && error.status === 503);
    assert.equal(received, 0);
  } finally {
    await closeMail();
    await new Promise((resolve) => smtp.close(resolve));
  }
});
