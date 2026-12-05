import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';

const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

export async function startTestMailbox({ smtpPort, previewPort, storage }) {
  await mkdir(storage, { recursive: true });
  const smtp = new SMTPServer({
    name: 'localhost',
    authOptional: true,
    disabledCommands: ['AUTH', 'STARTTLS'],
    size: 256 * 1024,
    async onData(stream, session, callback) {
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of stream) {
          size += chunk.length;
          if (size > 256 * 1024) throw new Error('Message too large');
          chunks.push(chunk);
        }
        const id = randomBytes(32).toString('hex');
        await writeFile(path.join(storage, `${id}.eml`), Buffer.concat(chunks), { flag: 'wx' });
        callback(null, `Saved test message ${id}`);
      } catch {
        callback(Object.assign(new Error('Test mailbox could not store this message'), { responseCode: 451 }));
      }
    },
  });
  smtp.on('error', () => { console.error('Локальный тестовый SMTP: ошибка соединения.'); });
  const preview = createServer(async (req, res) => {
    const match = req.method === 'GET' && /^\/message\/([a-f0-9]{64})$/.exec(req.url);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!match) { res.writeHead(404); res.end('Письмо не найдено'); return; }
    try {
      const raw = await readFile(path.join(storage, `${match[1]}.eml`));
      const message = await simpleParser(raw);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Тестовое письмо</title><style>body{font:18px/1.6 system-ui;max-width:900px;margin:32px auto;padding:0 20px;color:#172d32}pre{white-space:pre-wrap;overflow-wrap:anywhere}aside{background:#fff3ce;padding:16px;border-radius:12px}</style><aside>Тестовое письмо принято локальным SMTP. Внешнему адресату оно не доставляется.</aside><h1>${escape(message.subject || '')}</h1><p>Кому: ${escape(message.to?.text || '')}</p><pre>${escape(message.text || '')}</pre></html>`);
    } catch (error) {
      res.writeHead(error.code === 'ENOENT' ? 404 : 500);
      res.end('Не удалось открыть тестовое письмо');
    }
  });
  preview.on('error', () => { console.error('Просмотр тестовой почты: ошибка соединения.'); });
  async function listen(server, port) {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => {
        server.removeListener('error', reject);
        resolve();
      });
    });
  }
  async function close() {
    if (preview.listening) await new Promise((resolve) => preview.close(resolve));
    if (smtp.server.listening) await new Promise((resolve) => smtp.close(resolve));
  }
  try {
    await listen(smtp, smtpPort);
    await listen(preview, previewPort);
  } catch (error) {
    await close();
    throw error;
  }
  return {
    smtpPort: smtp.server.address().port,
    previewBase: `http://127.0.0.1:${preview.address().port}`,
    close,
  };
}
