// node --test tests/app.test.js   (braucht Playwright + Chromium)
const { test, after } = require('node:test'), A = require('node:assert'), { open, seed, at, T, close } = require('./harness');
after(close);
const job = (p, name, n = 0) => p.locator('#main [data-a=job]', { hasText: name }).nth(n).click();
const go = (p, id) => p.evaluate(([id]) => { location.hash = id }, [id]).then(() => p.waitForTimeout(150));
const openJob = async (p, id) => { await p.evaluate(id => { const b = document.createElement('button'); b.dataset.a = 'job'; b.dataset.id = id; document.body.append(b); b.click(); b.remove() }, id); await p.waitForTimeout(150) };

test('mehr als 1000 Einsätze werden vollständig geladen', async () => {
  const db = seed(); for (let i = 0; i < 1100; i++)db.docs.jobs['a' + String(i).padStart(4, '0')] = { objectId: 'o1', date: '2025-01-02', staffIds: [], status: 'erledigt' };
  const { j2, ...rest } = db.docs.jobs; db.docs.jobs = { ...rest, j2 };
  const { p, S } = await open({ db }); await openJob(p, 'j2'); A.match(await p.innerText('#main'), /Checkliste/); A.deepEqual(S.errors, []) });

test('gleichzeitiges Öffnen eines Serientermins löscht keine fremden Zeiten', async () => {
  const { p, db } = await open({ me: 's2' }), id = 's-r1-20261223'; await openJob(p, id);
  db.docs.jobs[id] = { objectId: 'o2', date: '2026-12-23', time: '09:00', staffIds: ['s2', 's1'], status: 'laeuft', times: { s1: [{ s: 1, e: 2 }] }, photos: ['p/x.jpg'], seriesIds: ['r1'], seriesId: 'r1' };
  await p.locator('[data-a=chk]').first().click(); await p.waitForTimeout(300);
  A.equal(db.docs.jobs[id].photos.length, 1); A.ok(db.docs.jobs[id].times.s1); A.equal(db.docs.jobs[id].check[0], true) });

test('Doppeltipp auf Bestätigen bucht Material nur einmal', async () => {
  const { p, S, db } = await open({ me: 's2' }); await openJob(p, 'j1'); S.delay = 150;
  await p.evaluate(() => { const b = document.querySelector('[data-a=tConfirm]'); b.click(); b.click() }); await p.waitForTimeout(2000);
  A.equal(db.docs.items.i1.stock, 5); A.equal(S.pings.filter(x => x.type === 'job_done').length, 1) });

test('fehlende Fotos und kein Netz lösen keine Endlosschleife aus', async () => {
  const db = seed(); db.docs.jobs.j1.photos = ['p/weg.jpg']; const o = await open({ db }); o.S.noFile = true; await openJob(o.p, 'j1'); await o.p.waitForTimeout(1500);
  A.ok(o.S.reqs.filter(x => /sign/.test(x)).length <= 2, 'Anfragen: ' + o.S.reqs.filter(x => /sign/.test(x)).length) });

test('Erledigt stoppt die laufende Uhr', async () => {
  const { p, db } = await open({ me: 's2' }); await openJob(p, 'j2'); await p.click('[data-a=tStart]'); await p.waitForTimeout(200);
  await p.click('[data-a=jstat][data-id=erledigt]'); await p.waitForTimeout(400); A.ok(db.docs.jobs.j2.times.s2[0].e) });

test('zweite Uhr starten fragt nach und stoppt die erste', async () => {
  const db = seed(); db.docs.jobs.j1.times = { s2: [{ s: at(T, 9), e: null }] }; db.docs.jobs.j1.status = 'laeuft';
  const { p } = await open({ me: 's2', db }); await openJob(p, 'j2'); await p.click('[data-a=tStart]'); await p.click('#cy', { timeout: 2000 }); await p.waitForTimeout(400);
  A.ok(db.docs.jobs.j1.times.s2[0].e); A.equal(db.docs.jobs.j2.times.s2[0].e, null) });

test('vergessene Uhr von vor Tagen bleibt sichtbar', async () => {
  const db = seed(); db.docs.jobs.j4 = { ...db.docs.jobs.j4, status: 'laeuft', times: { s2: [{ s: at('2026-12-18', 8), e: null }] } };
  const { main } = await open({ me: 's2', db }); A.match(await main(), /Zeit läuft/) });

