'use strict';
// ดึงหน้าเว็บอย่างปลอดภัย (กันเข้าเครือข่ายภายใน) และอ่านข้อมูลสรุปของหน้า
const dns = require('dns').promises, net = require('net');
function privateIp(a) {
  if (net.isIPv6(a)) return /^(::1|fe80|fc|fd)/i.test(a);
  const p = a.split('.').map(Number); return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168);
}
async function safe(u) {
  if (process.env.HUB_TEST_ALLOW_LOCAL) return true;
  const x = new URL(u); if (!/^https?:$/.test(x.protocol)) return false;
  if (net.isIP(x.hostname)) return !privateIp(x.hostname);
  try { const r = await dns.lookup(x.hostname, { all: true }); return r.length > 0 && r.every((e) => !privateIp(e.address)); } catch (e) { return false; }
}
async function getHtml(url, ms) {
  if (!(await safe(url))) return null;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 6000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'arsaTU-Commons/1.0 (+preview)', accept: 'text/html', 'accept-language': 'th,en;q=0.8' } });
    if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) return null;
    return { html: (await r.text()).slice(0, 250000), url: r.url };
  } catch (e) { return null; } finally { clearTimeout(t); }
}
const dec = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
function meta(html, names) {
  for (const n of names) {
    const re = new RegExp('<meta[^>]+(?:property|name)=["\']' + n + '["\'][^>]*>', 'i'), m = html.match(re);
    const c = m && m[0].match(/content=["']([^"']*)["']/i); if (c && dec(c[1])) return dec(c[1]);
  }
  return '';
}
const ICONS = [[/เกียรติบัตร|certificate|cert/i, '🏅'], [/เอกสาร|document|doc/i, '📄'], [/แผน|plan|โครงงาน|project/i, '🗓️'], [/qr|คิวอาร์|ลิงก์|link/i, '🔗'], [/สมาชิก|member|ทะเบียน|register/i, '👥'], [/ค่าย|camp|กิจกรรม|event/i, '⛺'], [/ประกาศ|news|ข่าว/i, '📢'], [/อุปกรณ์|พัสดุ|inventory|equipment/i, '🧰'], [/การเงิน|งบ|บัญชี|finance|budget/i, '💰'], [/แบบฟอร์ม|form|สมัคร/i, '📝'], [/ตาราง|sheet|data|ข้อมูล/i, '📊']];
async function probe(url) {
  const g = await getHtml(url); if (!g) return { ok: false };
  const h = g.html;
  let title = meta(h, ['og:title', 'twitter:title']) || dec((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  title = title.split(/\s+[|—–]\s+|\s+-\s+/)[0].trim().slice(0, 80);
  let desc = meta(h, ['og:description', 'description', 'twitter:description']);
  if (!desc) {   // ไม่มี meta: ใช้ข้อความหลักของหน้า (ตัดสคริปต์/สไตล์/แท็ก)
    const body = h.replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<(nav|footer|button|select|option|label)[\s\S]*?<\/\1>/gi, ' ');
    const parts = [...body.matchAll(/<(h1|h2|h3|p|li)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => dec(m[2].replace(/<[^>]+>/g, ' '))).filter((t) => t.length > 12 && t.length < 260);
    desc = [...new Set(parts)].slice(0, 3).join(' · ');
  }
  desc = desc.slice(0, 300);
  let image = meta(h, ['og:image', 'twitter:image']); if (image) { try { image = new URL(image, g.url).href; } catch (e) { image = ''; } }
  const clean = h.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ');
  const heads = [...new Set([...clean.matchAll(/<(h1|h2|h3|a|button|label|th)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => dec(m[2].replace(/<[^>]+>/g, ' '))).filter((t) => t.length > 2 && t.length < 70))].slice(0, 60);
  const text = dec(clean.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<[^>]+>/g, ' ')).slice(0, 2500);
  const hay = title + ' ' + desc + ' ' + url; const ic = ICONS.find((x) => x[0].test(hay));
  return { ok: true, title, desc, image: /^https?:/.test(image) ? image : '', icon: ic ? ic[1] : '', heads, text };
}
module.exports = { safe, getHtml, meta, probe };
