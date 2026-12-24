'use strict';
// ลิงก์แชร์สำหรับคนนอกชุมนุม: /s/<id> -> หน้าที่มีตัวอย่าง (og) แล้วพาไปเปิดรายละเอียดระบบ
const st = require('../lib/store');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
module.exports = async function (req, res) {
  const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
  const host = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || '');
  let title = 'arsaTU. Commons', desc = 'รวมทุกระบบของชุมนุมค่ายอาสาพัฒนาชนบท มหาวิทยาลัยธรรมศาสตร์', img = host + '/logo.png';
  let s = null;
  try {
    const cfg = await st.config(); if (cfg.siteTitle) title = cfg.siteTitle;
    s = id === 'p' ? null : (await st.read('Systems')).find((x) => x.id === id && x.status === 'show' && x.vis === 'public');
    if (s) { title = s.name + ' — ' + title; desc = (s.tagline || s.desc || desc).slice(0, 160); img = host + '/api/img?id=' + encodeURIComponent(s.id); }
  } catch (e) {}
  const to = '/?v=public' + (s ? '&s=' + encodeURIComponent(id) : '');
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.setHeader('cache-control', 'public, s-maxage=300');
  res.end(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${esc(title)}</title><meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(to)}"></head><body><script>location.replace(${JSON.stringify(to)})</script><a href="${esc(to)}">เปิดหน้าเว็บ</a></body></html>`);
};
