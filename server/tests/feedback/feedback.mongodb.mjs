import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { MongoClient, ObjectId } from 'mongodb';
import { createFeedbackRouter } from '../../src/modules/feedback/feedback.routes.js';

const uri = process.env.FEEDBACK_TEST_MONGODB_URI;
if (!uri) throw new Error('Для этой проверки задайте FEEDBACK_TEST_MONGODB_URI тестового MongoDB-сервера.');

test('feedback HTTP success corresponds to a readable document in real MongoDB', async (t) => {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(`feedback_test_${randomUUID().replaceAll('-', '')}`);
  let server;
  t.after(async () => {
    try {
      if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    } finally {
      try { await db.dropDatabase(); } finally { await client.close(); }
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/api/feedback', createFeedbackRouter(db));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/feedback`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: ' Анна ', email: ' anna@example.ru ', message: ' Проверка сохранения сообщения. ', createdAt: 'fake' }),
  });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.data.status, 'saved');
  const document = await db.collection('feedback').findOne({ _id: new ObjectId(result.data.id) });
  assert.ok(document, 'server response must identify an existing MongoDB document');
  assert.deepEqual(Object.keys(document).sort(), ['_id', 'createdAt', 'email', 'message', 'name']);
  assert.equal(document.name, 'Анна');
  assert.equal(document.email, 'anna@example.ru');
  assert.equal(document.message, 'Проверка сохранения сообщения.');
  assert.ok(document.createdAt instanceof Date);
  assert.equal(await db.collection('feedback').countDocuments(), 1);
});
