const fieldNames = ['area', 'floors', 'foundation', 'wallMaterial', 'roof', 'options'];

function validate(values, choices) {
  const fields = {};
  const area = typeof values.area === 'string' && values.area.trim() ? Number(values.area) : NaN;
  const floors = typeof values.floors === 'string' && values.floors.trim() ? Number(values.floors) : NaN;
  if (!Number.isFinite(area) || area <= 0) fields.area = 'Введите площадь больше нуля.';
  if (!Number.isSafeInteger(floors) || floors < 1) fields.floors = 'Введите положительное целое количество этажей.';
  for (const name of ['foundation', 'wallMaterial', 'roof']) {
    if (!choices[name].some(({ value }) => value === values[name])) fields[name] = 'Выберите вариант из списка.';
  }
  if (!Array.isArray(values.options) || new Set(values.options).size !== values.options.length ||
      values.options.some((option) => !choices.options.some(({ value }) => value === option))) {
    fields.options = 'Выберите дополнительные опции из списка без повторений.';
  }
  return {
    fields,
    params: { area, floors, foundation: values.foundation, wallMaterial: values.wallMaterial, roof: values.roof, options: [...values.options] },
  };
}

function copyPreview(value) {
  if (!value || !value.params || !Array.isArray(value.params.options) ||
      !Array.isArray(value.breakdown) || !value.breakdown.length ||
      !Number.isSafeInteger(value.total) || value.total < 0 || value.currency !== 'RUB' ||
      typeof value.rulesVersion !== 'string' || !value.rulesVersion ||
      value.breakdown.some((row) => typeof row.code !== 'string' || typeof row.label !== 'string' || !Number.isSafeInteger(row.amount) || row.amount < 0)) {
    throw new Error('Invalid calculation response');
  }
  const sum = value.breakdown.reduce((total, row) => total + row.amount, 0);
  if (!Number.isSafeInteger(sum) || sum !== value.total) throw new Error('Invalid calculation total');
  return {
    params: Object.fromEntries(fieldNames.map((name) => [name, name === 'options' ? [...value.params.options] : value.params[name]])),
    breakdown: value.breakdown.map(({ code, label, amount }) => ({ code, label, amount })),
    total: value.total, currency: value.currency, rulesVersion: value.rulesVersion,
  };
}

function explain(error) {
  const messages = {
    VALIDATION_ERROR: 'Проверьте заполнение полей.',
    DATABASE_UNAVAILABLE: 'База данных временно недоступна. Расчёт не сохранён. Попробуйте ещё раз.',
    PRICING_UNAVAILABLE: 'Расчёт стоимости временно недоступен. Попробуйте позже.',
    EMAIL_FAILED: 'Не удалось отправить письмо. Сохранённый расчёт доступен для повторной отправки.',
    MAIL_UNAVAILABLE: 'Почтовый сервис временно недоступен. Расчёт сохранён — попробуйте отправить письмо позже.',
    NOT_FOUND: 'Доступ к сохранённому расчёту не подтверждён. Рассчитайте стоимость и сохраните её заново.',
  };
  return messages[error?.code] || 'Не удалось выполнить запрос. Проверьте соединение и попробуйте ещё раз.';
}

