export function httpError(status, code, message, extra = {}) {
  return Object.assign(new Error(message), { status, code, ...extra });
}

export function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Запрошенный ресурс не найден.' } });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Тело запроса должно содержать корректный JSON.' } });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'VALIDATION_ERROR', message: 'Размер запроса превышает технический лимит 64 КБ.' } });
  }
  if (['charset.unsupported', 'encoding.unsupported'].includes(error.type)) {
    return res.status(415).json({ error: { code: 'VALIDATION_ERROR', message: 'Используйте JSON в кодировке UTF-8 и поддерживаемое сжатие.' } });
  }
  const expected = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 && typeof error.code === 'string';
  const body = expected
    ? { code: error.code, message: error.message }
    : { code: 'INTERNAL_ERROR', message: 'Не удалось обработать запрос. Повторите попытку позже.' };
  if (expected && error.fields) body.fields = error.fields;
  if (expected && error.preview) body.preview = error.preview;
  return res.status(expected ? error.status : 500).json({ error: body });
}
