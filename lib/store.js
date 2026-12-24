'use strict';
// เก็บข้อมูลใน Google Sheet (แท็บ Systems / Posts / Config) — อ่านแคชสั้น ๆ เพื่อไม่ให้เกินโควต้า
const { gfetch } = require('./google');

const COLS = {
  Systems: ['id', 'order', 'name', 'tagline', 'desc', 'category', 'url', 'image', 'icon', 'audience', 'status', 'updated', 'owner', 'contact', 'vis'],
  Posts: ['id', 'status', 'type', 'title', 'body', 'org', 'contact', 'link', 'image', 'source', 'at', 'pubAt', 'expires', 'pinned', 'note'],
  Config: ['key', 'value']
};
const letter = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const sid = () => { const v = process.env.HUB_SHEET_ID; if (!v) throw new Error('ยังไม่ได้ตั้งค่า HUB_SHEET_ID ใน Vercel'); return v; };
const q = (t) => "'" + t + "'";
let ready = null;
const cache = {};   // tab -> {t, rows}
const TTL = 20000;

async function ensure() {
  if (ready) return ready;
  ready = (async () => {
    const meta = await gfetch('GET', '/v4/spreadsheets/' + encodeURIComponent(sid()) + '?fields=sheets.properties');
    const have = (meta.sheets || []).map((s) => s.properties.title);
    const need = Object.keys(COLS).filter((t) => have.indexOf(t) < 0);
    for (const t of Object.keys(COLS).filter((x) => have.indexOf(x) >= 0)) {   // เพิ่มหัวคอลัมน์ใหม่ให้ชีตเดิมอัตโนมัติ
      const hr = await gfetch('GET', '/v4/spreadsheets/' + encodeURIComponent(sid()) + '/values:batchGet?ranges=' + encodeURIComponent(q(t) + '!1:1'));
      const cur = (((hr.valueRanges || [])[0] || {}).values || [[]])[0] || [];
      if (cur.length < COLS[t].length) await gfetch('POST', '/v4/spreadsheets/' + encodeURIComponent(sid()) + '/values:batchUpdate', { valueInputOption: 'RAW', data: [{ range: q(t) + '!A1:' + letter(COLS[t].length) + '1', values: [COLS[t]] }] });
    }
    if (need.length) {
      await gfetch('POST', '/v4/spreadsheets/' + encodeURIComponent(sid()) + ':batchUpdate', {
        requests: need.map((t, i) => ({ addSheet: { properties: { title: t, gridProperties: { rowCount: 1000, columnCount: 16 } } } }))
      });
      for (const t of need) {
        await gfetch('POST', '/v4/spreadsheets/' + encodeURIComponent(sid()) + '/values:batchUpdate', {
          valueInputOption: 'RAW', data: [{ range: q(t) + '!A1:' + letter(COLS[t].length) + '1', values: [COLS[t]] }]
        });
      }
      if (need.indexOf('Systems') >= 0) {
        const now = new Date().toISOString();
        await append('Systems', {
          id: 'sys_main', order: 1, name: 'arsaTU Smart Workspace', tagline: 'ระบบบริหารงานหลักของชุมนุม',
          desc: 'ศูนย์รวมงานของชุมนุม ทั้งทะเบียนสมาชิก เอกสาร แผนงาน ลิงก์/คิวอาร์ และเกียรติบัตร สำหรับสมาชิกและฝ่ายต่าง ๆ',
          category: 'ระบบหลัก', url: 'https://arsatu-smartwebapp.vercel.app', image: '', icon: '🌱', audience: 'สมาชิก', status: 'show', updated: now, owner: 'ฝ่ายเลขานุการ', contact: 'secretary.arsaTU@gmail.com', vis: 'member'
        });
      }
      if (need.indexOf('Config') >= 0) {
        for (const [k, v] of [['siteTitle', 'arsaTU. Commons'], ['tagline', 'รวมทุกระบบของชุมนุมค่ายอาสาพัฒนาชนบท ไว้ในที่เดียว'],
          ['about', 'ดูได้ว่าชุมนุมของเราใช้ระบบอะไรบ้าง แต่ละระบบทำอะไร และติดตามประกาศจากชุมนุมและพันธมิตร'],
          ['clubName', 'ชุมนุมค่ายอาสาพัฒนาชนบท มหาวิทยาลัยธรรมศาสตร์'], ['clubEn', 'Volunteer Rural Development Camp Club, Thammasat University'],
          ['address', '99 หมู่ 18 ถนนพหลโยธิน ตำบลคลองหนึ่ง อำเภอคลองหลวง จังหวัดปทุมธานี'],
          ['emails', 'ruraldev@tu.ac.th, secretary.arsaTU@gmail.com'], ['lineOA', ''], ['instagram', ''], ['facebook', ''], ['aboutText', ''],
          ['categories', 'ระบบหลัก, เอกสาร, แผนงาน, เครื่องมือ, กิจกรรม, อื่น ๆ'], ['audiences', 'ทุกคน, สมาชิก, ฝ่ายต่าง ๆ, เจ้าหน้าที่']]) await append('Config', { key: k, value: v });
      }
    }
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

async function read(tab, fresh) {
  await ensure();
  const c = cache[tab];
  if (!fresh && c && Date.now() - c.t < TTL) return c.rows;
  const r = await gfetch('GET', '/v4/spreadsheets/' + encodeURIComponent(sid()) + '/values:batchGet?ranges=' + encodeURIComponent(q(tab) + '!A:' + letter(COLS[tab].length + 4)));
  const vals = ((r.valueRanges || [])[0] || {}).values || [];
  const head = COLS[tab];
  const rows = [];
  for (let i = 1; i < vals.length; i++) {
    const v = vals[i] || []; if (!v.some((x) => x !== '' && x != null)) continue;
    const o = { _row: i + 1 }; head.forEach((h, k) => { o[h] = v[k] == null ? '' : String(v[k]); }); rows.push(o);
  }
  cache[tab] = { t: Date.now(), rows };
  return rows;
}
async function append(tab, obj) {
  const row = COLS[tab].map((h) => (obj[h] == null ? '' : String(obj[h])));
  await gfetch('POST', '/v4/spreadsheets/' + encodeURIComponent(sid()) + '/values/' + encodeURIComponent(q(tab) + '!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { values: [row] });
  delete cache[tab];
}
async function update(tab, rowNo, obj) {
  const row = COLS[tab].map((h) => (obj[h] == null ? '' : String(obj[h])));
  await gfetch('POST', '/v4/spreadsheets/' + encodeURIComponent(sid()) + '/values:batchUpdate', {
    valueInputOption: 'RAW', data: [{ range: q(tab) + '!A' + rowNo + ':' + letter(row.length) + rowNo, values: [row] }]
  });
  delete cache[tab];
}
async function config() { const m = {}; (await read('Config')).forEach((r) => { m[r.key] = r.value; }); return m; }
async function setConfig(obj) {
  const rows = await read('Config', true);
  for (const k of Object.keys(obj)) {
    const r = rows.find((x) => x.key === k);
    if (r) await update('Config', r._row, { key: k, value: obj[k] }); else await append('Config', { key: k, value: obj[k] });
  }
}
module.exports = { read, append, update, config, setConfig, ensure, COLS };
