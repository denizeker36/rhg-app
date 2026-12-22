// Startet index.html in Chromium gegen eine nachgebaute Supabase im Speicher. Keine echten Daten.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..'), ORG = 'https://denizeker36.github.io/rhg-app/', SB = 'https://klxlwbkxzsxvfxjnuulz.supabase.co';
const T = '2026-12-22', at = (d, h, m = 0) => +new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+01:00`);
const seed = () => ({
  docs: {
    staff: { s1: { name: 'Deniz', login: 'deniz', role: 'chef', uid: 'u-s1' }, s2: { name: 'Ali Kaya', login: 'ali', role: 'ma', uid: 'u-s2' } },
    customers: { c1: { name: 'Hausverwaltung Nord', phone: '0201 123456' }, c2: { name: 'Praxis Dr. Weber' } },
    objects: {
      o1: { name: 'Praxis Weber', customerId: 'c2', address: 'Rüttenscheider Str. 12, 45130 Essen', minutes: 90, matDefault: { i1: 1 }, checklist: ['Böden wischen', 'Sanitär reinigen', 'Müll leeren', 'Empfang abstauben'] },
      o2: { name: 'Treppenhaus Kettwiger Str. 5', customerId: 'c1', address: 'Kettwiger Str. 5, 45127 Essen', minutes: 60, autoTime: 'nein', checklist: ['Treppen kehren', 'Geländer abwischen'] },
      o3: { name: 'Lager ohne Kunde', address: 'Gladbecker Str. 200, 45141 Essen', minutes: 120, checklist: [] } },
    jobs: {
      j1: { objectId: 'o1', date: T, time: '12:00', staffIds: ['s1', 's2'], status: 'geplant' },
      j2: { objectId: 'o2', date: T, time: '13:30', staffIds: ['s2'], status: 'geplant' },
      j3: { objectId: 'o1', date: T, time: '07:00', staffIds: ['s2'], status: 'erledigt', times: { s2: [{ s: at(T, 7), e: at(T, 8, 30) }] }, check: { 0: true, 1: true, 2: true, 3: true } },
      j4: { objectId: 'o1', date: '2026-12-18', time: '08:00', staffIds: ['s2'], status: 'problem', problem: { text: 'Kein Zugang, Schlüssel passt nicht', by: 's2', at: '18.12.26, 08:10' } } },
    series: { r1: { objectId: 'o2', days: [3], every: 1, start: '2026-12-01', time: '09:00', staffIds: ['s2'], minutes: 45 } },
    items: { i1: { name: 'Glasreiniger', unit: 'l', stock: 6, min: 3 }, i2: { name: 'Tücher <b>10er</b>', unit: 'Packung', stock: 2, min: 4 } },
    keys: { k1: { label: 'Haupteingang', code: 'S-01', objectId: 'o1', holder: 's2' } }, defects: { d1: { objectId: 'o2', place: 'Keller', desc: 'Licht defekt', status: 'offen', by: 's2', date: T } }, pays: {} },
  fin: { staff_s1: { rate: 0 }, staff_s2: { rate: 15 }, job_j1: { price: 120 }, job_j2: { price: 65 }, job_j3: { price: 120 }, job_j4: { price: 120 }, series_r1: { price: 60 }, item_i1: { price: 4 } } });
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? merge(o[k], b[k]) : b[k]; return o };
let browser;
async function open({ me = 's1', w = 390, h = 844, dark = false, scale = 1, now = at(T, 10), db = seed(), hash = '', reduced = false } = {}) {
  browser = browser || await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, colorScheme: dark ? 'dark' : 'light', timezoneId: 'Europe/Berlin', locale: 'de-DE', serviceWorkers: 'block', hasTouch: w < 1024, reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true });
  const p = await ctx.newPage(), S = { db, reqs: [], pings: [], errors: [], delay: 0, noFile: false, failUsers: false };
  p.on('pageerror', e => S.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/WebSocket|Failed to load resource|fonts/i.test(m.text())) S.errors.push(m.text()) });
  await p.clock.install({ time: now });
  await p.routeWebSocket(/supabase/, () => { });
  await p.route('https://fonts.g*/**', r => r.abort());
  await p.route(ORG + '**', r => { const f = path.join(SRC, new URL(r.request().url()).pathname.replace('/rhg-app/', '') || 'index.html'); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }) });
  await p.route(SB + '/**', async r => {
    const q = r.request(), u = new URL(q.url()), a = u.pathname, m = q.method(); let b = {}; try { b = q.postDataJSON() } catch { }
    S.reqs.push(m + ' ' + a); if (S.delay && m !== 'GET') await new Promise(x => setTimeout(x, S.delay));
    const j = (json, status = 200) => r.fulfill({ json, status, headers: { 'access-control-allow-origin': '*' } });
    const eq = k => u.searchParams.get(k)?.replace(/^eq\./, '');
    const t = /^\/rest\/v1\/(docs|fin)/.exec(a);
    if (t) {
      const c = c => t[1] === 'fin' ? db.fin : (db.docs[c] = db.docs[c] || {});
      if (m === 'GET') { let L = Object.entries(c(eq('col'))).filter(([id]) => !eq('id') || id === eq('id')).map(([id, data]) => ({ id, data })); const o = +(u.searchParams.get('offset') || 0), l = Math.min(1000, +(u.searchParams.get('limit') || 1000)); L = L.slice(o, o + l); return /pgrst\.object/.test(q.headers().accept) ? j(L[0]) : j(L) }
      if (m === 'POST') { for (const row of [].concat(b)) { const C = c(row.col); if (/ignore-duplicates/.test(q.headers().prefer || '') && C[row.id]) continue; C[row.id] = row.data } return j([], 201) }
      if (m === 'DELETE') { delete c(eq('col'))[eq('id')]; return j([]) } }
    if (a.endsWith('/rpc/doc_merge')) { const C = b.p_col === 'fin' ? db.fin : db.docs[b.p_col]; if (!C?.[b.p_id]) return j({ message: 'not found or not allowed' }, 400); return j(C[b.p_id] = merge(C[b.p_id], b.p_patch)) }
    if (a.endsWith('/functions/v1/notify')) { S.pings.push(b); return j({ ok: true, prefs: {}, off: [], devices: 0 }) }
    if (a.endsWith('/functions/v1/users')) return S.failUsers ? j({ error: 'Benutzername ist vergeben.' }, 400) : j({ ok: true });
    if (/\/object\/sign\/files$/.test(a)) return j(b.paths.map(x => S.noFile ? { path: x, error: 'not found', signedURL: null } : { path: x, signedURL: '/object/x' }));
    if (/\/auth\/v1\/user/.test(a)) return j({ id: 'u-' + me });
    return j({}) });
  const jwt = ['e30', Buffer.from(JSON.stringify({ sub: 'u-' + me, exp: 4102444800 })).toString('base64url'), 'x'].join('.');
  await p.addInitScript(([jwt, id]) => localStorage.setItem('sb-klxlwbkxzsxvfxjnuulz-auth-token', JSON.stringify({ access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 9e7, expires_at: 4102444800, user: { id, aud: 'authenticated', role: 'authenticated' } })), [jwt, 'u-' + me]);
  await p.goto(ORG + hash); await p.waitForSelector('#nav:not([hidden])'); await p.waitForTimeout(500);
  return { p, S, db, ctx, main: () => p.innerText('#main'), toast: () => p.locator('.toast').last().innerText().catch(() => '') };
}
module.exports = { open, seed, at, T, close: () => browser?.close() };
