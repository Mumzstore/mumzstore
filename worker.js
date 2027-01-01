/* Keeps a ready copy of the Sheet's products next to the site, so the first visit does not wait for Google.
   The page still asks the Sheet itself right after, and orders never pass through here. */
const SHEET = 'https://script.google.com/macros/s/AKfycbyQgInDtnLt7MLJR9EC58_cZ9bOG5gI2fNrUjk9srUg16uMaH38pTzpI2jb7g6Cjnq37g/exec';

async function refresh(env) {
  const res = await fetch(SHEET, { signal: AbortSignal.timeout(25000) });
  const text = await res.text(), data = JSON.parse(text);
  if (!data.ok || !Array.isArray(data.products) || !data.settings) throw new Error('Unexpected answer from the Sheet');
  if (text !== await env.CATALOG.get('catalog')) await env.CATALOG.put('catalog', text);
  return text;
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/catalog') return env.ASSETS.fetch(request);
    try {
      const text = await env.CATALOG.get('catalog') || await refresh(env);
      return new Response(text, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    } catch (e) { return new Response('null', { status: 503, headers: { 'content-type': 'application/json' } }); }
  },
  async scheduled(event, env) { await refresh(env); }
};
