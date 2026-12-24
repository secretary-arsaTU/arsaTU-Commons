'use strict';
// รูปหน้าแรกของแต่ละระบบ (อัตโนมัติ): ใช้รูปที่แอดมินตั้งไว้ -> og:image ของเว็บ -> ภาพจับหน้าจอ (WordPress mShots)
const st = require('../lib/store');
const { getHtml, meta } = require('../lib/net');
const cacheImg = {};
async function og(url) {
  const g = await getHtml(url, 5000); if (!g) return '';
  const c = meta(g.html, ['og:image', 'twitter:image']); if (!c) return '';
  try { const abs = new URL(c, g.url).href; return /^https?:/.test(abs) ? abs : ''; } catch (e) { return ''; }
}
module.exports = async function (req, res) {
  try {
    const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
    const r = (await st.read('Systems')).find((x) => x.id === id);
    if (!r) { res.statusCode = 404; return res.end('not found'); }
    let dest = r.image;
    if (!dest) {
      const c = cacheImg[r.url];
      if (c && Date.now() - c.t < 6 * 3600 * 1000) dest = c.v;
      else { dest = await og(r.url); cacheImg[r.url] = { t: Date.now(), v: dest }; }
    }
    if (!dest) dest = 'https://s0.wp.com/mshots/v1/' + encodeURIComponent(r.url) + '?w=900&h=560';
    res.statusCode = 302; res.setHeader('location', dest); res.setHeader('cache-control', 'public, s-maxage=43200, stale-while-revalidate=86400'); res.end();
  } catch (e) { res.statusCode = 404; res.end('err'); }
};
