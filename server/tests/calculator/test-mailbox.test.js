import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import net from 'node:net';
import { startTestMailbox } from '../../src/shared/local-mailbox.js';

test('local test SMTP stores a real message and provides a safe readable preview', async () => {
  const projectTemp = path.resolve('../temp/chat-5');
  await mkdir(projectTemp, { recursive: true });
  const storage = await mkdtemp(path.join(projectTemp, 'mailbox-test-'));
  let mailbox;
  let transport;
  try {
    mailbox = await startTestMailbox({ smtpPort: 0, previewPort: 0, storage });
    // Two abruptly reset real TCP sessions must not terminate the SMTP service.
    for (let attempt = 0; attempt < 2; attempt++) {
      await new Promise((resolve) => {
        const client = net.connect(mailbox.smtpPort, '127.0.0.1');
        client.once('error', resolve);
        client.once('data', () => { client.resetAndDestroy(); resolve(); });
      });
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    transport = nodemailer.createTransport({ host: '127.0.0.1', port: mailbox.smtpPort, secure: false });
    const info = await transport.sendMail({ from: 'sender@example.invalid', to: 'recipient@example.invalid', subject: '<Проверка>', text: 'Сохранённая стоимость: 3400000 RUB <script>alert(1)</script>' });
    const id = info.response.match(/[a-f0-9]{64}/)?.[0];
    assert.ok(id);
    const response = await fetch(`${mailbox.previewBase}/message/${id}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /3400000 RUB/);
    assert.match(html, /Тестовое письмо/);
    assert.equal(html.includes('<script>'), false);
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal((await readdir(storage)).filter((name) => name.endsWith('.eml')).length, 1);
    assert.equal((await fetch(`${mailbox.previewBase}/message/invalid`)).status, 404);
  } finally {
    transport?.close();
    if (mailbox) await mailbox.close();
    // storage is exclusively a directory created by this test beneath projectTemp.
    assert.equal(path.dirname(storage), projectTemp);
    await rm(storage, { recursive: true });
  }
});
