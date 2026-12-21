import { offlineRequest } from './offline.js';
import { request } from './native.js';

export const SITE = 'https://wohi.applicat.cloud';

// Keep partial queries on the device. Only a submitted query with no local
// match needs the web dictionary. Sessions and sync always use the same host.
export async function apiFetch(path, options = {}) {
  const url = new URL(path, SITE);
  if (url.origin !== SITE || !url.pathname.startsWith('/api/')) throw new TypeError('无效的接口地址。');
  const { signal } = options;
  const check = () => {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  };
  check();
  let local;
  if (['/api/info', '/api/suggestions', '/api/lookup'].includes(url.pathname)) {
    local = await offlineRequest(path, options);
    check();
    if (url.pathname !== '/api/lookup' || !local.ok || !navigator.onLine) return local;
    if ((await local.clone().json()).status !== 'not_found') return local;
  }
  try {
    check();
    if (!navigator.onLine) throw new TypeError('网络不可用。');
    const response = await request(url.href, options);
    check();
    return response;
  } catch (error) {
    check();
    if (local) return local;
    throw error;
  }
}
