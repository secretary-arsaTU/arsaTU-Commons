'use strict';
// "อ่านแล้วเรียบเรียงเอง" แบบไม่ใช้ AI/ไม่มีค่าใช้จ่าย:
// ดูชื่อหน้า เมนู หัวข้อ และข้อความของเว็บ → จับว่าระบบมีความสามารถอะไร → เขียนคำอธิบายใหม่จากแม่แบบของเราเอง (ไม่คัดลอกประโยคจากเว็บ)
const CAPS = [
  { k: 'member', re: /ทะเบียน|สมาชิก|member|ลงทะเบียน|register|profile|โปรไฟล์/gi, a: 'ลงทะเบียนและดูแลข้อมูลสมาชิก', t: 'ทะเบียนสมาชิก', i: '👥', c: 'ระบบหลัก' },
  { k: 'camp', re: /ค่าย|camp|ลงพื้นที่|ชุมชน/gi, a: 'บริหารงานค่ายอาสา', t: 'งานค่ายอาสา', i: '⛺', c: 'กิจกรรม' },
  { k: 'recruit', re: /รับสมัคร|เปิดรับ|สมัครเข้าร่วม|apply|application/gi, a: 'รับสมัครผู้เข้าร่วม', t: 'รับสมัคร', i: '📝', c: 'กิจกรรม' },
  { k: 'checkin', re: /เช็คชื่อ|เช็กชื่อ|เข้าร่วมกิจกรรม|attendance|check-?in|สแกนเข้า/gi, a: 'เช็กชื่อผู้เข้าร่วมกิจกรรม', t: 'เช็กชื่อ', i: '✅', c: 'กิจกรรม' },
  { k: 'cert', re: /เกียรติบัตร|certificate|cert\b|ใบประกาศ/gi, a: 'ตรวจสอบและออกเกียรติบัตร', t: 'เกียรติบัตร', i: '🏅', c: 'เอกสาร' },
  { k: 'doc', re: /เอกสาร|document|แบบฟอร์ม|ดาวน์โหลด|download|หนังสือ|คำร้อง|ไฟล์|drive/gi, a: 'เก็บและเรียกดูเอกสาร', t: 'เอกสาร', i: '📄', c: 'เอกสาร' },
  { k: 'plan', re: /แผนงาน|แผนปฏิบัติ|แผนดำเนิน|โครงการ|โครงงาน|plan|project|task|งานที่ได้รับ/gi, a: 'วางแผนและติดตามโครงการ', t: 'แผนงาน', i: '🗓️', c: 'แผนงาน' },
  { k: 'budget', re: /งบประมาณ|การเงิน|รายรับ|รายจ่าย|เบิก|budget|finance|บัญชี|ใบเสร็จ/gi, a: 'ดูแลงบประมาณและการเงิน', t: 'การเงิน', i: '💰', c: 'ระบบหลัก' },
  { k: 'asset', re: /อุปกรณ์|ครุภัณฑ์|พัสดุ|ยืม|คืน|asset|inventory|คลัง/gi, a: 'บริหารอุปกรณ์และการยืม-คืน', t: 'อุปกรณ์', i: '🧰', c: 'เครื่องมือ' },
  { k: 'cal', re: /ปฏิทิน|calendar|กำหนดการ|ตารางเวลา|schedule|นัดหมาย/gi, a: 'ดูปฏิทินและกำหนดการ', t: 'ปฏิทิน', i: '🗓️', c: 'แผนงาน' },
  { k: 'news', re: /ประกาศ|ข่าวสาร|ข่าว|announce|news|แจ้งเตือน|notification/gi, a: 'ประกาศข่าวสารถึงสมาชิก', t: 'ประกาศ', i: '📢', c: 'กิจกรรม' },
  { k: 'eval', re: /แบบประเมิน|ประเมิน|แบบสอบถาม|survey|feedback|โหวต|vote|ความคิดเห็น/gi, a: 'เก็บแบบประเมินและความคิดเห็น', t: 'แบบประเมิน', i: '💬', c: 'เครื่องมือ' },
  { k: 'dash', re: /สถิติ|รายงาน|สรุปผล|dashboard|report|analytics|กราฟ|chart/gi, a: 'สรุปสถิติและรายงานเป็นภาพรวม', t: 'รายงาน', i: '📊', c: 'ระบบหลัก' },
  { k: 'sponsor', re: /สปอนเซอร์|ผู้สนับสนุน|sponsor|บริจาค|donate|donation/gi, a: 'ดูแลข้อมูลผู้สนับสนุนและการบริจาค', t: 'ผู้สนับสนุน', i: '🤝', c: 'ระบบหลัก' },
  { k: 'gallery', re: /รูปภาพ|อัลบั้ม|gallery|photo|ภาพกิจกรรม/gi, a: 'รวมภาพกิจกรรม', t: 'ภาพกิจกรรม', i: '🖼️', c: 'กิจกรรม' },
  { k: 'guide', re: /คู่มือ|วิธีใช้|ความรู้|เรียนรู้|guide|tutorial|handbook|faq|คำถามที่พบบ่อย/gi, a: 'รวมคู่มือและความรู้สำหรับการใช้งาน', t: 'คู่มือ', i: '🎓', c: 'เอกสาร' },
  { k: 'link', re: /ย่อลิงก์|shortlink|short link|qr\b|คิวอาร์|รวมลิงก์/gi, a: 'ทำลิงก์และ QR Code ให้เข้าถึงได้ง่าย', t: 'ลิงก์/QR', i: '🔗', c: 'เครื่องมือ' },
  { k: 'chat', re: /แชท|แชต|chat|บอท|\bbot\b|ถามตอบ|line oa/gi, a: 'ตอบคำถามและติดต่อสื่อสาร', t: 'ถามตอบ', i: '💬', c: 'เครื่องมือ' },
  { k: 'place', re: /สถานที่|แผนที่|พิกัด|map|location|ที่พัก/gi, a: 'รวมข้อมูลสถานที่และแผนที่', t: 'สถานที่', i: '📍', c: 'กิจกรรม' },
  { k: 'welfare', re: /สวัสดิการ|ประกันภัย|ประกัน|welfare|insurance|สุขภาพ/gi, a: 'ดูแลสวัสดิการสมาชิก', t: 'สวัสดิการ', i: '🏠', c: 'ระบบหลัก' },
  { k: 'workspace', re: /workspace|เวิร์กสเปซ|ศูนย์รวม|ระบบหลัก|smart/gi, a: 'รวมงานหลายด้านไว้ในที่เดียว', t: 'ศูนย์รวมงาน', i: '🌱', c: 'ระบบหลัก' }
];
const LOGIN = /เข้าสู่ระบบ|ล็อกอิน|log\s?in|sign\s?in|รหัสผ่าน|password|passcode|รหัสเข้า/i;
const PUBLIC = /ค้นหา|ตรวจสอบ|search|verify|สาธารณะ|ทั่วไป|ไม่ต้องเข้าสู่ระบบ/i;
const pick = (list, words, fb) => { const L = String(list || '').split(/[,\n]+/).map((x) => x.trim()).filter(Boolean); for (const w of words) { const f = L.find((x) => x.includes(w) || w.includes(x)); if (f) return f; } return fb !== undefined ? fb : (L[0] || ''); };
const count = (s, re) => { const m = String(s || '').match(re); return m ? m.length : 0; };
const join = (a) => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' และ' + a[a.length - 1];

