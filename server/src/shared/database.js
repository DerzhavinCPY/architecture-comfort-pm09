import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { readConfig } from '../config/env.js';
import { httpError } from './error-handler.js';

let client;
let localProcess;
let connection;
let closing = false;

async function openClient(uri, dbName) {
  const candidate = new MongoClient(uri, {
    serverSelectionTimeoutMS: 3000,
    connectTimeoutMS: 3000,
    socketTimeoutMS: 10000,
  });
  try {
    await candidate.connect();
    const db = candidate.db(dbName);
    await db.command({ ping: 1 });
    client = candidate;
    return db;
  } catch (error) {
    await candidate.close();
    throw error;
  }
}

export async function connectDatabase() {
  if (connection) return connection;
  closing = false;
  const config = readConfig();
  connection = (async () => {
    try {
      const uri = config.mongoUri || `mongodb://127.0.0.1:${config.mongoPort}`;
      try {
        return await openClient(uri, config.mongoDb);
      } catch {
        if (config.mongoUri || !config.mongoLocal) throw new Error('Connection unavailable');
      }
      await mkdir(config.mongoDataPath, { recursive: true });
      await mkdir(config.mongoBinaryPath, { recursive: true });
      // Force every binary/archive into the project, including runtime downloads.
      process.env.MONGOMS_DOWNLOAD_DIR = config.mongoBinaryPath;
      process.env.MONGOMS_PREFER_GLOBAL_PATH = 'false';
      const { MongoBinary } = await import('mongodb-memory-server-core');
      const binary = await MongoBinary.getPath({
        downloadDir: config.mongoBinaryPath,
        ...(config.mongoVersion ? { version: config.mongoVersion } : {}),
      });
      if (closing) throw new Error('Connection closed');
      // Use the package only as a binary loader. Native spawn hides the entire
      // process chain and preserves the exact configured port without a helper.
      localProcess = spawn(binary, [
        '--bind_ip', '127.0.0.1', '--port', String(config.mongoPort),
        '--dbpath', config.mongoDataPath, '--storageEngine', 'wiredTiger',
        '--logpath', path.join(config.mongoDataPath, 'mongod.log'), '--logappend',
      ], { windowsHide: true, stdio: 'ignore' });
      const child = localProcess;
      await new Promise((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
      for (let attempt = 0; attempt < 10; attempt++) {
        if (closing || child.exitCode !== null || child.signalCode !== null) throw new Error('Local MongoDB stopped');
        try {
          return await openClient(`mongodb://127.0.0.1:${config.mongoPort}`, config.mongoDb);
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }
      throw new Error('Local MongoDB startup timed out');
    } catch {
      if (localProcess && localProcess.exitCode === null && localProcess.signalCode === null) localProcess.kill();
      localProcess = undefined;
      connection = undefined;
      throw httpError(503, 'DATABASE_UNAVAILABLE', 'База данных недоступна. Повторите попытку позже.');
    }
  })();
  return connection;
}

export async function closeDatabase() {
  closing = true;
  const child = localProcess;
  if (child && child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    // Shutdown only the process this module owns; never stop an external DB.
    if (client) await client.db('admin').command({ shutdown: 1 }).catch(() => {});
    const stopped = await Promise.race([
      exited.then(() => true),
      new Promise((resolve) => { const timer = setTimeout(() => resolve(false), 10000); timer.unref(); }),
    ]);
    if (!stopped) { child.kill(); await exited; }
  }
  if (client) await client.close();
  client = undefined;
  localProcess = undefined;
  connection = undefined;
}
