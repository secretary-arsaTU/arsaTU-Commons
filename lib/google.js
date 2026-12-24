'use strict';
// เรียก Google Sheets REST API ด้วย Service Account โดยไม่ต้องติดตั้งแพ็กเกจเพิ่ม (ใช้แค่ fetch และ crypto ของ Node)
const crypto = require('crypto');

const API = process.env.GOOGLE_API_BASE || 'https://sheets.googleapis.com';
const TOKEN_URL = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
let cached = null;

function creds() {
  let email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '';
  let key = process.env.GOOGLE_PRIVATE_KEY || '';
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (raw) {
    try { const j = JSON.parse(raw); email = j.client_email || email; key = j.private_key || key; }
    catch (e) { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON ไม่ใช่ JSON ที่ถูกต้อง'); }
  }
  key = key.replace(/\\n/g, '\n').replace(/^"|"$/g, '');
  if (!email || !key) throw new Error('ยังไม่ได้ตั้งค่า GOOGLE_SERVICE_ACCOUNT_JSON (หรือ EMAIL + PRIVATE_KEY) ใน Vercel');
  return { email: email, key: key };
}

const b64u = (x) => Buffer.from(x).toString('base64url');

async function accessToken() {
  if (cached && cached.exp > Date.now() + 120000) return cached.v;
  const c = creds();
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({
    iss: c.email, scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file', aud: TOKEN_URL, iat: now, exp: now + 3600
  }));
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + claim).sign(c.key, 'base64url');
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + claim + '.' + sig
  });
  const j = await r.json().catch(function () { return {}; });
  if (!r.ok || !j.access_token) throw new Error('ขอสิทธิ์จาก Google ไม่สำเร็จ: ' + (j.error_description || j.error || r.status));
  cached = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.v;
}

async function gfetch(method, path, body) {
  let last;
  for (let i = 0; i < 4; i++) {
    const t = await accessToken();
    const r = await fetch(API + path, {
      method: method,
      headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (r.ok) return r.json();
    const txt = await r.text();
    let msg = txt; try { msg = JSON.parse(txt).error.message || txt; } catch (e) {}
    last = new Error('Google ' + r.status + ': ' + msg);
    last.status = r.status;
    if (r.status === 401) cached = null;
    if (r.status !== 429 && r.status < 500 && r.status !== 401) break;
    if (r.status === 429 && i >= 1) break;   // โควต้าต่อนาทีเต็ม ลองซ้ำถี่ ๆ ไม่ช่วย — ล้มเร็วแล้วให้ชั้นบนจัดการ
    await new Promise(function (ok) { setTimeout(ok, r.status === 429 ? 900 * (i + 1) : 400 * (i + 1)); });
  }
  throw last;
}

function serviceEmail() { try { return creds().email; } catch (e) { return ''; } }
module.exports = { gfetch, serviceEmail, token: accessToken };
