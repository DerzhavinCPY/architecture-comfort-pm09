import { request } from './http.js';

export function getContent() {
  return request('/api/content');
}
