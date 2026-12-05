import fs from 'node:fs';
import { mkdir, readFile, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const rootKey = createHash('sha256').update(path.resolve(root).toLowerCase()).digest('hex');
const storage = path.join(root, 'server/storage');
const lockPath = path.join(storage, 'site.lock');
const openBrowser = !process.argv.includes('--no-browser');
let ownsLock = false;
let server;
let closeDatabase;
let closeMail;
let stopping = false;

function browser(url) {
  if (!openBrowser) return;
  const command = process.platform === 'win32' ? 'cmd.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/d', '/c', 'start', '', url] : [url];
  const child = spawn(command, args, { windowsHide: true, stdio: 'ignore' });
  child.on('error', () => console.log('Откройте адрес сайта в браузере.'));
  child.unref();
}

function availablePort(preferred) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', (error) => {
      if (preferred && error.code === 'EADDRINUSE') availablePort(0).then(resolve, reject);
      else reject(error);
    });
    probe.listen(preferred, '127.0.0.1', () => {
      const port = probe.address().port;
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function clearLock() {
  if (!ownsLock) return;
  try {
    if (JSON.parse(fs.readFileSync(lockPath, 'utf8')).pid === process.pid) fs.unlinkSync(lockPath);
  } catch {}
  ownsLock = false;
}

async function stop() {
  if (stopping) return;
  stopping = true;
  try {
    if (server) await new Promise((resolve) => server.close(resolve));
    const closed = await Promise.allSettled([closeMail?.(), closeDatabase?.()]);
    const failed = closed.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  } finally {
    clearLock();
    if (process.connected) process.disconnect();
  }
}

async function run() {
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Для запуска требуется Node.js 24 или новее.');
  if (!fs.existsSync(path.join(root, 'client/dist/index.html'))) throw new Error('В папке сайта отсутствует готовая сборка client/dist.');
  await mkdir(storage, { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const lock = await open(lockPath, 'wx');
      await lock.writeFile(JSON.stringify({ pid: process.pid }));
      await lock.close();
      ownsLock = true;
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let previous;
      for (let retry = 0; retry < 5; retry++) {
        try { previous = JSON.parse(await readFile(lockPath, 'utf8')); break; }
        catch (failure) {
          if (failure.code === 'ENOENT') break;
          if (!(failure instanceof SyntaxError)) throw failure;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
      let alive = false;
      if (Number.isSafeInteger(previous?.pid) && previous.pid > 0) {
        try { process.kill(previous.pid, 0); alive = true; }
        catch (failure) { if (failure.code !== 'ESRCH') throw failure; }
      }
      if (alive && previous.url && /^http:\/\/127\.0\.0\.1:\d+$/.test(previous.url)) {
        const response = await fetch(previous.url + '/__local/status', { signal: AbortSignal.timeout(1500) }).catch(() => null);
        const status = response?.ok ? await response.json().catch(() => null) : null;
        if (status?.pid === previous.pid && status.rootKey === rootKey) {
          console.log('Сайт уже запущен: ' + previous.url);
          browser(previous.url);
          return;
        }
      }
      if (alive && !previous?.url) {
        console.log('Сайт уже запускается из этой папки.');
        return;
      }
      await unlink(lockPath).catch((failure) => { if (failure.code !== 'ENOENT') throw failure; });
    }
  }
  if (!ownsLock) throw new Error('Не удалось получить доступ к папке данных сайта.');
  const usedPorts = new Set();
  async function pickPort(preferred) {
    let candidate = await availablePort(preferred);
    while (usedPorts.has(candidate)) candidate = await availablePort(0);
    usedPorts.add(candidate);
    return candidate;
  }
  const port = await pickPort(3001);
  const mongoPort = await pickPort(0);
  Object.assign(process.env, {
    NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(port),
    MONGODB_URI: '', MONGODB_DB: 'house_construction', MONGODB_LOCAL: 'true',
    MONGODB_PORT: String(mongoPort), MONGODB_VERSION: '8.2.6',
  });
  const binary = path.join(root, 'runtime/mongodb/mongod.exe');
  if (process.platform !== 'win32' || !fs.existsSync(binary)) throw new Error('В комплекте отсутствует runtime/mongodb/mongod.exe для Windows x64.');
  process.env.MONGOMS_SYSTEM_BINARY = binary;
  process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
  await import('../../src/config/env.js');
  process.env.SMTP_MODE ||= 'smtp';
  process.env.SMTP_TEST_MODE ||= 'false';
  process.env.SMTP_FROM ||= 'Auto-YUTA <mano.3000@mail.ru>';
  ({ closeDatabase } = await import('../../src/shared/database.js'));
  ({ closeMail } = await import('../../src/shared/mail.js'));
  const { connectDatabase } = await import('../../src/shared/database.js');
  const { createApp } = await import('../../src/app.js');
  const db = await connectDatabase();
  if (stopping) { await closeDatabase(); return; }
  const app = createApp({ db });
  server = await new Promise((resolve, reject) => {
    const listener = createServer((request, response) => {
      if (request.method === 'GET' && request.url === '/__local/status') {
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        response.end(JSON.stringify({ pid: process.pid, rootKey, mongoPort }));
      } else app(request, response);
    });
    listener.once('error', reject);
    listener.listen(port, '127.0.0.1', () => resolve(listener));
  });
  const url = 'http://127.0.0.1:' + port;
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, url }));
  console.log('Архитектура Комфорта\nСайт: ' + url + '\nДля остановки нажмите Ctrl+C в этом окне.');
  browser(url);
}

process.once('SIGINT', () => { void stop().catch(() => { process.exitCode = 1; }); });
process.once('SIGTERM', () => { void stop().catch(() => { process.exitCode = 1; }); });
process.on('message', (message) => { if (message?.type === 'shutdown') void stop().catch(() => { process.exitCode = 1; }); });
process.once('exit', clearLock);
run().catch(async (error) => {
  console.error('Ошибка запуска: ' + error.message);
  process.exitCode = 1;
  await stop().catch(() => {});
});
