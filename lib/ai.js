'use strict';
// ให้ Claude อ่านข้อมูลหน้าเว็บแล้วเขียนคำแนะนำระบบเป็นภาษาของตัวเอง (ไม่ลอกข้อความ) — ต้องตั้ง ANTHROPIC_API_KEY
const enabled = () => !!process.env.ANTHROPIC_API_KEY;
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
async function describe(o) {
  const pg = o.page || {};
  const prompt = `คุณช่วยเขียนข้อมูลแนะนำ "ระบบ" หนึ่งระบบ สำหรับเว็บรวมระบบของชุมนุมค่ายอาสาพัฒนาชนบท มหาวิทยาลัยธรรมศาสตร์ (ผู้อ่านคือสมาชิกและคนทั่วไป)

ข้อมูลที่อ่านได้จากเว็บ:
- ลิงก์: ${o.url}
- ชื่อหน้า: ${clip(pg.title, 120)}
- คำอธิบายใน meta: ${clip(pg.desc, 300)}
- หัวข้อ/เมนูที่พบในหน้า: ${(pg.heads || []).join(' | ').slice(0, 900)}
- ข้อความในหน้า: ${clip(pg.text, 1800)}
- คำใบ้จากผู้ดูแล: ${clip(o.hint, 400) || '(ไม่มี)'}

หน้านี้อาจเป็นหน้าล็อกอิน ให้ใช้ชื่อหน้า เมนู และคำใบ้ ช่วยเดาว่าระบบนี้คืออะไร แต่ห้ามแต่งฟีเจอร์ที่ไม่มีหลักฐาน ถ้าข้อมูลน้อยให้เขียนสั้นและกลาง ๆ

เขียนด้วยภาษาของคุณเอง ห้ามคัดลอกประโยคจากหน้าเว็บ อธิบายให้คนที่ไม่เคยใช้เข้าใจว่า "ระบบนี้คืออะไร ใช้ทำอะไร ใครใช้" ภาษาไทยสุภาพ เป็นกันเอง

ตอบเป็น JSON อย่างเดียว รูปแบบ:
{"name":"ชื่อระบบสั้น ๆ (ถ้ามีชื่อในหน้าให้ใช้ชื่อนั้น)","tagline":"สรุปหนึ่งบรรทัด ไม่เกิน 60 ตัวอักษร","desc":"2-3 ประโยค ไม่เกิน 280 ตัวอักษร บอกว่าคืออะไร ทำอะไรได้ ใครใช้","category":"เลือกจากรายการ: ${clip(o.cats, 300) || 'ระบบหลัก, เอกสาร, แผนงาน, เครื่องมือ, กิจกรรม, อื่น ๆ'}","audience":"เลือกจากรายการ: ${clip(o.auds, 200) || 'ทุกคน, สมาชิก, ฝ่ายต่าง ๆ, เจ้าหน้าที่'}","icon":"อีโมจิ 1 ตัวที่เข้ากับระบบ"}`;
  const base = String(process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(base + '/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.HUB_AI_MODEL || 'claude-haiku-5-5', max_tokens: 700, messages: [{ role: 'user', content: prompt }] })
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || ('AI HTTP ' + r.status));
    const txt = ((j.content || []).find((c) => c.type === 'text') || {}).text || '';
    const m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('AI ตอบรูปแบบไม่ถูกต้อง');
    const o2 = JSON.parse(m[0]);
    return { title: clip(o2.name, 80), tagline: clip(o2.tagline, 120), desc: clip(o2.desc, 600), category: clip(o2.category, 40), audience: clip(o2.audience, 40), icon: clip(o2.icon, 8) };
  } catch (e) { throw new Error('ให้ AI สรุปไม่สำเร็จ: ' + e.message); } finally { clearTimeout(t); }
}
module.exports = { enabled, describe };