function describe(o) {
  const pg = o.page || {}, hint = String(o.hint || '').trim(), url = String(o.url || '');
  const heads = (pg.heads || []).join(' \n '), title = pg.title || '', meta = pg.desc || '', text = pg.text || '';
  let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ }
  const score = CAPS.map((c) => {
    const s = 4 * count(hint, c.re) + 3 * count(title, c.re) + 3 * count(heads, c.re) + 2 * count(meta, c.re) + Math.min(count(text, c.re), 4) + 1 * count(host, c.re);
    return { c, s };
  }).filter((x) => x.s >= 2).sort((a, b) => b.s - a.s);
  const top = score.slice(0, 4).map((x) => x.c);
  const hay = title + ' ' + heads + ' ' + text;
  const login = LOGIN.test(hay), pubby = PUBLIC.test(hay) && !login;
  const out = { title: String(title || '').trim(), icon: top[0] ? top[0].i : '', category: '', audience: '', tagline: '', desc: '' };
  const hintFirst = hint.split(/[.。\n]/)[0].trim();
  if (!top.length && !hint) return null;   // ไม่พบเบาะแสพอ → ให้ผู้ดูแลใส่คำใบ้
  // คำอธิบายสั้น
  if (hintFirst) out.tagline = hintFirst.slice(0, 60);
  else if (top.length >= 2) out.tagline = (top.slice(0, 2).map((c) => c.t).join(' · ') + ' ครบในที่เดียว').slice(0, 60);
  else out.tagline = ('ระบบ' + top[0].t + 'ของชุมนุม').slice(0, 60);
  // รายละเอียด
  const parts = [];
  if (hint) parts.push(hint.replace(/[.。\s]+$/, '') + '.');
  if (top.length) parts.push((hint ? 'ภายในระบบมีไว้สำหรับ' : 'ระบบนี้ใช้สำหรับ') + '' + join(top.map((c) => c.a)) + '.');
  if (login) parts.push('ต้องเข้าสู่ระบบด้วยบัญชีของชุมนุมก่อนใช้งาน.');
  else if (pubby) parts.push('เปิดให้เข้าใช้งานได้โดยไม่ต้องสมัครสมาชิก.');
  out.desc = parts.map((x) => x.replace(/\.$/, '')).join('\n').slice(0, 280);
  // หมวด/สำหรับใคร จากรายการที่ผู้ดูแลตั้งไว้
  const catW = top.length >= 4 ? ['ระบบหลัก'] : top.map((c) => c.c);
  out.category = pick(o.cats, catW.concat(['ระบบหลัก']), '');
  out.audience = login ? pick(o.auds, ['สมาชิก', 'เจ้าหน้าที่'], '') : pick(o.auds, ['ทุกคน', 'ทั่วไป', 'สมาชิก'], '');
  out.login = login;
  return out;
}
module.exports = { describe, CAPS };
