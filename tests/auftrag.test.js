// Dauerauftrag ab einem Termin ändern, Team und Stunden, Chef ohne Kosten, Wischen, Finanzverlauf
const A = require('node:assert'), { open, seed, T, at } = require('./harness'), { test, tap, openJob, unfold } = require('./kit');
const J = 's-r1-20261223', save = async p => { await p.click('#layer [type=submit]'); await p.waitForTimeout(400) };
const edit = async (p, id) => { await openJob(p, id); await tap(p, '#main [data-a=jedit]'); await unfold(p) };
const pick = async (p, v) => { await p.click(`[data-v=${v}]`); await p.waitForTimeout(500) };
const ui = p => p.evaluate(() => [...document.querySelectorAll('#layer [data-who]')].filter(x => !x.hidden).map(x => x.firstElementChild.textContent));
const base = () => { const d = seed(); d.fin.series_r1 = { price: 60, travel: 10 }; d.docs.jobs['s-r1-20261216'] = { objectId: 'o2', date: '2026-12-16', time: '09:00', staffIds: ['s2'], status: 'erledigt', seriesId: 'r1', seriesIds: ['r1'] }; return d };
const plan = async (p, id) => { await openJob(p, id); return (await p.innerText('#main')).replace(/\s+/g, ' ') };

test('Fahrtkosten 0 für alle folgenden: Dauerauftrag ab hier neu, Vergangenes bleibt', async () => {
  const db = base(); db.docs.jobs['s-r1-20261230'] = { objectId: 'o2', date: '2026-12-30', time: '09:00', staffIds: ['s2'], status: 'geplant', seriesId: 'r1', seriesIds: ['r1'], notes: [{ id: 'n', by: 's1', at: '2026-12-20T10:00:00Z', text: 'hallo' }] };
  db.docs.jobs['s-r1-20270106'] = { objectId: 'o2', date: '2027-01-06', time: '09:00', staffIds: ['s2'], status: 'abgesagt', seriesId: 'r1', seriesIds: ['r1'] };
  const { p, S } = await open({ db }); await edit(p, J); A.equal(await p.inputValue('#f_travel'), '10'); await p.fill('#f_travel', '0'); await save(p);
  A.match(await p.innerText('.diff'), /10,00/); await pick(p, 'all');
  const N = Object.entries(db.docs.series).find(([k]) => k !== 'r1'); A.ok(N); A.equal(db.docs.series.r1.end, '2026-12-22'); A.equal(N[1].start, '2026-12-23'); A.equal(db.fin['series_' + N[0]].travel, '0'); A.equal(db.fin['series_' + N[0]].price, 60); A.equal(db.fin.series_r1.travel, 10);
  for (const d of ['20261223', '20261230']) A.match(await plan(p, 's-r1-' + d), /Fahrtkosten Mitarbeiter − 0,00/); A.match(await plan(p, 's-r1-20261216'), /Fahrtkosten Mitarbeiter − 10,00/);
  A.match(await plan(p, `s-${N[0]}-20270113`), /Fahrtkosten Mitarbeiter − 0,00/); A.match(await p.innerText('#main'), /60,00/);
  await p.evaluate(() => { location.hash = 'plan' }); await p.waitForTimeout(200); const n = () => p.locator('#main .list [data-a=job]').count();
  await tap(p, '#main [data-a=pday], [data-a=wk][data-id="0"]'); const a = await p.innerText('#main'); A.equal((a.match(/Treppenhaus/g) || []).length, 2); await tap(p, '[data-a=wk][data-id="7"]'); A.equal(await n(), 1); await tap(p, '[data-a=wk][data-id="7"]'); A.equal(await n(), 0); await tap(p, '[data-a=wk][data-id="7"]'); A.equal(await n(), 1); A.deepEqual(S.errors, []) });

test('nur dieser Termin: Dauerauftrag bleibt; Abbrechen speichert nichts; ohne Änderung keine Frage', async () => {
  const db = base(), { p } = await open({ db }); await edit(p, J); await save(p); A.equal(await p.locator('[data-v]').count(), 0);
  await tap(p, '#main [data-a=jedit]'); await unfold(p); await p.fill('#f_travel', '0'); await save(p); await p.click('#cn'); await p.waitForTimeout(200); A.equal(db.fin['job_' + J]?.travel, undefined); A.equal(await p.inputValue('#f_travel'), '0');
  await save(p); await pick(p, 'one'); A.equal(db.fin['job_' + J].travel, '0'); A.equal(Object.keys(db.docs.series).length, 1); A.match(await plan(p, 's-r1-20261230'), /Mitarbeiter − 10,00/) });

