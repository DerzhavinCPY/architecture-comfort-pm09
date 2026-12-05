import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { readConfig } from './config/env.js';
import { createContentRouter } from './modules/content/content.routes.js';
import { createCalculatorRouter } from './modules/calculator/calculator.routes.js';
import { createFeedbackRouter } from './modules/feedback/feedback.routes.js';
import { errorHandler, notFound } from './shared/error-handler.js';

export function createApp({ db = null, clientDist = readConfig().clientDist } = {}) {
  const app = express();
  app.locals.db = db;
  app.disable('x-powered-by');
  // Technical body limit protects resources; it is not an exam field restriction.
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '64kb' }));
  app.use('/api/content', createContentRouter());
  // Rebind only when the connection changes after background database startup.
  function connectedRouter(factory) {
    let activeDb = app.locals.db;
    let router = factory(activeDb);
    return (req, res, next) => {
      if (activeDb !== app.locals.db) {
        activeDb = app.locals.db;
        router = factory(activeDb);
      }
      router(req, res, next);
    };
  }
  app.use('/api/calculations', connectedRouter(createCalculatorRouter));
  app.use('/api/feedback', connectedRouter(createFeedbackRouter));
  app.use('/api', notFound);

  if (existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { index: false, dotfiles: 'deny', maxAge: 0 }));
    app.get(['/', '/calculator', '/services', '/about', '/contacts'], (req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
