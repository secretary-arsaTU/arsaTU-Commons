'use strict';
// รูปหน้าแรกของแต่ละระบบ (อัตโนมัติ): ใช้รูปที่แอดมินตั้งไว้ -> og:image ของเว็บ -> ภาพจับหน้าจอ (WordPress mShots)
const dns = require('dns').promises, net = require('net');
const st = require('../lib/store');
const cacheImg = {};

function privateIp(a) {
  if (net.isIPv6(a)) return /^(::1|fe80|fc|fd)/i.test(a);
  const p = a.split('.').map(Number); return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168);
}
async function safe(u) {
  const x = new URL(u); if (!/^https?:$/.test(x.protocol)) return false;
  if (net.isIP(x.hostname)) return !privateIp(x.hostname);
  try { const r = await dns.lookup(x.hostname, { all: true }); return r.length > 0 && r.every((e) => !privateIp(e.address)); } catch (e) { return false; }
}
async function og(url) {
  if (!(await safe(url))) return '';
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'arsaTU-Hub/1.0 (+preview)', accept: 'text/html' } });
    if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) return '';
    const html = (await r.text()).slice(0, 200000);
    const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/i);
    const c = m && m[0].match(/content=["']([^"']+)["']/i);
    if (!c) return '';
    const abs = new URL(c[1].replace(/&amp;/g, '&'), r.url).href;
    return /^https?:/.test(abs) ? abs : '';
  } catch (e) { return ''; } finally { clearTimeout(t); }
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
