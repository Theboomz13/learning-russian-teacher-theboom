/**
 * ระบบเรียนภาษารัสเซียออนไลน์ — ฝั่งเซิร์ฟเวอร์ (Google Apps Script + Google Sheets)
 * ศูนย์พัฒนาการเรียนการสอนภาษารัสเซีย โรงเรียนกมลาไสย
 *
 * วิธีติดตั้ง: ดูไฟล์ คู่มือติดตั้ง.md
 * ข้อมูลทั้งหมดอยู่ใน Google Sheet ที่ผูกกับสคริปต์นี้ แต่ละแผ่นงานมีคอลัมน์ id, data (JSON) และคอลัมน์อ่านง่ายสำหรับงานวิจัย
 */

const COLS = ['users', 'lessons', 'quizzes', 'attempts', 'views', 'surveys', 'settings'];
const PASS = 75; // เกณฑ์ผ่าน (%) ต้องตรงกับ PASS ใน Index.html
const SESSION_DAYS = 30; // อยู่ในระบบต่อได้นานสุด 30 วัน หรือจนกว่าจะกดออกจากระบบ / เปลี่ยนรหัสผ่าน

// คอลัมน์อ่านง่าย (ระบบไม่อ่านกลับ ใช้ดูและวิเคราะห์ใน Sheets/Excel/SPSS)
const READABLE = {
  users: ['username', 'name', 'role', 'school', 'room', 'created', 'lastLogin'],
  lessons: ['level', 'order', 'title', 'published', 'vocabCount', 'bankCount'],
  quizzes: ['lessonTitle', 'kind', 'itemCount', 'maxTries', 'open', 'created'],
  attempts: ['username', 'name', 'school', 'room', 'lessonTitle', 'level', 'kind', 'score', 'total', 'percent', 'startedAt', 'endedAt', 'seconds', 'answers', 'status'],
  views: ['username', 'lessonTitle', 'count', 'firstAt', 'lastAt'],
  surveys: ['username', 'school', 'room', 'lessonTitle', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'at'],
  settings: []
};
const TEXT_COLS = ['id', 'data', 'username', 'name', 'school', 'room', 'title', 'lessonTitle', 'answers'];

/* ---------------- web app ---------------- */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('ระบบเรียนภาษารัสเซียออนไลน์')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* JSON API: lets the GitHub Pages copy of Index.html call the server with fetch().
   The browser sends text/plain so no CORS preflight is needed. */