test('mehr zuweisen als im Lager ist geht nicht', async () => {
  const { p, db } = await open({ hash: '#lager' }); await p.click('[data-a=item][data-id=i1]'); await p.click('[data-ia=assign]'); await p.fill('#f_qty', '50'); await p.click('#layer [type=submit]'); await p.waitForTimeout(300);
  A.equal(db.docs.items.i1.stock, 6); A.match(await p.innerText('#ferr'), /6/) });

test('Namen mit Sonderzeichen werden in Formularen nicht als HTML ausgeführt', async () => {
  const { p } = await open(); await openJob(p, 'j2'); await p.click('[data-a=opt][data-id=mat]'); await p.click('[data-a=jmat]'); A.equal(await p.locator('#layer label b').count(), 0) });

test('Objekt ohne Kunde bleibt beim Bearbeiten ohne Kunde', async () => {
  const { p, db } = await open({ hash: '#kunden' }); await p.click('[data-a=ctog][data-id=c-none]'); await p.click('[data-a=obj][data-id=o3]'); await p.click('[data-a=oedit]'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); A.ok(!db.docs.objects.o3.customerId) });

test('fehlgeschlagener Zugang legt den Mitarbeiter nicht doppelt an', async () => {
  const { p, S, db } = await open({ hash: '#mehr' }); await p.click('[data-a=go][data-id=team]'); await p.click('[data-a=staffNew]'); S.failUsers = true;
  await p.fill('#f_name', 'Tim'); await p.fill('#f_login', 'ali'); await p.fill('#f_pass', '12345678'); for (let i = 0; i < 2; i++) { await p.click('#layer [type=submit]'); await p.waitForTimeout(300) }
  A.equal(Object.values(db.docs.staff).filter(x => x.name === 'Tim').length, 1) });

test('Chef kann sich die eigene Rolle nicht wegnehmen', async () => {
  const { p } = await open({ hash: '#mehr' }); await p.click('[data-a=go][data-id=team]'); await p.click('[data-a=staffEdit][data-id=s1]'); A.equal(await p.locator('#f_role').count(), 0) });

test('gelöschtes Objekt erzeugt keine Geistertermine mehr', async () => {
  const db = seed(); delete db.docs.objects.o2; const { main } = await open({ db, hash: '#plan' }); A.ok(!/Mi|Mittwoch[\s\S]*Objekt gelöscht[\s\S]*Donnerstag/.test((await main()).split('Mittwoch')[1].split('Donnerstag')[0]) || !/Objekt gelöscht/.test((await main()).split('Mittwoch')[1].split('Donnerstag')[0])) });

