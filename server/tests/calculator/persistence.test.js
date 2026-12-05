import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { ObjectId } from 'mongodb';

const testDbName = `house_construction_test_${process.pid}`;
const messages = [];
let smtp;
let server;
let base;
let db;
let database;
let mail;
let saved;
let app;
const params = { area: 100, floors: 2, foundation: 'strip', wallMaterial: 'brick', roof: 'pitched', options: ['balcony'] };

before(async () => {
  smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['AUTH', 'STARTTLS'],
    onData(stream, session, callback) {
      simpleParser(stream).then((message) => { messages.push(message); callback(); }, callback);
    },
  });
  await new Promise((resolve, reject) => {
    smtp.once('error', reject);
    smtp.listen(0, '127.0.0.1', resolve);
  });
  process.env.MONGODB_DB = testDbName;
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_MODE = 'smtp';
  process.env.SMTP_PORT = String(smtp.server.address().port);
  process.env.SMTP_SECURE = 'false';
  process.env.SMTP_TEST_MODE = 'true';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
  database = await import('../../src/shared/database.js');
  mail = await import('../../src/shared/mail.js');
  db = await database.connectDatabase();
  assert.equal((await db.command({ ping: 1 })).ok, 1);
  const { createApp } = await import('../../src/app.js');
  app = createApp({ db: null });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
}, { timeout: 240000 });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mail) await mail.closeMail();
  if (smtp) await new Promise((resolve) => smtp.close(resolve));
  // Only this process's test database is removed; the persistent mongod files remain.
  if (db && db.databaseName === testDbName) await db.dropDatabase();
  if (database) await database.closeDatabase();
});

async function post(route, body, token) {
  return fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Calculation-Token': token } : {}) },
    body: JSON.stringify(body),
  });
}

test('routers accept a recovered real MongoDB connection without restarting HTTP', async () => {
  const unavailable = await post('/api/calculations', { params, rulesVersion: 'rates-v2' });
  assert.equal(unavailable.status, 503);
  app.locals.db = db;
  const available = await post('/api/calculations', { params, rulesVersion: 'rates-v2' });
  assert.equal(available.status, 201);
});

test('preview never inserts a MongoDB document', async () => {
  const before = await db.collection('calculations').countDocuments();
  const response = await post('/api/calculations/preview', { params });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.total, 3400000);
  assert.equal(await db.collection('calculations').countDocuments(), before);
});

test('changed rules return the new preview before any MongoDB write', async () => {
  const before = await db.collection('calculations').countDocuments();
  const response = await post('/api/calculations', { params, rulesVersion: 'rates-v1' });
  assert.equal(response.status, 409);
  const { error } = await response.json();
  assert.equal(error.code, 'RULES_CHANGED');
  assert.equal(error.preview.total, 3400000);
  assert.equal(error.preview.rulesVersion, 'rates-v2');
  assert.equal(await db.collection('calculations').countDocuments(), before);
});

test('save persists and reads back the server snapshot with a token hash only', async () => {
  const response = await post('/api/calculations', { params, rulesVersion: 'rates-v2', total: 1, breakdown: [] });
  assert.equal(response.status, 201);
  saved = (await response.json()).data;
  const document = await db.collection('calculations').findOne({ _id: new ObjectId(saved.id) });
  assert.equal(document.total, 3400000);
  assert.deepEqual(document.params, params);
  assert.equal(document.rulesVersion, 'rates-v2');
  assert.equal(document.currency, 'RUB');
  assert.equal(document.accessToken, undefined);
  assert.equal(document.accessTokenHash, createHash('sha256').update(saved.accessToken).digest('hex'));
  assert.ok(document.createdAt instanceof Date);
  assert.deepEqual(document.breakdown.map((article) => article.amount), [400000, 2400000, 450000, 150000]);
});

test('invalid, missing and unknown access credentials all return 404 without sending', async () => {
  const before = messages.length;
  for (const [id, token] of [
    ['wrong-id', saved.accessToken],
    [saved.id, undefined],
    [saved.id, 'x'.repeat(43)],
    [new ObjectId().toHexString(), saved.accessToken],
  ]) {
    const response = await post(`/api/calculations/${id}/email`, { email: 'recipient@example.com' }, token);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, 'NOT_FOUND');
  }
  assert.equal(messages.length, before);
});

test('invalid recipient is rejected while the saved snapshot remains readable', async () => {
  const response = await post(`/api/calculations/${saved.id}/email`, { email: 'invalid' }, saved.accessToken);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'VALIDATION_ERROR');
  assert.equal(await db.collection('calculations').countDocuments({ _id: new ObjectId(saved.id) }), 1);
});

test('real SMTP receives the saved snapshot and the response explicitly marks test mode', async () => {
  const response = await post(`/api/calculations/${saved.id}/email`, {
    email: 'recipient@example.com', params: { ...params, area: 1 }, total: 1,
  }, saved.accessToken);
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.status, 'accepted');
  assert.equal(data.testMode, true);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to.value[0].address, 'recipient@example.com');
  assert.match(messages[0].subject, /расчёт/i);
  assert.match(messages[0].text.replace(/\s/g, ''), /3400000/);
  assert.match(messages[0].text, /rates-v2/);
  assert.match(messages[0].html, /rates-v2/);
  assert.equal(messages[0].text.includes(saved.accessToken), false);
});

test('SMTP refusal returns an error and does not remove a saved calculation', async () => {
  await mail.closeMail();
  await new Promise((resolve) => smtp.close(resolve));
  smtp = null;
  const response = await post(`/api/calculations/${saved.id}/email`, { email: 'recipient@example.com' }, saved.accessToken);
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, 'EMAIL_FAILED');
  assert.equal(await db.collection('calculations').countDocuments({ _id: new ObjectId(saved.id) }), 1);
});

test('feedback is stored as a real MongoDB document with Cyrillic text', async () => {
  const response = await post('/api/feedback', { name: ' Иван ', email: 'ivan@example.com', message: ' Нужен дом с террасой. ' });
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(data.status, 'saved');
  const document = await db.collection('feedback').findOne({ _id: new ObjectId(data.id) });
  assert.equal(document.name, 'Иван');
  assert.equal(document.message, 'Нужен дом с террасой.');
  assert.ok(document.createdAt instanceof Date);
});

test('real MongoDB preserves a saved snapshot through close and restart', async () => {
  await database.closeDatabase();
  db = await database.connectDatabase();
  const snapshot = await db.collection('calculations').findOne({ _id: new ObjectId(saved.id) });
  assert.equal(snapshot.total, 3400000);
  assert.deepEqual(snapshot.params, params);
});
