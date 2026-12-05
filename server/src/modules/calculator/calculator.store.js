import { createHash, randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { httpError } from '../../shared/error-handler.js';

const calculationIdPattern = /^[a-f\d]{24}$/i;
const accessTokenPattern = /^[a-z\d_-]{43}$/i;

function hashAccessToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function databaseUnavailable() {
  return httpError(503, 'DATABASE_UNAVAILABLE', 'Хранилище расчётов временно недоступно.');
}

function calculationNotFound() {
  return httpError(404, 'NOT_FOUND', 'Сохранённый расчёт не найден.');
}

export async function saveCalculation(db, calculation) {
  if (!db) {
    throw databaseUnavailable();
  }

  const accessToken = randomBytes(32).toString('base64url');
  const createdAt = new Date();
  const document = { ...calculation, createdAt, accessTokenHash: hashAccessToken(accessToken) };

  let result;
  try {
    result = await db.collection('calculations').insertOne(document);
  } catch {
    throw databaseUnavailable();
  }
  if (!result.acknowledged) {
    throw databaseUnavailable();
  }

  return {
    id: result.insertedId.toHexString(),
    accessToken,
    calculation,
    createdAt: createdAt.toISOString(),
  };
}

export async function findSavedCalculation(db, id, accessToken) {
  if (typeof id !== 'string' || !calculationIdPattern.test(id) ||
      typeof accessToken !== 'string' || !accessTokenPattern.test(accessToken)) {
    throw calculationNotFound();
  }
  if (!db) {
    throw databaseUnavailable();
  }

  let document;
  try {
    document = await db.collection('calculations').findOne(
      { _id: new ObjectId(id), accessTokenHash: hashAccessToken(accessToken) },
      { projection: { accessTokenHash: 0 } },
    );
  } catch {
    throw databaseUnavailable();
  }
  if (!document) {
    throw calculationNotFound();
  }
  return document;
}