function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    const F = { needsSetup: needsSetup, setupAdmin: setupAdmin, login: login, api: api };
    if (!Object.prototype.hasOwnProperty.call(F, req.fn)) throw new Error('ไม่อนุญาต');
    out = { ok: F[req.fn].apply(null, req.args || []) };
  } catch (err) {
    out = { err: (err && err.message) || String(err) };
  }
  if (out.ok === undefined) out.ok = null;
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- sheet storage ---------------- */
function ss_() { return SpreadsheetApp.getActive(); }
function sheet_(c) {
  let sh = ss_().getSheetByName(c);
  if (!sh) {
    sh = ss_().insertSheet(c);
    const head = ['id', 'data'].concat(READABLE[c]);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    head.forEach((h, i) => { if (TEXT_COLS.indexOf(h) >= 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
    sh.setFrozenRows(1);
  }
  return sh;
}
function readAll_(c) {
  const sh = sheet_(c), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 2).getValues().filter(r => r[0]).map(r => {
    const o = JSON.parse(r[1] || '{}'); o.id = String(r[0]); return o;
  });
}
function fmt_(t) { return t ? Utilities.formatDate(new Date(t), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss') : ''; }
function readable_(c, o, ctx) {
  ctx = ctx || {};
  const L = ctx.lessons || {}, U = ctx.users || {};
  const u = U[o.uid] || {}, l = L[o.lessonId] || {};
  const m = {
    users: () => [o.username, o.name, o.role, o.school, o.room, fmt_(o.created), fmt_(o.lastLogin)],
    lessons: () => [o.level, o.order, o.title, o.published ? 'TRUE' : 'FALSE', (o.vocab || []).length, (o.bank || []).length],
    quizzes: () => [l.title || '', o.kind, (o.items || []).length, o.maxTries || '', o.open ? 'TRUE' : 'FALSE', fmt_(o.created)],
    attempts: () => [u.username, u.name, o.school, o.room, l.title || '', l.level || '', o.kind, o.score, o.total,
      o.total ? Math.round(o.score / o.total * 100) : 0, fmt_(o.startedAt), fmt_(o.endedAt), Math.round((o.endedAt - o.startedAt) / 1000), JSON.stringify(o.answers), o.pending ? 'รอครูตรวจ' : 'ตรวจแล้ว'],
    views: () => [u.username, l.title || '', o.count, fmt_(o.firstAt), fmt_(o.lastAt)],
    surveys: () => [u.username, u.school, u.room, l.title || ''].concat([0, 1, 2, 3, 4, 5, 6, 7].map(i => (o.r || [])[i] == null ? '' : o.r[i])).concat([fmt_(o.at)]),
    settings: () => []
  };
  return m[c]();
}
function ctx_() {
  const lessons = {}, users = {};
  readAll_('lessons').forEach(l => lessons[l.id] = l);
  readAll_('users').forEach(u => users[u.id] = u);
  return { lessons, users };
}
function rowOf_(sh, id) {
  const f = sh.getRange('A:A').createTextFinder(String(id)).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}
function ensureHeader_(sh, c) {
  const head = ['id', 'data'].concat(READABLE[c]);
  if (sh.getLastColumn() < head.length) sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
}
function put_(c, o, ctx) {
  if (!o.id) o.id = Utilities.getUuid().slice(0, 13);
  const sh = sheet_(c), data = Object.assign({}, o); delete data.id; ensureHeader_(sh, c);
  const row = [o.id, JSON.stringify(data)].concat(readable_(c, o, ctx || ctx_()));
  const r = rowOf_(sh, o.id);
  if (r) sh.getRange(r, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
  return o;
}
function putMany_(c, list, ctx) {
  if (!list.length) return;
  const sh = sheet_(c); ensureHeader_(sh, c);
  const rows = list.map(o => { if (!o.id) o.id = Utilities.getUuid().slice(0, 13); const d = Object.assign({}, o); delete d.id; return [o.id, JSON.stringify(d)].concat(readable_(c, o, ctx)); });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}
function del_(c, id) { const sh = sheet_(c), r = rowOf_(sh, id); if (r) sh.deleteRow(r); }
function withLock_(fn) { const lk = LockService.getScriptLock(); lk.waitLock(30000); try { return fn(); } finally { lk.releaseLock(); } }

/* ---------------- auth ---------------- */
function hash_(u, p) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, u + ':' + p, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
/* ชื่อโรงเรียนเทียบแบบยืดหยุ่น: ไม่สนช่องว่าง คำนำหน้า "โรงเรียน"/"รร." และตัวพิมพ์ */
function schoolKey_(s) { return String(s || '').normalize('NFC').replace(/\s+/g, '').replace(/^(โรงเรียน|ร\.?ร\.?)/, '').toLowerCase(); }
function sameSchool_(a, b) { const k = schoolKey_(a); return !!k && k === schoolKey_(b); }
/* ใช้ชื่อโรงเรียนที่มีในระบบอยู่แล้วถ้าตรงกัน เพื่อไม่ให้รายงานแยกเป็นหลายโรงเรียน */
function canonSchool_(s, users) { s = String(s || '').trim(); if (!s) return ''; const u = (users || []).find(x => x.school && sameSchool_(x.school, s)); return u ? u.school : s; }
/* ตรวจแถวผู้ใช้ก่อนบันทึก กันข้อมูลเลื่อนช่อง (เช่น ห้องไปอยู่ช่องโรงเรียน รหัสผ่านไปอยู่ช่องห้อง) */
function userRowErr_(un, name, school, room, role, checkSchool) {
  school = String(school || '').trim(); room = String(room || '').trim();
  if (!un) return 'ไม่มีชื่อผู้ใช้'; if (!name) return 'ไม่มีชื่อ-สกุล';
  if (role && ['student', 'teacher', 'exec', 'admin'].indexOf(role) < 0) return 'บทบาท "' + role + '" ไม่ถูกต้อง';
  if (checkSchool) {
    if (/^(โรงเรียน|ร\.?\s*ร\.)/.test(school)) return 'ชื่อโรงเรียนไม่ต้องมีคำว่า "โรงเรียน" หรือ "รร." นำหน้า ใส่แค่ชื่อ เช่น กมลาไสย';
    if (/^(ม|ป|อ)\.?\s*\d|\d\s*\/\s*\d|^\d+$/.test(school)) return 'ช่องโรงเรียนเป็น "' + school + '" ซึ่งดูเหมือนห้องเรียน ข้อมูลอาจเลื่อนช่อง';
    if (!school && (!role || role === 'student' || role === 'teacher')) return 'ยังไม่ได้ใส่ชื่อโรงเรียน';
  }
  if (/^\d{5,}$/.test(room)) return 'ช่องห้องเป็นตัวเลข "' + room + '" ซึ่งดูเหมือนรหัสผ่าน ข้อมูลอาจเลื่อนช่อง';
  return '';
}
function safeUser_(u) { const o = Object.assign({}, u); delete o.pw; return o; }
/* โทเคนแบบลงลายมือชื่อ (HMAC): ไม่ต้องเก็บในแคช จึงไม่หลุดเมื่อรีเฟรชหรือปิดเบราว์เซอร์
   รูปแบบ uid.เวลาออก.ลายเซ็น  ลายเซ็นผูกกับรหัสผ่าน เปลี่ยนรหัสผ่านแล้วโทเคนเก่าใช้ไม่ได้ */
function secret_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('tokenSecret');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('tokenSecret', s); }
  return s;
}
function sign_(msg) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, secret_())).replace(/=+$/, '');
}
function makeToken_(u) {
  const msg = u.id + '.' + Date.now();
  return msg + '.' + sign_(msg + '.' + String(u.pw || '').slice(0, 16));
}
function session_(token) {
  const bad = () => new Error('หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่');
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw bad();
  const uid = parts[0], at = Number(parts[1]);
  if (!at || Date.now() - at > SESSION_DAYS * 864e5) throw bad();
  const u = readAll_('users').find(x => x.id === uid);
  if (!u || sign_(uid + '.' + parts[1] + '.' + String(u.pw || '').slice(0, 16)) !== parts[2]) throw bad();
  if (u.suspended) throw new Error('บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
  return u;
}
function needsSetup() { return readAll_('users').length === 0; }
function setupAdmin(name, username, password) {
  const un = String(username).trim().toLowerCase();
  if (!un || String(password).length < 4) throw new Error('ใส่ชื่อผู้ใช้ และรหัสผ่านอย่างน้อย 4 ตัว');
  withLock_(() => {
    if (!needsSetup()) throw new Error('ระบบตั้งค่าแล้ว');
    put_('users', { username: un, name: name, role: 'admin', school: '', room: '', pw: hash_(un, password), created: Date.now() }, { lessons: {}, users: {} });
  });
  return login(un, password);
}
function login(username, password) {
  const un = String(username).trim().toLowerCase();
  const u = readAll_('users').find(x => String(x.username || '').toLowerCase() === un && x.pw === hash_(x.username, password));
  if (!u) throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  if (u.suspended) throw new Error('บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
  u.lastLogin = Date.now();
  withLock_(() => put_('users', u));
  return makeToken_(u);
}

/* ---------------- API (one entry point) ---------------- */
function api(token, action, p) {
  const me = session_(token);
  const admin = me.role === 'admin', teacher = me.role === 'teacher';
  const staff = admin || teacher;
  const reader = staff || me.role === 'exec';
  p = p || {};
  // ครู: จัดการได้เฉพาะนักเรียนในโรงเรียนของตัวเอง
  const ownStudent = u => !!u && (admin || (teacher && u.role === 'student' && sameSchool_(u.school, me.school)));
  switch (action) {
    case 'boot': return boot_(me, reader);
    case 'view': return withLock_(() => {
      const id = me.id + '_' + p.lessonId, v = readAll_('views').find(x => x.id === id) || {};
      return put_('views', { id: id, uid: me.id, lessonId: p.lessonId, count: (v.count || 0) + 1, firstAt: v.firstAt || Date.now(), lastAt: Date.now() });
    });
    case 'submit': return submit_(me, p);
    case 'survey': return withLock_(() => put_('surveys', { uid: me.id, lessonId: p.lessonId, r: p.r, at: Date.now() }));
    case 'media': return getMedia_(p.id);
    case 'mypw':
      if (String(p.pw || '').length < 4) throw new Error('รหัสผ่านอย่างน้อย 4 ตัว');
      me.pw = hash_(me.username, p.pw); withLock_(() => put_('users', me)); return makeToken_(me);
  }
  if (action === 'exportSheet' && reader) {
    if (/raw|วิจัย/i.test(String(p.name)) && !admin) throw new Error('ข้อมูลเพื่อการวิจัยดูได้เฉพาะแอดมิน');
    return exportSheet_(p.name, p.rows);
  }
  if (!staff) throw new Error('ไม่มีสิทธิ์ทำรายการนี้');
  switch (action) {
    case 'put': {
      if (['lessons', 'quizzes', 'settings', 'users'].indexOf(p.c) < 0) throw new Error('ไม่อนุญาต');
      if (teacher && p.c === 'settings' && (p.o || {}).id !== 'ann_' + me.school) throw new Error('การตั้งค่านี้แก้ได้เฉพาะแอดมิน');
      if (teacher && (p.c === 'lessons' || p.c === 'quizzes')) throw new Error('แก้ไขบทเรียนและแบบทดสอบได้เฉพาะแอดมิน');
      return withLock_(() => {
        const o = p.o;
        if (p.c === 'lessons') {
          o.release = release_(o); o.published = o.release === 'all';
          // แอดมินเปลี่ยนระดับการเปิดบท = เริ่มใหม่ทุกโรงเรียน ล้างการเปิด/ปิดรายโรงเรียนของบทนี้ที่ครูเคยตั้งไว้
          const old = readAll_('lessons').find(x => x.id === o.id);
          if (old && release_(old) !== o.release) readAll_('settings').forEach(st => {
            if (String(st.id).indexOf('sch_') === 0 && st.lessons && st.lessons[o.id] != null) { delete st.lessons[o.id]; put_('settings', st); }
          });
        }
        if (p.c === 'users' && teacher) {
          const old = readAll_('users').find(x => x.id === o.id);
          if (old && !ownStudent(old)) throw new Error('แก้ไขได้เฉพาะนักเรียนในโรงเรียนของตัวเอง');
          o.role = 'student'; o.school = me.school; o.suspended = old ? !!old.suspended : false;
        }
        if (p.c === 'users') { o.username = String(o.username || '').trim().toLowerCase(); const old = readAll_('users').find(x => x.id === o.id); o.pw = old ? old.pw : hash_(o.username, Math.random().toString().slice(2, 8)); if (me.role !== 'admin' && o.role === 'admin') throw new Error('ไม่อนุญาต'); if (admin) { const e = userRowErr_(o.username, String(o.name || '').trim(), o.school, o.room, o.role, true); if (e) throw new Error(e); o.school = canonSchool_(o.school, readAll_('users').filter(x => x.id !== o.id)); if (p.pw) { if (String(p.pw).length < 4) throw new Error('รหัสผ่านอย่างน้อย 4 ตัว'); o.pw = hash_(o.username, String(p.pw)); } } }
        const r = put_(p.c, o); return p.c === 'users' ? safeUser_(r) : r;
      });
    }
    case 'uploadMedia': return uploadMedia_(me, p);
    case 'schoolToggle': if (!teacher) throw new Error('ใช้ได้เฉพาะครู'); return schoolToggle_(me, p);
    case 'suspend': return withLock_(() => {
      if (p.id === me.id) throw new Error('ระงับบัญชีตัวเองไม่ได้');
      const u = readAll_('users').find(x => x.id === p.id); if (!u) throw new Error('ไม่พบผู้ใช้');
      if (!ownStudent(u)) throw new Error('ครูระงับได้เฉพาะนักเรียนในโรงเรียนของตัวเอง');
      u.suspended = !!p.on; u.suspendedAt = p.on ? Date.now() : null; put_('users', u); return safeUser_(u);
    });
    case 'del':
      if (!admin) throw new Error('ลบได้เฉพาะแอดมิน (เจ้าของระบบ)');
      if (['lessons', 'quizzes', 'users'].indexOf(p.c) < 0) throw new Error('ไม่อนุญาต');
      if (p.c === 'users' && p.id === me.id) throw new Error('ลบบัญชีตัวเองไม่ได้');
      if (p.c === 'users' && !ownStudent(readAll_('users').find(x => x.id === p.id))) throw new Error('ลบได้เฉพาะนักเรียนในโรงเรียนของตัวเอง');
      withLock_(() => del_(p.c, p.id)); return true;
    case 'bulkUsers': return withLock_(() => {
      const all = readAll_('users'), have = {}; all.forEach(u => have[u.username] = 1);
      const add = [], bad = [];
      (p.rows || []).forEach((r, i) => {
        const e = userRowErr_(String(r[0] || '').trim(), String(r[1] || '').trim(), r[2], r[3], admin ? (r[5] || '') : '', admin); if (e) { bad.push('บรรทัด ' + (i + 1) + ': ' + e); return; }
        const un = String(r[0] || '').trim().toLowerCase(); if (!un || !r[1] || have[un]) return; have[un] = 1;
        const role = !admin ? 'student' : (['teacher', 'exec', 'admin'].indexOf(r[5]) >= 0 ? r[5] : 'student');
        add.push({ username: un, name: String(r[1]).trim(), school: admin ? canonSchool_(r[2], all.concat(add)) : me.school, room: String(r[3] || '').trim(), role: role, pw: hash_(un, String(r[4] || un)), created: Date.now() });
      });
      if (bad.length) throw new Error('ยังไม่ได้เพิ่มใครเลย กรุณาแก้ก่อน\n' + bad.join('\n'));
      putMany_('users', add, { lessons: {}, users: {} });
      return { added: add.length, skipped: (p.rows || []).length - add.length, users: add.map(safeUser_) };
    });
    case 'resetpw': return withLock_(() => {
      const u = readAll_('users').find(x => x.id === p.id); if (!u) throw new Error('ไม่พบผู้ใช้');
      if (!ownStudent(u)) throw new Error('ตั้งรหัสใหม่ได้เฉพาะนักเรียนในโรงเรียนของตัวเอง');
      const pw = Math.random().toString().slice(2, 8); u.pw = hash_(u.username, pw); put_('users', u); return pw;
    });
    case 'grade': return withLock_(() => {
      const a = readAll_('attempts').find(x => x.id === p.id); if (!a) throw new Error('ไม่พบงานนี้');
      if (!ownStudent(readAll_('users').find(x => x.id === a.uid))) throw new Error('ตรวจได้เฉพาะงานของนักเรียนในโรงเรียนของตัวเอง');
      const q = readAll_('quizzes').find(x => x.id === a.quizId); if (!q) throw new Error('ไม่พบแบบทดสอบ');
      const sc = p.scores || {}, fb = p.feedback || {};
      a.openScores = q.items.map((it, i) => isOpen_(it) ? Math.max(0, Math.min(itemMax_(it), Number(sc[i]) || 0)) : null);
      a.feedback = q.items.map((it, i) => fb[i] ? String(fb[i]).slice(0, 500) : null);
      a.score = (a.auto || 0) + a.openScores.reduce((s, v) => s + (v || 0), 0);
      a.pending = false; a.gradedBy = me.id; a.gradedAt = Date.now();
      return put_('attempts', a);
    });
    case 'clearSample': if (!admin) throw new Error('เฉพาะแอดมิน'); return withLock_(() => {
      COLS.filter(c => c !== 'lessons').forEach(c => readAll_(c).filter(x => x.sample).forEach(x => del_(c, x.id))); return true;
    });
  }
  throw new Error('ไม่รู้จักคำสั่ง ' + action);
}

/* การเปิด/ปิดบทเรียนและแบบทดสอบรายโรงเรียน (ครูตั้งได้เฉพาะโรงเรียนตัวเอง)
   เก็บใน settings id = sch_<โรงเรียน> รูปแบบ { lessons: {id: true/false}, quizzes: {id: true/false} } ไม่มีค่า = ใช้ค่าของแอดมิน */
function schoolRec_(school, settings) { return settings.find(x => x.id === 'sch_' + school) || settings.find(x => String(x.id).indexOf('sch_') === 0 && sameSchool_(String(x.id).slice(4), school)); }
function schoolOv_(school, settings) {
  const s = schoolRec_(school, settings || readAll_('settings'));
  return { lessons: (s && s.lessons) || {}, quizzes: (s && s.quizzes) || {} };
}
/* การเปิดบทเรียน 2 ชั้น: แอดมินเลือก off (ปิด) / teachers (เปิดให้ครู แล้วครูเปิดให้นักเรียนเอง) / all (เปิดให้ครูและนักเรียนทั้งหมด)
   บทเรียนเก่าที่ยังไม่มีค่านี้: เผยแพร่อยู่ = all, ไม่เผยแพร่ = off */
function release_(l) { return ['off', 'teachers', 'all'].indexOf(l.release) >= 0 ? l.release : (l.published ? 'all' : 'off'); }
function applyOv_(school, lessons, quizzes, settings) {
  const ov = school ? schoolOv_(school, settings) : { lessons: {}, quizzes: {} }, off = {};
  lessons.forEach(l => {
    const r = release_(l); l.release = r; l.globalPublished = r === 'all';
    if (r === 'off') { l.published = false; l.adminOff = true; off[l.id] = 1; return; }
    // all = ทุกคนเห็นเสมอ (ครูปิดไม่ได้) · teachers = นักเรียนเห็นเมื่อครูของโรงเรียนเปิดให้
    l.published = r === 'all' ? true : ov.lessons[l.id] === true;
  });
  quizzes.forEach(q => {
    if (off[q.lessonId]) { q.globalOpen = !!q.open; q.open = false; q.adminOff = true; return; }
    if (ov.quizzes[q.id] != null) { q.globalOpen = !!q.open; q.open = !!ov.quizzes[q.id]; }
  });
}
function schoolToggle_(me, p) {
  if (!me.school) throw new Error('บัญชีครูยังไม่มีชื่อโรงเรียน ให้แอดมินใส่ชื่อโรงเรียนก่อน');
  return withLock_(() => {
    const settings = readAll_('settings'), id = 'sch_' + me.school;
    const rec = schoolRec_(me.school, settings) || { id: id, lessons: {}, quizzes: {} };
    rec.lessons = rec.lessons || {}; rec.quizzes = rec.quizzes || {};
    const on = !!p.on;
    if (p.kind === 'lesson') {
      const L = readAll_('lessons').find(l => l.id === p.id); if (!L) throw new Error('ไม่พบบทเรียน');
      if (release_(L) === 'off') throw new Error('แอดมินยังไม่เปิดบทเรียนนี้ให้ครู');
      if (release_(L) === 'all') throw new Error('บทนี้แอดมินเปิดให้นักเรียนทุกโรงเรียนแล้ว ครูเปิดปิดเองไม่ได้');
      rec.lessons[p.id] = on;
    } else if (p.kind === 'quiz') {
      const quizzes = readAll_('quizzes'), q = quizzes.find(x => x.id === p.id);
      if (!q) throw new Error('ไม่พบแบบทดสอบ');
      if (on) quizzes.filter(o => o.id !== q.id && o.lessonId === q.lessonId && o.kind === q.kind).forEach(o => {
        const eff = rec.quizzes[o.id] != null ? rec.quizzes[o.id] : !!o.open; if (eff) rec.quizzes[o.id] = false;
      });
      rec.quizzes[p.id] = on;
    } else throw new Error('ไม่รู้จักรายการ');
    rec.by = me.name; rec.at = Date.now();
    return put_('settings', rec);
  });
}
function boot_(me, reader) {
  const lessons = readAll_('lessons'), quizzes = readAll_('quizzes'), settings = readAll_('settings');
  if (me.role === 'teacher' || me.role === 'student') applyOv_(me.school, lessons, quizzes, settings);
  if (me.role === 'admin' || me.role === 'exec') {
    return { me: safeUser_(me), users: readAll_('users').map(safeUser_), lessons, quizzes, attempts: readAll_('attempts'), views: readAll_('views'),
      surveys: me.role === 'admin' ? readAll_('surveys') : [], settings };
  }
  if (me.role === 'teacher') {
    // ครูเห็นเฉพาะนักเรียนในโรงเรียนของตัวเอง
    const users = readAll_('users').filter(u => u.id === me.id || (u.role === 'student' && sameSchool_(u.school, me.school)));
    const ids = {}; users.forEach(u => ids[u.id] = 1);
    const own = x => ids[x.uid];
    return { me: safeUser_(me), users: users.map(safeUser_), lessons, quizzes, attempts: readAll_('attempts').filter(own), views: readAll_('views').filter(own), surveys: [], settings };
  }
  // นักเรียน: ไม่ส่งเฉลยและคลังข้อสอบ ส่งเฉพาะข้อมูลของตัวเอง
  const pub = lessons.filter(l => l.published);
  const pubIds = {}; pub.forEach(l => pubIds[l.id] = 1);
  const mine = x => x.uid === me.id;
  const attempts = readAll_('attempts').filter(mine);
  const tried = {}; attempts.forEach(a => tried[a.quizId] = 1);
  return {
    me: safeUser_(me), users: [safeUser_(me)],
    lessons: pub.map(l => { const o = Object.assign({}, l); delete o.bank; return o; }),
    quizzes: quizzes.filter(q => pubIds[q.lessonId] && (q.open || tried[q.id])).map(q => Object.assign({}, q, { items: q.items.map(it => tried[q.id] ? it : stripKey_(it)) })),
    attempts, views: readAll_('views').filter(mine), surveys: readAll_('surveys').filter(mine), settings
  };
}

function stripKey_(it) {
  const o = {}; ['q', 'c', 'skill', 'type', 'max', 'passage', 'media'].forEach(k => { if (it[k] != null) o[k] = it[k]; });
  return o;
}
const isOpen_ = it => it.type === 'write' || it.type === 'speak';
const normRu_ = x => String(x == null ? '' : x).normalize('NFC').replace(/\u0301/g, '').toLowerCase().replace(/ё/g, 'е').replace(/[.,!?;:«»"—–-]+/g, ' ').replace(/\s+/g, ' ').trim();
const itemMax_ = it => isOpen_(it) ? (it.max || 5) : 1;

/** โฟลเดอร์เก็บไฟล์เสียงนักเรียน (Говорение) ใน Google Drive ของเจ้าของระบบ */
function audioFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('audioFolder');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  const f = DriveApp.createFolder('ระบบเรียนรัสเซีย_ไฟล์เสียงนักเรียน');
  props.setProperty('audioFolder', f.getId());
  return f;
}
/** โฟลเดอร์เก็บไฟล์เสียงเจ้าของภาษาที่ครูแทรกในบทเรียน */
function mediaFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('mediaFolder');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  const f = DriveApp.createFolder('ระบบเรียนรัสเซีย_ไฟล์เสียงบทเรียน');
  props.setProperty('mediaFolder', f.getId());
  return f;
}
function uploadMedia_(me, p) {
  if (!p || !p.data) throw new Error('ไม่พบไฟล์');
  if (String(p.data).length > 21e6) throw new Error('ไฟล์เสียงใหญ่เกิน 15 MB');
  const mime = String(p.mime || 'audio/mpeg').slice(0, 60);
  if (!/^audio\//.test(mime)) throw new Error('รองรับเฉพาะไฟล์เสียง');
  const name = String(p.name || 'audio').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80);
  const file = mediaFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(p.data), mime, name));
  file.setDescription('อัปโหลดโดย ' + me.username + ' ' + new Date().toISOString());
  return { id: file.getId(), name: name };
}
function getMedia_(id) {
  const folder = mediaFolder_();
  let file;
  try { file = DriveApp.getFileById(String(id)); } catch (e) { throw new Error('ไม่พบไฟล์เสียง'); }
  const parents = file.getParents(); let ok = false;
  while (parents.hasNext()) if (parents.next().getId() === folder.getId()) ok = true;
  if (!ok) throw new Error('ไม่อนุญาตให้เปิดไฟล์นี้');
  const blob = file.getBlob();
  return { mime: blob.getContentType() || 'audio/mpeg', data: Utilities.base64Encode(blob.getBytes()) };
}
function saveAudio_(me, q, i, x) {
  if (!x || !x.data) return null;
  if (String(x.data).length > 21e6) throw new Error('ไฟล์เสียงใหญ่เกินไป');
  const mime = String(x.mime || 'audio/webm').slice(0, 60);
  const ext = (String(x.name || '').match(/\.(\w{2,4})$/) || [, (mime.split('/')[1] || 'webm').split(';')[0]])[1];
  const name = [me.username, q.lessonId, q.kind, 'ข้อ' + (i + 1), Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyyMMdd_HHmmss')].join('_') + '.' + ext;
  const file = audioFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(x.data), mime, name));
  return { fileId: file.getId(), name: name };
}

