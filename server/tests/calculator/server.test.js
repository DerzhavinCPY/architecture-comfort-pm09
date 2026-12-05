import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';

let server;
let base;

before(async () => {
  const { createApp } = await import('../../src/app.js');
  const app = createApp({ db: null, clientDist: path.resolve('missing-client-build') });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('unknown API URLs return JSON 404 even when the browser accepts HTML', async () => {
  const response = await fetch(`${base}/api/missing`, { headers: { Accept: 'text/html' } });
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal((await response.json()).error.code, 'NOT_FOUND');
});

test('malformed JSON returns a safe validation error without a stack', async () => {
  const response = await fetch(`${base}/api/calculations/preview`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken',
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.equal(body.error.stack, undefined);
  assert.equal(body.error.body, undefined);
});

test('unsupported JSON charset is a client error rather than an internal failure', async () => {
  const response = await fetch(`${base}/api/calculations/preview`, {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=iso-8859-1' }, body: '{}',
  });
  assert.equal(response.status, 415);
  assert.equal((await response.json()).error.code, 'VALIDATION_ERROR');
});

test('public content contains complete typed company data without a database', async () => {
  const response = await fetch(`${base}/api/content`);
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.company.name, 'Архитектура Комфорта');
  assert.equal(data.company.email, 'info@architecturecomfort.ru');
  assert.equal(typeof data.company.team, 'string');
  assert.ok(data.company.history.some((entry) => entry.year === 2010));
  assert.ok(data.company.history.some((entry) => entry.year === 2015));
  assert.equal(data.company.mapVerified, false);
  assert.equal(data.reviews.length, 3);
  assert.equal(data.services.length, 5);
});

test('preview is available without MongoDB and ignores browser-supplied prices', async () => {
  const response = await fetch(`${base}/api/calculations/preview`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params: { area: 100, floors: 2, foundation: 'strip', wallMaterial: 'brick', roof: 'pitched', options: [] }, total: 1 }),
  });
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.total, 3250000);
  assert.deepEqual(data.breakdown.map((item) => item.amount), [400000, 2400000, 450000]);
});

test('saving cannot report success without MongoDB', async () => {
  const response = await fetch(`${base}/api/calculations`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params: { area: 100, floors: 2, foundation: 'strip', wallMaterial: 'brick', roof: 'pitched', options: [] }, rulesVersion: 'rates-v2' }),
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'DATABASE_UNAVAILABLE');
});

test('feedback cannot report a saved message without MongoDB', async () => {
  const response = await fetch(`${base}/api/feedback`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Иван', email: 'ivan@example.com', message: 'Запрос на строительство' }),
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'DATABASE_UNAVAILABLE');
});
