'use strict';
const crypto = require('crypto');
const st = require('../lib/store');
const { serviceEmail } = require('../lib/google');
const { probe } = require('../lib/net');
const smart = require('../lib/smart');
const { feed } = require('../lib/feed');

const TYPES = ['ประกาศ', 'รับสมัคร', 'กิจกรรม', 'ข่าว', 'อื่น ๆ'];
const secret = () => (process.env.HUB_TOKEN_SECRET || process.env.HUB_ADMIN_KEY || '') + '|hub';
const sign = (p) => crypto.createHmac('sha256', secret()).update(p).digest('base64url');
function mint() { const p = String(Date.now() + 12 * 3600 * 1000); return p + '.' + sign(p); }
function check(tok) {
  if (!process.env.HUB_ADMIN_KEY || !tok) return false;
  const [p, s] = String(tok).split('.'); if (!p || !s || Number(p) < Date.now()) return false;
  const a = Buffer.from(sign(p)), b = Buffer.from(s); return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function same(a, b) { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); }
const hits = {};   // ip:key -> [timestamps]
function limited(key, max, ms) { const n = Date.now(), a = (hits[key] || []).filter((t) => n - t < ms); if (a.length >= max) { hits[key] = a; return true; } a.push(n); hits[key] = a; return false; }
const ip = (req) => String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress || '').trim();
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const httpsUrl = (v) => { v = clip(v, 600); if (!v) return ''; try { const u = new URL(v); return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : ''; } catch (e) { return ''; } };
const id = (p) => p + '_' + crypto.randomBytes(5).toString('hex');
const ok = (res, o, code) => { res.statusCode = code || 200; res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
function bodyOf(req) { let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } return b && typeof b === 'object' ? b : {}; }

function pubSystem(r) { return { id: r.id, name: r.name, tagline: r.tagline, desc: r.desc, category: r.category, url: r.url, icon: r.icon, audience: r.audience, owner: r.owner, contact: r.contact, vis: r.vis === 'public' ? 'public' : 'member', hasImg: !!r.image, order: Number(r.order) || 0 }; }
function pubPost(r) { return { id: r.id, type: r.type, title: r.title, body: r.body, org: r.org, contact: r.contact, link: r.link, image: r.image, at: r.pubAt || r.at, pinned: r.pinned === '1', expires: r.expires }; }
const live = (r) => r.status === 'published' && (!r.expires || r.expires >= new Date().toISOString().slice(0, 10));

function postFrom(b, src) {
  const title = clip(b.title, 140), body = clip(b.body, 3000);
  if (title.length < 4) throw new Error('กรุณาใส่หัวข้อประกาศ (อย่างน้อย 4 ตัวอักษร)');
  if (body.length < 10) throw new Error('กรุณาใส่รายละเอียดประกาศ (อย่างน้อย 10 ตัวอักษร)');
  const type = TYPES.indexOf(b.type) >= 0 ? b.type : 'ประกาศ';
  const link = httpsUrl(b.link), image = httpsUrl(b.image);
  if (clip(b.link, 600) && !link) throw new Error('ลิงก์ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https://)');
  if (clip(b.image, 600) && !image) throw new Error('ลิงก์รูปภาพไม่ถูกต้อง (ต้องขึ้นต้นด้วย https://)');
  const exp = /^\d{4}-\d{2}-\d{2}$/.test(String(b.expires || '')) ? b.expires : '';
  return { type, title, body, org: clip(b.org, 120), contact: clip(b.contact, 200), link, image, source: src, expires: exp };
}

