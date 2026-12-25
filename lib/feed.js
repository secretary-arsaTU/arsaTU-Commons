'use strict';
// รายชื่อฝ่าย (11+2) และสมาชิกจากระบบหลัก (ถ้าตั้ง MAIN_URL + HUB_API_KEY) ไม่เช่นนั้นใช้รายชื่อฝ่ายมาตรฐาน
const DEPTS = ['ประธาน', 'รองประธาน', 'เลขานุการ', 'เหรัญญิก', 'ทะเบียน', 'โครงงาน', 'อุปกรณ์', 'สถานที่', 'สปอนเซอร์', 'สัมพันธ์ชาวบ้าน', 'สันทนาการ', 'สวัสดิการ', 'ประชาสัมพันธ์ (PR)'];
let c = null;
async function feed(force) {
  if (!force && c && Date.now() - c.t < 5 * 60 * 1000) return c.v;
  let v = { depts: DEPTS, members: [], counts: {}, linked: false };
  const base = String(process.env.MAIN_URL || '').replace(/\/+$/, ''), key = process.env.HUB_API_KEY;
  if (base && key) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(base + '/api/hubfeed', { headers: { 'x-api-key': key }, signal: ctl.signal });
      const j = await r.json();
      if (r.ok && Array.isArray(j.depts) && j.depts.length) v = { depts: j.depts, members: (j.members || []).slice(0, 400), counts: j.counts || {}, linked: true };
      else v.error = j.error || ('HTTP ' + r.status);
    } catch (e) { v.error = e.message; } finally { clearTimeout(t); }
  }
  c = { t: Date.now(), v }; return v;
}
module.exports = { feed, DEPTS };