export function createCalculatorSession(request) {
  let state = {
    values: { area: '', floors: '1', foundation: '', wallMaterial: '', roof: '', options: [] },
    options: null, optionsStatus: 'loading', optionsError: '', fields: {},
    preview: null, saved: null, conflict: false, busy: '', message: '', error: '',
    email: '', emailError: '', emailReceipt: null,
  };
  const listeners = new Set();
  let revision = 0;
  let optionsRevision = 0;
  let pending = null;
  let optionsPending = null;

  function update(patch) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function invalidate() {
    revision += 1;
    pending?.abort();
    pending = null;
  }

  async function perform(kind, path, options, success, failure) {
    const current = ++revision;
    const controller = new AbortController();
    pending = controller;
    update({ busy: kind, error: '', message: '', emailError: '' });
    try {
      const data = await request(path, { ...options, signal: controller.signal });
      if (current === revision) success(data);
    } catch (error) {
      if (current === revision) failure(error);
    } finally {
      if (current === revision) {
        pending = null;
        update({ busy: '' });
      }
    }
  }

  function showError(error) {
    const fields = {};
    for (const name of fieldNames) {
      if (typeof error?.fields?.[name] === 'string') fields[name] = error.fields[name];
    }
    update({ error: explain(error), fields });
  }

  async function loadOptions() {
    const current = ++optionsRevision;
    optionsPending?.abort();
    const controller = new AbortController();
    optionsPending = controller;
    update({ optionsStatus: 'loading', optionsError: '' });
    try {
      const data = await request('/api/calculations/options', { signal: controller.signal });
      if (current !== optionsRevision) return;
      for (const name of ['foundation', 'wallMaterial', 'roof', 'options']) {
        if (!Array.isArray(data?.[name]) || !data[name].length || data[name].some((item) => typeof item.value !== 'string' || typeof item.label !== 'string')) {
          throw new Error('Invalid options response');
        }
      }
      if (typeof data.pricingAvailable !== 'boolean') throw new Error('Invalid pricing availability');
      const values = { ...state.values };
      for (const name of ['foundation', 'wallMaterial', 'roof']) {
        if (!values[name]) values[name] = data[name][0].value;
      }
      update({ options: data, optionsStatus: 'ready', optionsError: '', values });
    } catch (error) {
      if (current === optionsRevision) update({ optionsStatus: 'error', optionsError: explain(error) });
    } finally {
      if (current === optionsRevision) optionsPending = null;
    }
  }

  function change(name, value) {
    if (!fieldNames.includes(name)) return;
    const next = name === 'options' ? [...value] : value;
    const same = name === 'options' ? state.values.options.length === next.length && state.values.options.every((item, index) => item === next[index]) : state.values[name] === next;
    if (same) return;
    invalidate();
    update({
      values: { ...state.values, [name]: next }, fields: {}, preview: null, saved: null,
      conflict: false, busy: '', message: '', error: '', emailError: '', emailReceipt: null,
    });
  }

  async function calculate() {
    if (state.busy) return;
    if (state.optionsStatus !== 'ready' || !state.options?.pricingAvailable) {
      update({ error: 'Расчёт стоимости пока недоступен. Попробуйте позже.' });
      return;
    }
    const { fields, params } = validate(state.values, state.options);
    update({ fields, error: '', message: '' });
    if (Object.keys(fields).length) return;
    update({ preview: null, saved: null, conflict: false, emailReceipt: null });
    await perform('preview', '/api/calculations/preview', { method: 'POST', body: { params } },
      (data) => update({ preview: copyPreview(data) }), showError);
  }

  async function save() {
    if (state.busy || !state.preview || state.saved) return;
    const shown = state.preview;
    await perform('save', '/api/calculations', { method: 'POST', body: { params: shown.params, rulesVersion: shown.rulesVersion } },
      (data) => {
        if (typeof data?.id !== 'string' || !data.id || typeof data.accessToken !== 'string' || !data.accessToken || typeof data.createdAt !== 'string') throw new Error('Invalid saved calculation');
        const calculation = copyPreview(data.calculation);
        update({ saved: { id: data.id, accessToken: data.accessToken, calculation, createdAt: data.createdAt }, preview: calculation, conflict: false, message: 'Расчёт сохранён.' });
      },
      (error) => {
        if (error?.status === 409 && error.code === 'RULES_CHANGED' && error.preview) {
          try {
            update({ preview: copyPreview(error.preview), saved: null, conflict: true, error: '', message: '' });
          } catch (invalidResponse) {
            showError(invalidResponse);
          }
        } else showError(error);
      });
  }

  function changeEmail(email) {
    update({ email, emailError: '', emailReceipt: null, error: '', message: '' });
  }

  async function sendEmail() {
    if (state.busy || !state.saved || !state.preview) return;
    const email = state.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      update({ emailError: 'Введите корректный email, например name@example.ru.' });
      return;
    }
    const snapshot = state.saved;
    update({ emailReceipt: null });
    await perform('email', `/api/calculations/${encodeURIComponent(snapshot.id)}/email`, {
      method: 'POST', body: { email }, headers: { 'X-Calculation-Token': snapshot.accessToken },
    }, (data) => {
      if (data?.status !== 'accepted' || typeof data.testMode !== 'boolean') throw new Error('Invalid email response');
      update({ emailReceipt: { status: data.status, testMode: data.testMode, ...(typeof data.previewUrl === 'string' ? { previewUrl: data.previewUrl } : {}) } });
    }, (error) => {
      update({ error: explain(error), emailError: typeof error?.fields?.email === 'string' ? error.fields.email : '' });
    });
  }

  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    loadOptions, change, calculate, save, changeEmail, sendEmail,
    dispose() {
      invalidate();
      optionsRevision += 1;
      optionsPending?.abort();
      optionsPending = null;
    },
  };
}