module.exports = async function (req, res) {
  try {
    if (req.method === 'GET') {
      const [sys, posts, cfg, fd] = await Promise.all([st.read('Systems'), st.read('Posts'), st.config(), feed()]);
      const onlyPub = new URL(req.url, 'http://x').searchParams.get('v') === 'public';   // มุมมองสำหรับบุคคลภายนอก
      res.setHeader('cache-control', 'public, s-maxage=30, stale-while-revalidate=120');
      const ps = posts.filter(live).map(pubPost).sort((a, b) => (b.pinned - a.pinned) || String(b.at).localeCompare(String(a.at)));
      return ok(res, { cfg, systems: sys.filter((r) => r.status !== 'hide' && r.status !== 'deleted' && (!onlyPub || r.vis === 'public')).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).map(pubSystem), posts: cfg.newsOn === '0' ? [] : ps, types: TYPES, depts: fd.depts, counts: { depts: fd.depts.length, members: Number(cfg.statMembers) || (fd.counts && fd.counts.members) || 0, camps: Number(cfg.statCamps) || (fd.counts && fd.counts.camps) || 0 } });
    }
    if (req.method !== 'POST') return ok(res, { error: 'method' }, 405);
    const b = bodyOf(req), a = String(b.action || '');
    res.setHeader('cache-control', 'no-store');

    if (a === 'submit') {   // บุคคลภายนอกส่งประกาศ -> รอตรวจ
      if (clip(b.website, 50)) return ok(res, { ok: true });   // honeypot
      { const c = await st.config(); if (c.newsOn === '0' || c.subOn === '0') throw new Error('ขณะนี้ปิดรับประกาศชั่วคราว'); }
      if (Date.now() - Number(b.t || 0) < 3000) throw new Error('กรอกเร็วเกินไป กรุณาลองอีกครั้ง');
      if (limited('s:' + ip(req), 3, 3600 * 1000)) throw new Error('ส่งประกาศบ่อยเกินไป กรุณาลองใหม่ภายหลัง');
      const p = postFrom(b, 'public');
      if (!clip(b.org, 120)) throw new Error('กรุณาระบุชื่อหน่วยงาน/องค์กรผู้ประกาศ');
      if (clip(b.contact, 200).length < 5) throw new Error('กรุณาใส่ช่องทางติดต่อกลับ (อีเมล/เบอร์/ไลน์)');
      await st.append('Posts', Object.assign(p, { id: id('p'), status: 'pending', at: new Date().toISOString(), pubAt: '', pinned: '', note: '' }));
      return ok(res, { ok: true });
    }
    if (a === 'ingest') {   // ระบบหลักของชุมนุมส่งประกาศเข้ามา (ใช้คีย์ HUB_API_KEY)
      const k = String(req.headers['x-api-key'] || '');
      if (!process.env.HUB_API_KEY || !same(k, process.env.HUB_API_KEY)) return ok(res, { error: 'unauthorized' }, 401);
      if ((await st.config()).newsOn === '0') throw new Error('หัวข้อประกาศถูกปิดอยู่');
      const p = postFrom(b, 'api'), now = new Date().toISOString();
      const rec = Object.assign(p, { id: id('p'), status: 'published', at: now, pubAt: now, pinned: b.pinned ? '1' : '', note: '' });
      await st.append('Posts', rec);
      return ok(res, { ok: true, id: rec.id });
    }
    if (a === 'login') {
      if (limited('l:' + ip(req), 6, 15 * 60 * 1000)) throw new Error('ใส่รหัสผิดหลายครั้ง กรุณารอ 15 นาที');
      if (!process.env.HUB_ADMIN_KEY) throw new Error('ยังไม่ได้ตั้งค่า HUB_ADMIN_KEY ใน Vercel');
      if (!same(b.key || '', process.env.HUB_ADMIN_KEY)) throw new Error('รหัสผู้ดูแลไม่ถูกต้อง');
      return ok(res, { token: mint() });
    }

    // ---- ต่อไปนี้ต้องเป็นผู้ดูแล ----
    if (!check((req.headers.authorization || '').replace(/^Bearer /, ''))) return ok(res, { error: 'หมดเวลา กรุณาเข้าสู่ระบบใหม่', auth: true }, 401);
    const now = new Date().toISOString();

    if (a === 'admin') {
      const [sys, posts, cfg, fd] = await Promise.all([st.read('Systems', true), st.read('Posts', true), st.config(), feed(true)]);
      return ok(res, { systems: sys.filter((r) => r.status !== 'deleted').sort((x, y) => (Number(x.order) || 0) - (Number(y.order) || 0)), posts: posts.sort((x, y) => String(y.at).localeCompare(String(x.at))), cfg, types: TYPES, feed: { depts: fd.depts, members: fd.members, linked: fd.linked, error: fd.error || '' }, service: serviceEmail(), sheet: process.env.HUB_SHEET_ID || '', ingest: !!process.env.HUB_API_KEY });
    }
    if (a === 'probe') {   // อ่านเว็บ → จับว่าระบบทำอะไร → เรียบเรียงใหม่ด้วยแม่แบบของเราเอง (ฟรี ไม่ใช้ AI ภายนอก)
      const u = httpsUrl(b.url); if (!u) throw new Error('ลิงก์ไม่ถูกต้อง');
      const hint = clip(b.hint, 400), r = await probe(u), cfg = await st.config();
      if (!r.ok && !hint) throw new Error('เปิดลิงก์นี้ไม่ได้ (เว็บอาจต้องล็อกอินหรือบล็อกการเข้าถึง) — พิมพ์คำใบ้สั้น ๆ ว่าระบบนี้คืออะไร แล้วลองอีกครั้ง');
      const g = smart.describe({ url: u, page: r.ok ? r : {}, hint, cats: cfg.categories || '', auds: cfg.audiences || '' });
      if (!g) throw new Error('อ่านเว็บแล้วยังจับไม่ได้ว่าระบบนี้ทำอะไร (อาจเป็นหน้าล็อกอินที่ไม่มีข้อความ) — ใส่คำใบ้สั้น ๆ เช่น "ระบบเช็กชื่อกิจกรรม" แล้วลองอีกครั้ง');
      return ok(res, Object.assign({ ok: true, smart: true, image: r.image || '' }, g, { title: g.title || '' }));
    }
    if (a === 'sysSave') {
      const name = clip(b.name, 80); if (!name) throw new Error('กรุณาใส่ชื่อระบบ');
      const url = httpsUrl(b.url); if (!url) throw new Error('กรุณาใส่ลิงก์ระบบ (ขึ้นต้นด้วย https://)');
      const rows = await st.read('Systems', true), old = b.id ? rows.find((r) => r.id === b.id) : null;
      const rec = { id: old ? old.id : id('sys'), order: Number(b.order) || (old ? old.order : rows.length + 1), name, tagline: clip(b.tagline, 120), desc: clip(b.desc, 800), category: clip(b.category, 40) || 'อื่น ๆ', url, image: httpsUrl(b.image), icon: clip(b.icon, 8), audience: clip(b.audience, 40), status: b.status === 'hide' ? 'hide' : 'show', updated: now, owner: clip(b.owner, 80), contact: clip(b.contact, 200), vis: b.vis === 'public' ? 'public' : 'member' };
      if (old) await st.update('Systems', old._row, rec); else await st.append('Systems', rec);
      return ok(res, { ok: true });
    }
    if (a === 'sysDel') {
      const r = (await st.read('Systems', true)).find((x) => x.id === b.id); if (!r) throw new Error('ไม่พบระบบนี้');
      await st.update('Systems', r._row, Object.assign({}, r, { status: 'deleted', updated: now }));
      return ok(res, { ok: true });
    }
    if (a === 'postSave') {   // เพิ่ม/แก้ประกาศโดยผู้ดูแล
      const p = postFrom(b, 'admin'), rows = await st.read('Posts', true), old = b.id ? rows.find((r) => r.id === b.id) : null;
      const status = ['pending', 'published', 'rejected', 'deleted'].indexOf(b.status) >= 0 ? b.status : 'published';
      const rec = Object.assign({}, old || { id: id('p'), at: now, note: '' }, p, { source: old ? old.source : 'admin', status, pinned: b.pinned ? '1' : '', pubAt: status === 'published' ? ((old && old.pubAt) || now) : (old ? old.pubAt : '') });
      if (old) await st.update('Posts', old._row, rec); else await st.append('Posts', rec);
      return ok(res, { ok: true });
    }
    if (a === 'postSet') {   // อนุมัติ/ปฏิเสธ/ลบ/ปักหมุด
      const r = (await st.read('Posts', true)).find((x) => x.id === b.id); if (!r) throw new Error('ไม่พบประกาศนี้');
      const rec = Object.assign({}, r);
      if (b.status) { if (['pending', 'published', 'rejected', 'deleted'].indexOf(b.status) < 0) throw new Error('สถานะไม่ถูกต้อง'); rec.status = b.status; if (b.status === 'published' && !r.pubAt) rec.pubAt = now; }
      if (b.pinned != null) rec.pinned = b.pinned ? '1' : '';
      if (b.note != null) rec.note = clip(b.note, 300);
      await st.update('Posts', r._row, rec);
      return ok(res, { ok: true });
    }
    if (a === 'cfgSave') {
      const keys = ['siteTitle', 'tagline', 'about', 'clubName', 'clubEn', 'address', 'emails', 'phone', 'lineOA', 'instagram', 'facebook', 'tiktok', 'youtube', 'website', 'aboutText', 'aboutTags', 'heroClub', 'categories', 'audiences', 'newsOn', 'subOn', 'statMembers', 'statCamps'], o = {};
      keys.forEach((k) => { if (b[k] != null) o[k] = clip(b[k], k === 'aboutText' ? 2000 : 400); });
      await st.setConfig(o); return ok(res, { ok: true });
    }
    return ok(res, { error: 'ไม่รู้จักคำสั่ง' }, 400);
  } catch (e) { return ok(res, { error: e.message || String(e) }, 400); }
};
