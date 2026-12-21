// The app's fetch adapter calls this only for dictionary routes. No account
// data or authentication cookies are needed to search the packaged assets.
async function readJSON(file) {
  const response = await fetch('/offline/' + file);
  if (!response.ok) throw new Error('无法读取本地词库。');
  return response.json();
}

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

let manifest;
let search;

export async function offlineRequest(url, options = {}) {
  const { pathname, searchParams } = new URL(url, 'https://localhost');
  const lookup = pathname === '/api/lookup';
  const info = pathname === '/api/info';
  if (!lookup && !info && pathname !== '/api/suggestions') return reply({ code: 'not_found' }, 404);
  if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  let body;
  if (lookup) {
    try {
      body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
    } catch {
      return reply({ code: 'invalid_json', message: '请求格式无效。' }, 400);
    }
  }
  const lang = (lookup ? body?.lang : searchParams.get('lang')) ?? 'en';
  if (lang !== 'en' && lang !== 'ja') return reply({ code: 'invalid_language', message: '请选择英语或日语词库。' }, 400);
  const input = lookup ? body?.query : searchParams.get('q');
  const query = typeof input === 'string' ? input.trim() : '';
  if (!info && (!query || [...query].length > 80 || !/[\p{L}\p{N}]/u.test(query))) {
    return reply({ code: 'invalid_query', message: '请输入 1–80 个字符的词语。' }, 400);
  }

  manifest ??= readJSON('manifest.json').catch(error => {
    manifest = undefined;
    throw error;
  });
  const config = (await manifest)[lang];
  if (info) return reply({ entries: config.count });
  if (!search) {
    const { createDictionary } = await import('/offline/engine.js');
    // Simultaneous first suggestions and lookups share one index load.
    search ??= createDictionary(readJSON);
  }
  const result = await search(lang, config, query, !lookup, options.signal);
  if (!lookup) return reply(result);
  const found = result.entries.length > 0;
  return reply({ ...result, status: found ? 'ok' : 'not_found', source: found ? 'local' : null });
}