test('Team, Beginn und Dauer für alle folgenden; zweite Änderung baut darauf auf', async () => {
  const db = base(), { p } = await open({ db }); await edit(p, J); A.deepEqual(await ui(p), ['Dauer']); await p.fill('#f_time', '10:00'); await p.check('#f_staffIds [value=s1]'); A.deepEqual(await ui(p), ['Stunden Ali Kaya', 'Stunden Deniz'].sort((a, b) => a.localeCompare(b)));
  await p.selectOption('#f_m_s1', '60'); await p.selectOption('#f_m_s2', '120'); await save(p); await pick(p, 'all'); let [id, s] = Object.entries(db.docs.series).find(([k]) => k !== 'r1');
  A.equal(s.time, '10:00'); A.deepEqual(s.plan, { s1: 60, s2: 120 }); A.deepEqual(s.staffIds.sort(), ['s1', 's2']); const t = await plan(p, `s-${id}-20261230`); A.match(t, /Deniz \(1 Std\.\)/); A.match(t, /Personal \(geschätzt\) − 30,00/);
  await edit(p, `s-${id}-20270106`); await p.fill('#f_price', '80'); await save(p); await pick(p, 'all'); const L = Object.entries(db.docs.series); A.equal(L.length, 3); const n = L.find(([, x]) => x.start === '2027-01-06'); A.deepEqual(n[1].prev, ['r1', id]); A.match(await plan(p, `s-${n[0]}-20270113`), /Preis 80,00/); A.match(await plan(p, `s-${id}-20261230`), /Preis 60,00/);
  await openJob(p, J); await tap(p, '#main [data-a=obj]'); await unfold(p); A.equal(await p.locator('#main [data-a=editSeries]').count(), 1) });

test('14-tägiger Rhythmus läuft nach der Änderung im gleichen Takt weiter', async () => {
  const db = base(); db.docs.series.r1.every = 2; db.docs.series.r1.days = [1, 3]; const { p } = await open({ db }); await edit(p, 's-r1-20261230'); await p.fill('#f_price', '70'); await save(p); await pick(p, 'all');
  await p.evaluate(() => { location.hash = 'plan' }); await p.waitForTimeout(200); const n = [], c = () => p.locator('#main .list [data-a=job]').count(); await tap(p, '[data-a=wk][data-id="0"]'); for (let i = 0; i < 4; i++) { await tap(p, '[data-a=wk][data-id="7"]'); n.push(await c()) } A.deepEqual(n, [2, 0, 2, 0]) });

test('Stunden erst nach Auswahl, auch bei neuem Einsatz und neuer Leistung', async () => {
  const db = seed(), { p } = await open({ db }); for (const a of ['newJob', 'newSeries']) { await p.evaluate(() => { location.hash = 'plan' }); await p.waitForTimeout(100); await tap(p, `#main [data-a=${a}]`); A.deepEqual(await ui(p), ['Dauer']); await p.check('#f_staffIds [value=s2]'); A.equal((await ui(p)).length, 2); await p.selectOption('#f_m_s2', '120'); await p.selectOption('#f_m_s1', '30'); await save(p) }
  const j = Object.values(db.docs.jobs).find(j => j.createdAt), s = Object.values(db.docs.series).find(s => s.start === T); A.deepEqual(j.plan, { s1: 30, s2: 120 }); A.deepEqual(s.plan, { s1: 30, s2: 120 }) });

test('Chef kostet nichts, auch mit eingetragenem Lohn und Fahrtkosten', async () => {
  const db = base(); db.fin.staff_s1.rate = 40; db.docs.series.r1.staffIds = ['s1']; const { p } = await open({ db }), t = await plan(p, J); A.match(t, /Personal \(geschätzt\) − 0,00/); A.match(t, /Fahrtkosten Mitarbeiter − 0,00/); A.match(t, /Marge 60,00/);
  await tap(p, '#main [data-a=jedit]'); await unfold(p); A.ok(await p.locator('#f_travel').isHidden()); A.match(await p.innerText('#layer'), /kein Lohn und keine Fahrtkosten/); await p.check('#f_staffIds [value=s2]'); A.ok(await p.locator('#f_travel').isVisible()) });

test('gearbeitete Zeit im selben Formular: keine Frage zum Dauerauftrag, Status bleibt', async () => {
  const db = base(), { p } = await open({ db, now: at('2026-12-23', 15) }); await edit(p, J); await p.selectOption('#f_mode', 'ist'); await p.fill('#f_time', '09:30'); await p.selectOption('#f_m_s2', '75'); await save(p); const j = db.docs.jobs[J];
  A.equal(j.status, 'geplant'); A.deepEqual(j.times.s2, [{ s: at('2026-12-23', 9, 30), e: at('2026-12-23', 10, 45) }]); A.deepEqual(j.actual, { date: '2026-12-23', from: '09:30', to: '10:45' }); A.equal(Object.keys(db.docs.series).length, 1);
  await tap(p, '#main [data-a=jedit]'); await unfold(p); A.equal(await p.locator('#f_mode').count(), 0); A.equal(await p.inputValue('#f_m_s2'), '75'); await p.fill('#f_price', '61'); await save(p); await pick(p, 'one'); A.equal(db.docs.jobs[J].times.s2[0].s, at('2026-12-23', 9, 30)); A.equal(db.fin['job_' + J].price, '61') });