test('Tipp auf aktiven Reiter und Zurück-Taste führen zurück', async () => {
  const { p } = await open({ hash: '#plan' }); await job(p, 'Praxis'); await p.waitForTimeout(150); await p.click('#nav a[href="#plan"]'); await p.waitForTimeout(150); A.equal(await p.locator('.seg').count(), 1);
  await job(p, 'Praxis'); await p.waitForTimeout(150); await p.evaluate(() => history.back()); await p.waitForTimeout(300); A.equal(await p.locator('.seg').count(), 1); A.match(p.url(), /#plan$/) });

test('Zurück merkt sich die Scrollposition', async () => {
  const { p } = await open({ hash: '#plan', h: 400 }); await p.evaluate(() => window.scrollTo(0, 300)); await p.evaluate(() => document.querySelector('#main [data-a=job]').click()); await p.waitForTimeout(200); await p.click('[data-a=back]'); await p.waitForTimeout(400); A.ok(Math.abs(await p.evaluate(() => scrollY) - 300) < 30) });

test('Export-Zeitraum bleibt bei Aktualisierung erhalten', async () => {
  const { p } = await open({ hash: '#mehr' }); await p.click('[data-a=go][data-id=export]'); await p.fill('#exf', '2026-11-01'); await p.locator('#exf').blur(); await p.click('[data-a=mode]'); await p.waitForTimeout(150); A.equal(await p.inputValue('#exf'), '2026-11-01') });

test('Zeitvorschlag nutzt die Minuten der Leistung', async () => {
  const { p } = await open({ me: 's2' }); await openJob(p, 's-r1-20261223'); await p.click('[data-a=jwhen]'); A.equal(await p.inputValue('#f_to'), '09:45') });

test('quartalsweise Leistung mit Start mitten im Monat beginnt im nächsten Monat', async () => {
  const db = seed(); db.docs.series.r9 = { objectId: 'o3', days: [1], every: 'm3', start: '2026-12-15', time: '10:00', staffIds: [] }; const { p, main } = await open({ db, hash: '#plan' }); for (let i = 0; i < 2; i++)await p.click('[data-a=wk][data-id="7"]'); await p.waitForTimeout(150); A.match(await main(), /Lager ohne Kunde/) });

test('Tatsächliche Zeit: Chef entfernt Person, Stunden fallen weg', async () => {
  const { p, db } = await open(); await openJob(p, 'j3'); await p.click('[data-a=jwhen]'); await p.fill('#f_m_s2', ''); await p.fill('#f_m_s1', '30'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  A.deepEqual(db.docs.jobs.j3.staffIds, ['s1']); A.ok(!(db.docs.jobs.j3.times.s2 || []).length); A.equal(db.docs.jobs.j3.status, 'erledigt') });

test('Verbrauch ändern bucht die Differenz und erlaubt Entfernen', async () => {
  const db = seed(); db.docs.jobs.j3.mat = { i1: 2 }; const { p } = await open({ db }); await openJob(p, 'j3'); await p.click('[data-a=jmat]'); await p.fill('#f_i1', '0.1'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); A.equal(db.docs.items.i1.stock, 7.9);
  await p.click('[data-a=jmat]'); await p.fill('#f_i1', ''); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); A.equal(db.docs.items.i1.stock, 8); A.ok(!db.docs.jobs.j3.mat.i1) });

for (const me of ['s1', 's2']) for (const w of [390, 1280]) test(`alle Ansichten ohne Fehler, ${me === 's1' ? 'Chef' : 'Mitarbeiter'} ${w}px`, async () => {
  const { p, S, main } = await open({ me, w, h: 900 });
  for (const t of ['heute', 'plan', 'kunden', 'lager', 'mehr']) { await go(p, t); A.ok((await main()).length > 20, t); A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), t + ' läuft seitlich über') }
  if (w < 1024) for (const v of ['inbox', 'schluessel', 'maengel', 'export', 'hilfe', ...(me === 's1' ? ['team', 'benachr'] : [])]) { await p.click('#nav a[href="#mehr"]'); await p.waitForTimeout(120); await p.click(`[data-a=go][data-id=${v}]`); await p.waitForTimeout(150); A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), v + ' läuft seitlich über') }
  for (const j of ['j1', 'j2', 'j3', 'j4', 's-r1-20261223']) { await openJob(p, j); A.match(await main(), /Checkliste/) }
  if (me === 's2') A.ok(!/€|Marge/.test(await main())); A.deepEqual(S.errors, []) });

test('ungespeicherte Eingaben gehen beim Tippen daneben nicht verloren', async () => {
  const { p } = await open({ hash: '#kunden' }); await p.click('[data-a=newCust]'); await p.fill('#f_name', 'Neu GmbH'); await p.mouse.click(10, 10); await p.click('#cn'); A.equal(await p.inputValue('#f_name'), 'Neu GmbH');
  await p.mouse.click(10, 10); await p.click('#cy'); await p.waitForTimeout(300); A.equal(await p.locator('.sheet').count(), 0) });

test('Mitarbeiter-Ablauf: Haken setzen, abschließen, Erfolgsmeldung', async () => {
  const { p, S, db } = await open({ me: 's2' }); await openJob(p, 'j1'); for (let i = 0; i < 4; i++) { await p.locator('[data-a=chk]').nth(i).click(); await p.waitForTimeout(80) }
  await p.click('[data-a=jfinish]'); await p.waitForSelector('.cheer'); A.equal(db.docs.jobs.j1.status, 'erledigt'); A.equal(db.docs.jobs.j1.times.s2.length, 1); A.equal(db.docs.items.i1.stock, 5); A.deepEqual(S.errors, []) });

test('künftiger Einsatz fragt vor dem Abschließen nach', async () => {
  const { p, db } = await open({ me: 's2' }); await openJob(p, 's-r1-20261230'); await p.click('[data-a=jstat][data-id=erledigt]'); await p.click('#cn'); await p.waitForTimeout(200); A.ok(!db.docs.jobs['s-r1-20261230']) });

test('ohne Verbindung beim Start: klare Meldung statt falschem Hinweis', async () => {
  const o = await open(); await o.p.route('**/rest/v1/**', r => r.abort()); await o.p.reload(); await o.p.waitForTimeout(9000); A.match(await o.main(), /Keine Verbindung/) });

test('Tageswechsel stellt den Plan auf die neue Woche', async () => {
  const { p, main } = await open({ hash: '#plan', now: at('2026-12-27', 23, 59) }); A.match(await main(), /27\.12\.2026/); await p.clock.fastForward(120000); await p.waitForTimeout(300); A.match(await main(), /3\.1\.2027/) });
