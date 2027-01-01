/* Keeps a ready copy of the Sheet's products next to the site, so the first visit does not wait for Google.
   The page still asks the Sheet itself right after, and orders never pass through here. */
const SHEET = 'https://script.google.com/macros/s/AKfycbyQgInDtnLt7MLJR9EC58_cZ9bOG5gI2fNrUjk9srUg16uMaH38pTzpI2jb7g6Cjnq37g/exec';

const HOST = 'mumzstore.com';
/* Products whose details are confirmed, by number. Only these are offered to Google: the others
   work for shoppers, but their pages say noindex and stay out of the sitemap. */
const CONFIRMED = [];

const SITE = `https://${HOST}`;
const TEXT = {
  ar: { name: 'ممزستور', title: 'ممزستور | متجر الأمهات والأطفال', about: 'مستلزمات مختارة للأم والطفل مع توصيل لباب البيت في مصر.', heading: 'لأول أيامه، ولكل اللي جي', stock: 'متوفر', sold: 'نفدت الكمية', gone: 'هذا المنتج غير متاح', money: n => `${n.toLocaleString('en-US')} ج.م` },
  en: { name: 'Mumzstore', title: 'Mumzstore | Mom & Baby Store', about: 'Considered essentials for mother and baby, delivered across Egypt.', heading: 'For the first days, and all that follow', stock: 'In stock', sold: 'Sold out', gone: 'This product is not available', money: n => `EGP ${n.toLocaleString('en-US')}` }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const address = (lang, id) => SITE + (lang === 'en' ? '/en' : '') + (id === null ? '/' : `/p/${id}`);
const short = s => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > 160 ? s.slice(0, 157).replace(/\s\S*$/, '') + '…' : s; };

/* The photo WhatsApp and Facebook show with a link: 1200x630 JPGs in images/share, each made from the main photo named here.
   When a main photo is changed in the Sheet, or a product is new, its main photo is used as it is until a JPG is added. */
const SHARE = {
  100: 'yFrL5FdV', 101: '1-hd', 102: '1', 103: '2-hd', 104: '1-hd', 105: '1-hd', 106: '1', 107: '4-hd', 108: '7-hd',
  109: '6-hd', 110: '1-hd', 111: '1-hd', 112: '1-hd', 113: '1-sim', 114: '1-hd'
};
function shareImage(p, lang) {
  if (!p) return { url: `${SITE}/images/share/home${lang === 'en' ? '-en' : ''}-v2.jpg`, ready: true };
  const main = String(p.image || ''), made = SHARE[p.id];
  if (made && (main.includes(`/${made}/`) || main.endsWith(`/${p.id}/${made}.webp`))) return { url: `${SITE}/images/share/${p.id}.jpg`, ready: true };
  return main ? { url: /^https?:/.test(main) ? main : `${SITE}/${main.replace(/^\//, '')}`, ready: false } : shareImage(null, lang);
}

/* Sold out: no stock left, or "خلص" chosen in the Sheet's photos tab for the whole product or for every colour */
const SOLD_MARK = 'images/sold-out.webp';
const soldOut = p => p.stockLeft === 0 || !!p.images?.includes(SOLD_MARK) || (!!p.photos?.length && p.photos.every(l => l.includes(SOLD_MARK)));