function submit_(me, p) {
  return withLock_(() => {
    const q = readAll_('quizzes').find(x => x.id === p.quizId);
    if (q) applyOv_(me.school, readAll_('lessons').filter(l => l.id === q.lessonId), [q]);
    if (!q || !q.open) throw new Error('แบบทดสอบนี้ปิดแล้ว');
    const mine = readAll_('attempts').filter(a => a.uid === me.id && a.lessonId === q.lessonId && a.kind === q.kind);
    // ก่อนเรียน: ทำได้ 1 ครั้ง / หลังเรียน: ทำใหม่ได้จนกว่าจะผ่านเกณฑ์ / ฝึกหัด: ไม่จำกัด
    if (q.kind === 'pre' && mine.length) throw new Error('ทำแบบทดสอบก่อนเรียนไปแล้ว');
    if (q.kind === 'post' && mine.some(a => a.pending)) throw new Error('ส่งแบบทดสอบหลังเรียนแล้ว รอครูตรวจก่อน');
    if (q.kind === 'post' && mine.some(a => !a.pending && a.total && a.score / a.total * 100 >= PASS)) throw new Error('ผ่านแบบทดสอบหลังเรียนบทนี้แล้ว');
    const ans = p.answers || [];
    let auto = 0, total = 0, pending = false;
    const saved = q.items.map((it, i) => {
      const x = ans[i];
      total += itemMax_(it);
      if (it.type === 'write') { pending = true; return String(x == null ? '' : x).slice(0, 5000); }
      if (it.type === 'speak') { pending = true; return saveAudio_(me, q, i, x); }
      if (it.type === 'spell') {
        const t = x == null ? '' : String(x).slice(0, 200);
        if (t && (it.ans || []).some(v => normRu_(v) === normRu_(t))) auto++;
        return t || null;
      }
      if (x === it.a) auto++;
      return typeof x === 'number' ? x : null;
    });
    const started = Math.min(Number(p.startedAt) || Date.now(), Date.now());
    const a = put_('attempts', { uid: me.id, quizId: q.id, lessonId: q.lessonId, kind: q.kind, score: auto, auto: auto, total: total, pending: pending, answers: saved, startedAt: started, endedAt: Date.now(), school: me.school || '', room: me.room || '' });
    return { attempt: a, items: q.items };
  });
}