test('Preis ändern lässt gestoppte Zeiten mit Pause und laufende Uhr unberührt', async () => {
  const db = seed(), t = { s2: [{ s: at(T, 8), e: at(T, 8, 20) }, { s: at(T, 9), e: null }] }; db.docs.jobs.j2.times = structuredClone(t); const { p } = await open({ db }); await edit(p, 'j2'); await p.waitForTimeout(100); await p.fill('#f_price', '99'); await p.clock.fastForward(180000); await save(p); A.deepEqual(db.docs.jobs.j2.times, t); A.equal(db.fin.job_j2.price, '99') });

test('Wischen öffnet kein Feld, Tippen schon', async () => {
  const { p } = await open(); await edit(p, 'j1'); const go = dy => p.evaluate(dy => { document.activeElement.blur(); const e = document.querySelector('#f_time'), r = e.getBoundingClientRect(), x = r.x + 20, y = r.y + 10, ev = (n, y, end) => { const t = new Touch({ identifier: 1, target: e, clientX: x, clientY: y }); e.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: end ? [] : [t], changedTouches: [t] })) }; ev('touchstart', y); if (dy) { ev('touchmove', y - dy / 2); ev('touchmove', y - dy) } ev('touchend', y - dy, 1); return document.activeElement.id }, dy);
  await p.waitForTimeout(300); A.notEqual(await go(80), 'f_time'); A.equal(await go(0), 'f_time') });

for (const w of [390, 1280]) test(`Finanzverlauf: Werte, Auswahl, ausgeblendete Beträge, ${w}px`, async () => {
  const { p, S } = await open({ w, db: base() }); await tap(p, '#main [data-id=finanz]'); A.equal(await p.locator('svg.fin polyline').count(), 4); A.match(await p.innerText('#finr'), /Dezember 2026/); A.match(await p.innerText('#finr'), /Gewinn/);
  await tap(p, '[data-a=finN][data-id="12"]'); A.equal(await p.locator('.fh').count(), 12); await p.evaluate(() => document.querySelector('.fh[data-id="2026-11"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await p.waitForTimeout(80); A.match(await p.innerText('#finr'), /November 2026/);
  await tap(p, '[data-a=priv]'); await unfold(p); A.ok(!/\d+,\d\d/.test(await p.innerText('#main'))); A.ok(!/\d{2,}/.test(await p.locator('svg.fin').textContent())); A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); A.deepEqual(S.errors, []) });
for (const w of [390, 1280]) test(`Finanzen: einzelner Monat und eigener Zeitraum, ${w}px`, async () => {
  const { p, S } = await open({ w, db: base() }); await tap(p, '#main [data-id=finanz]'); const kp = async () => (await p.innerText('.kpis.fin3')).replace(/\s+/g, ' '), r = async () => (await p.innerText('#finr')).replace(/\s+/g, ' ');
  await tap(p, '[data-a=finN][data-id=m]'); A.match(await r(), /Dezember 2026/); A.equal(await p.locator('.fh').count(), 5); A.ok((await r()).includes(/Gewinn (-?[\d.,]+ €)/.exec(await kp())[1]));
  await p.evaluate(() => document.querySelector('.fh[data-id="2026-12-21"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await p.waitForTimeout(80); A.match(await r(), /21\.12\. – 27\.12\.2026/); await tap(p, '#finr [data-a=finM]'); A.match(await r(), /Dezember 2026/);
  await tap(p, '[data-a=finMo][data-id="-1"]'); A.match(await r(), /November 2026/); await tap(p, '[data-a=finMo][data-id="0"]'); A.match(await r(), /Dezember 2026/);
  const range = async (a, b) => { await tap(p, '.seg [data-a=finN][data-id=r]'); await p.fill('#f_a', a); await p.fill('#f_b', b); await p.click('#layer [type=submit]'); await p.waitForTimeout(300) };
  await range('2026-12-22', '2026-12-10'); A.match(await p.innerText('#ferr'), /liegt vor/); await p.fill('#f_b', '2026-12-28'); await p.click('#layer [type=submit]'); await p.waitForTimeout(300); A.equal(await p.locator('.fh').count(), 7); A.match(await r(), /22\.12\. – 28\.12\.2026/);
  await range('2026-12-22', '2026-12-22'); A.equal(await p.locator('.fh').count(), 1); await range('2026-01-15', '2026-12-31'); A.equal(await p.locator('.fh').count(), 12); A.match(await r(), /15\.1\. – 31\.12\.2026/);
  A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); A.deepEqual(S.errors, []) });

test('Mitarbeiter sieht keine Finanzen und kein Bearbeiten', async () => { const { p } = await open({ me: 's2', hash: '#mehr' }); A.equal(await p.locator('[data-id=finanz]').count(), 0); await openJob(p, 'j2'); A.equal(await p.locator('[data-a=jedit]').count(), 0); A.equal(await p.locator('#main [data-a=jwhen]').count(), 1) });
