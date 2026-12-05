export async function request(path, options = {}) {
  if (typeof path !== 'string' || !path.startsWith('/api/')) {
    throw new TypeError('Путь запроса должен начинаться с /api/.');
  }
  const { method = 'GET', body, headers, signal } = options;
  if (body !== undefined && (body === null || typeof body !== 'object' || Array.isArray(body))) {
    throw new TypeError('Тело запроса должно быть объектом.');
  }
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');

  let response;
  try {
    response = await fetch(path, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (cause) {
    if (cause.name === 'AbortError') throw cause;
    const error = new Error('Не удалось связаться с сервером. Проверьте подключение и повторите попытку.');
    error.status = 0;
    error.code = 'NETWORK_ERROR';
    throw error;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    const error = new Error('Сервер вернул некорректный ответ. Повторите попытку позже.');
    error.status = response.status;
    error.code = 'INVALID_RESPONSE';
    throw error;
  }
  if (!response.ok || payload?.error) {
    const details = payload?.error;
    const error = new Error(details?.message || 'Не удалось выполнить запрос. Повторите попытку позже.');
    error.status = response.status;
    error.code = details?.code || 'HTTP_ERROR';
    error.fields = details?.fields;
    error.preview = details?.preview;
    throw error;
  }
  if (!payload || !Object.hasOwn(payload, 'data')) {
    const error = new Error('Сервер вернул неполные данные. Повторите попытку позже.');
    error.status = response.status;
    error.code = 'INVALID_RESPONSE';
    throw error;
  }
  return payload.data;
}