function exportSheet_(name, rows) {
  if (!rows || !rows.length) throw new Error('ไม่มีข้อมูล');
  const title = 'รายงาน_' + String(name || 'สรุป').slice(0, 40) + '_' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyyMMdd_HHmm');
  const sh = ss_().insertSheet(title);
  const w = Math.max.apply(null, rows.map(r => r.length));
  const vals = rows.map(r => { const x = r.slice(); while (x.length < w) x.push(''); return x; });
  sh.getRange(1, 1, vals.length, w).setNumberFormat('@').setValues(vals);
  sh.getRange(1, 1, 1, w).setFontWeight('bold'); sh.setFrozenRows(1);
  return ss_().getUrl() + '#gid=' + sh.getSheetId();
}

/* ---------------- ใช้ครั้งเดียวจากตัวแก้ไขสคริปต์ ---------------- */
/** สร้างแผ่นงานทั้งหมด (เรียกได้ซ้ำ ไม่ลบข้อมูล) */
function setupSheets() {
  COLS.forEach(sheet_);
  audioFolder_(); // ขอสิทธิ์ Google Drive สำหรับเก็บไฟล์เสียงนักเรียน
  mediaFolder_(); // โฟลเดอร์ไฟล์เสียงเจ้าของภาษาในบทเรียน
}
/** เติมคอลัมน์อ่านง่ายของทุกแผ่นงานใหม่ (หลังแก้ชื่อบทเรียนหรือข้อมูลผู้ใช้) */
function rebuildReadable() {
  const ctx = ctx_();
  COLS.forEach(c => {
    const all = readAll_(c), sh = sheet_(c);
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
    putMany_(c, all, ctx);
  });
}
