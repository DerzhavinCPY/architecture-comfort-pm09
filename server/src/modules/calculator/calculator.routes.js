import { Router } from 'express';
import { httpError } from '../../shared/error-handler.js';
import { sendCalculationEmail } from '../../shared/mail.js';
import { buildCalculationEmail, calculatePreview, getCalculatorOptions } from './calculator.service.js';
import { findSavedCalculation, saveCalculation } from './calculator.store.js';
import { validateEmail } from './calculator.validation.js';

export function createCalculatorRouter(db) {
  const router = Router();

  router.get('/options', (_request, response) => {
    response.json({ data: getCalculatorOptions() });
  });

  router.post('/preview', (request, response) => {
    response.json({ data: calculatePreview(request.body?.params) });
  });

  router.post('/', async (request, response) => {
    const calculation = calculatePreview(request.body?.params);
    const version = request.body?.rulesVersion;
    if (typeof version !== 'string' || !version.trim()) {
      throw httpError(400, 'VALIDATION_ERROR', 'Укажите версию тарифов проекта.', {
        fields: { rulesVersion: 'Сначала рассчитайте предварительную стоимость.' },
      });
    }
    if (version !== calculation.rulesVersion) {
      throw httpError(409, 'RULES_CHANGED', 'Тарифы проекта изменились. Подтвердите новый расчёт.', {
        preview: calculation,
      });
    }

    const data = await saveCalculation(db, calculation);
    response.set('Cache-Control', 'no-store').status(201).json({ data });
  });

  router.post('/:id/email', async (request, response) => {
    const snapshot = await findSavedCalculation(db, request.params.id, request.get('X-Calculation-Token'));
    const email = validateEmail(request.body?.email);
    const data = await sendCalculationEmail(email, buildCalculationEmail(snapshot));
    response.json({ data });
  });

  return router;
}
