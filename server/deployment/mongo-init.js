function required(name) {
  const value = process.env[name];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Missing database setting: ${name}`);
  }
  return value;
}

const databaseName = required('DATABASE_NAME');
const username = required('DATABASE_APP_USERNAME');
const password = required('DATABASE_APP_PASSWORD');

if (['admin', 'config', 'local'].includes(databaseName)) {
  throw new Error('Application database must be separate from system databases');
}
if (username === required('MONGO_INITDB_ROOT_USERNAME') || password === required('MONGO_INITDB_ROOT_PASSWORD')) {
  throw new Error('Application and administrative credentials must be separate');
}

const applicationDatabase = db.getSiblingDB(databaseName);
applicationDatabase.createUser({
  user: username,
  pwd: password,
  roles: [{ role: 'readWrite', db: databaseName }],
});
