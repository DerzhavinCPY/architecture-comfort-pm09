import { httpError } from '../../shared/error-handler.js';
import { getOptionLabel } from './house-options.js';

const emailLocalPart = /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(?:\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*$/u;
const emailDomain = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u;

export function validateParams(params) {
  if (!params || typeof params !== 'object' || Array.isArray(params)) {
    throw httpError(400, 'VALIDATION_ERROR', 'Укажите параметры дома.', {
      fields: { params: 'Ожидается объект с параметрами дома.' },
    });
  }

  const { area, floors, foundation, wallMaterial, roof, options } = params;
  const fields = {};

  if (!Number.isFinite(area) || area <= 0) {
    fields.area = 'Укажите общую площадь всех этажей больше нуля.';
  }
  if (!Number.isSafeInteger(floors) || floors <= 0) {
    fields.floors = 'Укажите положительное целое количество этажей в допустимом числовом диапазоне.';
  }
  if (!getOptionLabel('foundation', foundation)) {
    fields.foundation = 'Выберите тип фундамента.';
  }
  if (!getOptionLabel('wallMaterial', wallMaterial)) {
    fields.wallMaterial = 'Выберите материал стен.';
  }
  if (!getOptionLabel('roof', roof)) {
    fields.roof = 'Выберите тип крыши.';
  }
  if (!Array.isArray(options) ||
      new Set(options).size !== options.length ||
      [...options].some((option) => !getOptionLabel('options', option))) {
    fields.options = 'Выберите допустимые дополнительные опции без повторов.';
  }

  if (Object.keys(fields).length) {
    throw httpError(400, 'VALIDATION_ERROR', 'Проверьте параметры дома.', { fields });
  }

  return { area, floors, foundation, wallMaterial, roof, options: [...options] };
}

export function validateEmail(value) {
  const email = typeof value === 'string' ? value.trim() : '';
  const [localPart, domain, extraPart] = email.split('@');
  if (!domain || extraPart !== undefined || !emailLocalPart.test(localPart) || !emailDomain.test(domain)) {
    throw httpError(400, 'VALIDATION_ERROR', 'Проверьте адрес электронной почты.', {
      fields: { email: 'Укажите один корректный адрес электронной почты.' },
    });
  }
  return email;
}
