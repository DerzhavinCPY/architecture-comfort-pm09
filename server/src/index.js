import { createApp } from './app.js';
import { readConfig } from './config/env.js';
import { connectDatabase, closeDatabase } from './shared/database.js';
import { closeMail } from './shared/mail.js';

const config = readConfig();
const app = createApp({ db: null });
const server = app.listen(config.port, config.host, () => {
  console.log(`Сайт и API: http://${config.host}:${config.port}`);
});

let stopping = false;
let retry;
async function attachDatabase() {
  try {
    const db = await connectDatabase();
    if (stopping) return closeDatabase();
    app.locals.db = db;
    console.log('MongoDB подключена.');
  } catch {
    if (stopping) return;
    console.error('MongoDB недоступна: сохранение возвращает 503; повтор подключения через 30 секунд.');
    retry = setTimeout(attachDatabase, 30000);
    retry.unref();
  }
}
void attachDatabase();

async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearTimeout(retry);
  await new Promise((resolve) => server.close(resolve));
  await closeMail();
  await closeDatabase();
}
process.once('SIGINT', () => shutdown().catch(() => { process.exitCode = 1; }));
process.once('SIGTERM', () => shutdown().catch(() => { process.exitCode = 1; }));
server.once('error', async () => {
  console.error('Не удалось запустить HTTP-сервер. Проверьте HOST и PORT.');
  process.exitCode = 1;
  stopping = true;
  clearTimeout(retry);
  await closeDatabase();
});
