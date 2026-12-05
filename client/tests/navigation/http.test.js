import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { request } from '../../src/shared/api/http.js';
import { getContent } from '../../src/shared/api/content.js';

let server;
const nativeFetch = globalThis.fetch;

before(async () => {
  server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/content') {
      res.end(JSON.stringify({ data: { company: { name: 'Архитектура Комфорта' }, services: [], reviews: [], gallery: [], heroImage: null } }));
      return;
    }
    if (req.url === '/api/echo') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      res.end(JSON.stringify({ data: { body: JSON.parse(raw), token: req.headers['x-calculation-token'], type: req.headers['content-type'], method: req.method } }));
      return;
    }
    if (req.url === '/api/conflict') {
      res.statusCode = 409;
      res.end(JSON.stringify({ error: { code: 'RULES_CHANGED', message: 'Тарифы обновлены', fields: { area: 'Проверьте площадь' }, preview: { total: 3400000, currency: 'RUB', rulesVersion: 'rates-v2' } } }));
      return;
    }
    if (req.url === '/api/invalid') {
      res.end('<html>Ошибка прокси</html>');
      return;
    }
    if (req.url === '/api/missing-data') {
      res.end('{}');
      return;
    }
    res.statusCode = 503;
    res.end(JSON.stringify({ error: { code: 'DATABASE_UNAVAILABLE', message: 'База данных недоступна' } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  globalThis.fetch = (path, options) => nativeFetch(new URL(path, `http://127.0.0.1:${port}`), options);
});

after(async () => {
  globalThis.fetch = nativeFetch;
  await new Promise(resolve => server.close(resolve));
});

test('getContent returns the public payload without a second data envelope', async () => {
  const content = await getContent();
  assert.equal(content.company.name, 'Архитектура Комфорта');
  assert.equal(content.data, undefined);
});

test('request serializes object body and preserves calculation token headers', async () => {
  const response = await request('/api/echo', { method: 'POST', body: { area: 100 }, headers: { 'X-Calculation-Token': 'session-secret' } });
  assert.deepEqual(response, { body: { area: 100 }, token: 'session-secret', type: 'application/json', method: 'POST' });
});

test('request keeps 409 details so a changed calculation can be reviewed', async () => {
  await assert.rejects(request('/api/conflict'), error => {
    assert.equal(error.status, 409);
    assert.equal(error.code, 'RULES_CHANGED');
    assert.equal(error.message, 'Тарифы обновлены');
    assert.deepEqual(error.fields, { area: 'Проверьте площадь' });
    assert.deepEqual(error.preview, { total: 3400000, currency: 'RUB', rulesVersion: 'rates-v2' });
    return true;
  });
});

test('request reports database failure without returning success', async () => {
  await assert.rejects(request('/api/unavailable'), error => error.status === 503 && error.code === 'DATABASE_UNAVAILABLE');
});

test('request rejects a broken or missing JSON data envelope', async () => {
  for (const path of ['/api/invalid', '/api/missing-data']) {
    await assert.rejects(request(path), error => error.code === 'INVALID_RESPONSE' && error.status === 200);
  }
});

test('request only accepts API paths and object request bodies', async () => {
  await assert.rejects(request('https://example.com/api/content'), TypeError);
  await assert.rejects(request('/api/echo', { method: 'POST', body: 'raw text' }), TypeError);
});

test('request forwards an aborted signal without converting it into success', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(request('/api/content', { signal: controller.signal }), error => error.name === 'AbortError');
});