/* Builds one page: its title, description, language links, and the main words Google reads before the shop starts */
async function page(request, env, lang, id) {
  const file = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
  let html = await file.text(), data = null;
  try { const saved = await env.CATALOG.get('products'); data = saved && JSON.parse(saved); } catch (e) { console.error(e); }
  const t = TEXT[lang], p = id === null || !data ? null : data.products.find(x => x.id === id);
  const missing = id !== null && !!data && !p;
  const name = p ? p.name[lang] : missing ? t.gone : t.heading, title = p ? `${name} | ${t.name}` : missing ? `${t.gone} | ${t.name}` : t.title;
  const about = short(p?.desc?.[lang]) || t.about, url = address(lang, id);
  const noindex = id !== null && !CONFIRMED.includes(id);
  const photo = shareImage(p, lang);
  const info = `<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="${t.name}">
<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'ar_EG'}">
<meta property="og:image" content="${esc(photo.url)}">
${photo.ready ? '<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' : ''}<meta property="og:image:alt" content="${esc(name)}">
<meta name="twitter:card" content="summary_large_image">
${missing ? '' : `<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="ar" href="${address('ar', id)}">
<link rel="alternate" hreflang="en" href="${address('en', id)}">
<link rel="alternate" hreflang="x-default" href="${address('ar', id)}">`}
${noindex ? '<meta name="robots" content="noindex">' : ''}
${data ? `<script>window.pageCatalog = ${JSON.stringify(data).replace(/</g, '\\u003c')};</script>` : ''}`;
  const put = (from, to) => { if (!html.includes(from)) console.error('Missing in index.html: ' + from); html = html.replace(from, () => to); };
  html = html.replace(/<title>[\s\S]*?<!-- \/PAGE INFO -->/, () => info + '\n<!-- /PAGE INFO -->');
  if (lang === 'en') put('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">');
  const price = x => `<p class="price">${esc(t.money(x.price))}</p>`;
  if (p) {
    put('<div id="pdp" hidden></div>', `<div id="pdp"><div class="wrap section"><h1>${esc(name)}</h1>${price(p)}<p>${soldOut(p) ? t.sold : t.stock}</p><p>${esc(p.desc?.[lang])}</p></div></div>`);
    put('<div id="home">', '<div id="home" hidden>');
  } else if (id === null) {
    put('<div class="wrap" id="hero"></div>', `<div class="wrap" id="hero"><div><h1>${esc(name)}</h1><p>${esc(t.about)}</p></div></div>`);
    if (data) put('<div class="grid" id="grid"></div>', `<div class="grid" id="grid">${data.products.map(x => `<article><h3><a href="${address(lang, x.id)}">${esc(x.name[lang])}</a></h3>${price(x)}</article>`).join('')}</div>`);
  }
  return new Response(html, { status: missing ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' } });
}

function sitemap() {
  const both = id => ['ar', 'en'].map(lang => `  <url><loc>${address(lang, id)}</loc>${[['ar', 'ar'], ['en', 'en'], ['x-default', 'ar']].map(([code, l]) => `<xhtml:link rel="alternate" hreflang="${code}" href="${address(l, id)}"/>`).join('')}</url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[null, ...CONFIRMED].map(both).join('\n')}\n</urlset>\n`, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}

/* Videos in pieces: iPhones only play a video when the site can send the part they ask for */
async function video(request, env) {
  const file = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
  const ask = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || ''), headers = new Headers(file.headers);
  headers.set('accept-ranges', 'bytes');
  if (file.status !== 200 || request.method !== 'GET' || !ask || (!ask[1] && !ask[2])) return new Response(file.body, { status: file.status, headers });
  const data = await file.arrayBuffer(), size = data.byteLength;
  const from = ask[1] ? +ask[1] : Math.max(0, size - +ask[2]), to = ask[1] && ask[2] ? Math.min(+ask[2], size - 1) : size - 1;
  if (from > to || from >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  headers.set('content-range', `bytes ${from}-${to}/${size}`); headers.set('content-length', String(to - from + 1));
  return new Response(data.slice(from, to + 1), { status: 206, headers });
}

async function refresh(env) {
  const res = await fetch(SHEET, { signal: AbortSignal.timeout(25000) });
  const text = await res.text(), data = JSON.parse(text);
  if (!data.ok || !Array.isArray(data.products) || !data.settings) throw new Error('Unexpected answer from the Sheet');
  if (text !== await env.CATALOG.get('products')) await env.CATALOG.put('products', text);
  return text;
}

let asked = 0;   /* last time a page reported that the Sheet has changed */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    /* One address only: www and http move permanently to https://mumzstore.com */
    if (url.hostname === 'www.' + HOST || (url.hostname === HOST && url.protocol === 'http:')) {
      return Response.redirect(`https://${HOST}${url.pathname}${url.search}`, 301);
    }
    const at = /^(\/en(?=\/|$))?(?:\/p\/(\d{1,9}))?(\/?)$/.exec(url.pathname);
    if (at && (request.method === 'GET' || request.method === 'HEAD')) {
      const right = (at[1] || '') + (at[2] ? `/p/${+at[2]}` : '/');
      if (url.pathname !== right) return Response.redirect(url.origin + right + url.search, 301);
      return page(request, env, at[1] ? 'en' : 'ar', at[2] ? +at[2] : null);
    }
    if (url.pathname === '/sitemap.xml') return sitemap();
    if (url.pathname.startsWith('/videos/')) return video(request, env);
    if (url.pathname !== '/catalog') return env.ASSETS.fetch(request);
    /* A page saw newer data in the Sheet: read the Sheet again now instead of waiting for the next 5 minutes */
    if (url.searchParams.has('new')) {
      if (Date.now() - asked > 20000) { asked = Date.now(); ctx.waitUntil(refresh(env).catch(e => { asked = 0; console.error(e); })); }
      return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
    }
    try {
      const data = JSON.parse(await env.CATALOG.get('products') || await refresh(env));
      return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    } catch (e) { return new Response('null', { status: 503, headers: { 'content-type': 'application/json' } }); }
  },
  async scheduled(event, env) { await refresh(env); }
};
