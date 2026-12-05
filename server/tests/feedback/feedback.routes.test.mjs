import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { createFeedbackRouter } from '../../src/modules/feedback/feedback.routes.js';

const valid = { name: ' Анна Петрова ', email: ' anna@example.ru ', message: ' Хочу обсудить строительство. ' };

async function endpoint(t, db, onResponseFinished = () => {}) {
  const app = express();
  app.use((request, response, next) => {
    response.once('finish', onResponseFinished);
    next();
  });
  app.use(express.json());
  app.use('/api/feedback', createFeedbackRouter(db));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  return async (body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/feedback`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}

test('feedback API returns saved only after an acknowledged write of normalized fields', { timeout: 5000 }, async (t) => {
  let release;
  let signalWrite;
  let stored;
  let responseFinished = false;
  const id = '507f1f77bcf86cd799439011';
  const gate = new Promise((resolve) => { release = resolve; });
  const writeStarted = new Promise((resolve) => { signalWrite = resolve; });
  const post = await endpoint(t, {
    collection(name) {
      assert.equal(name, 'feedback');
      return { async insertOne(document) {
        stored = document;
        signalWrite();
        await gate;
        return { acknowledged: true, insertedId: { toString: () => id } };
      } };
    },
  }, () => { responseFinished = true; });
  const response = post({ ...valid, status: 'fake', createdAt: 'fake', $set: { role: 'admin' } });
  try {
    const firstEvent = await Promise.race([
      writeStarted.then(() => 'write'),
      response.then(() => 'response'),
    ]);
    assert.equal(firstEvent, 'write', 'success must require a database write');
    await new Promise(setImmediate);
    assert.ok(stored, 'request must reach the database write');
    assert.equal(responseFinished, false, 'HTTP response must wait for the database acknowledgement');
    assert.deepEqual(Object.keys(stored).sort(), ['createdAt', 'email', 'message', 'name']);
    assert.equal(stored.name, 'Анна Петрова');
    assert.equal(stored.email, 'anna@example.ru');
    assert.equal(stored.message, 'Хочу обсудить строительство.');
    assert.ok(stored.createdAt instanceof Date);
    assert.ok(Number.isFinite(stored.createdAt.getTime()));
  } finally {
    release();
  }
  assert.deepEqual(await response, { status: 201, body: { data: { id, status: 'saved' } } });
});

test('feedback API rejects direct invalid input before database access', async (t) => {
  const post = await endpoint(t, { collection() { assert.fail('invalid input must not reach the database'); } });
  for (const body of [
    {},
    { ...valid, name: ' \n ' },
    { ...valid, email: 'invalid' },
    { ...valid, message: { $ne: null } },
    [],
  ]) {
    const response = await post(body);
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.ok(Object.keys(response.body.error.fields).length > 0);
    assert.equal(response.body.data, undefined);
  }
});

test('feedback API reports unavailable database without claiming success', async (t) => {
  const post = await endpoint(t, null);
  const result = await post(valid);
  assert.equal(result.status, 503);
  assert.equal(result.body.error.code, 'DATABASE_UNAVAILABLE');
  assert.equal(result.body.data, undefined);
});

test('feedback API does not expose a database exception or accept an unacknowledged write', async (t) => {
  for (const insertOne of [
    async () => { throw new Error('private database connection detail'); },
    async () => ({ acknowledged: false }),
  ]) {
    const post = await endpoint(t, { collection: () => ({ insertOne }) });
    const result = await post(valid);
    assert.equal(result.status, 503);
    assert.equal(result.body.error.code, 'DATABASE_UNAVAILABLE');
    assert.equal(result.body.data, undefined);
    assert.equal(JSON.stringify(result.body).includes('private database connection detail'), false);
  }
});
