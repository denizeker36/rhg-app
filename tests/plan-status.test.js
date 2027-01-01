// Datumsübergabe, Status nur bewusst, Beträge ausblenden, kompakte Ansichten
const A = require('node:assert'), { open, seed, T } = require('./harness'), { test, tap, openJob, unfold } = require('./kit');
const money = /\d+,\d\d\s*€/;

for (const w of [390, 1280]) test(`gewählter Kalendertag wird übernommen, ${w}px`, async () => {
  const { p, db, main } = await open({ hash: '#plan', w }); await tap(p, '[data-a=pmode][data-id=monat]'); await p.click('#main [data-a=mday][data-id="2026-12-27"]');
  await tap(p, '#main [data-a=newJob]'); A.equal(await p.inputValue('#f_date'), '2026-12-27'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  A.ok(Object.values(db.docs.jobs).some(j => j.date === '2026-12-27' && j.status === 'geplant'));
  await tap(p, '#main [data-a=newSeries]'); A.equal(await p.inputValue('#f_start'), '2026-12-27'); A.deepEqual(await p.$$eval('#f_days input:checked', L => L.map(x => x.value)), ['0']); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  await tap(p, '[data-a=pmode][data-id=woche]'); A.match(await main(), /21\.12\. – 27\.12\.2026/); await tap(p, '#main [data-a=newJob]'); A.equal(await p.inputValue('#f_date'), '2026-12-27') });

test('anderer Monat und andere Woche: neuer Einsatz landet im sichtbaren Zeitraum', async () => {
  const { p } = await open({ hash: '#plan' }); await tap(p, '[data-a=wk][data-id="7"]'); await tap(p, '#main [data-a=newJob]'); A.equal(await p.inputValue('#f_date'), '2026-12-28'); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  await tap(p, '[data-a=pmode][data-id=monat]'); await tap(p, '[data-a=mo][data-id="1"]'); await tap(p, '#main [data-a=newJob]'); A.equal(await p.inputValue('#f_date'), '2027-01-01') });

test('außerhalb des Plans bleibt heute voreingestellt', async () => {
  const { p } = await open({ w: 1280 }); await p.evaluate(() => { location.hash = 'plan' }); await p.waitForTimeout(150); await tap(p, '[data-a=pmode][data-id=monat]'); await p.click('#main [data-a=mday][data-id="2026-12-27"]');
  await p.evaluate(() => { location.hash = 'heute' }); await p.waitForTimeout(150); await p.click('#main [data-a=newJob]'); A.equal(await p.inputValue('#f_date'), T) });

test('Zeit eintragen ändert den Status nicht von selbst', async () => {
  const { p, db, S } = await open({ me: 's2' }); await openJob(p, 'j2'); await tap(p, '#main [data-a=jwhen]'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  A.equal(db.docs.jobs.j2.status, 'geplant'); A.equal(db.docs.jobs.j2.times.s2.length, 1); A.ok(!S.pings.some(x => x.type === 'job_done')); A.ok(!/✓/.test(await p.innerText('#main'))) });

test('Zeit eintragen mit bewusst gewähltem Erledigt schließt ab', async () => {
  const { p, db } = await open({ me: 's2' }); await openJob(p, 'j2'); await tap(p, '#main [data-a=jwhen]'); await p.selectOption('#f_done', 'ja'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); A.equal(db.docs.jobs.j2.status, 'erledigt') });

for (const w of [390, 1280]) test(`Bearbeiten, Abbrechen und Verlassen lassen den Auftrag geplant, ${w}px`, async () => {
  const { p, db, S } = await open({ w }); await openJob(p, 'j1');
  await tap(p, '#main [data-a=jedit]'); await p.fill('#f_time', '15:00'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  await tap(p, '#main [data-a=jedit]'); await p.fill('#f_time', '16:00'); await p.click('#layer .btn[data-x]'); await p.waitForTimeout(400);
  await tap(p, '#main [data-a=jwhen]'); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  for (const t of ['plan', 'kunden', 'lager', 'mehr', 'heute']) { await p.evaluate(t => { location.hash = t }, t); await p.waitForTimeout(100) }
  await openJob(p, 'j1'); await p.click('#top [data-a=back]'); await p.waitForTimeout(200); await openJob(p, 's-r1-20261223'); await tap(p, '#main [data-a=jedit]'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  A.equal(db.docs.jobs.j1.status, 'geplant'); A.equal(db.docs.jobs.j1.time, '15:00'); A.equal(db.docs.jobs['s-r1-20261223'].status, 'geplant'); A.deepEqual(S.errors, []) });

test('Doppeltipp auf Schließen trifft keinen Status-Knopf darunter', async () => {
  const { p, db } = await open({ me: 's2' }); await openJob(p, 'j1'); await tap(p, '#main [data-a=jwhen]');
  await p.evaluate(() => { document.querySelector('#layer .ib[data-x]').click(); document.querySelector('#main [data-a=tConfirm]').click() }); await p.waitForTimeout(400); A.equal(db.docs.jobs.j1.status, 'geplant') });

test('alle Punkte abhaken schließt den Auftrag nicht ab', async () => {
  const { p, db } = await open({ me: 's2' }); await openJob(p, 'j2'); await tap(p, '#main [data-a=chkAll]'); await p.waitForTimeout(300); A.equal(db.docs.jobs.j2.status, 'geplant') });

for (const w of [390, 1280]) test(`Beträge ausblenden: nirgends ein Betrag, Daten und Bedienung bleiben, ${w}px`, async () => {
  const db = seed(); db.fin.cust_c1 = { terms: 'Pauschale 999,00 € im Monat' }; const before = JSON.stringify(db.fin);
  const { p, S, main } = await open({ db, w }); A.match(await main(), money); await p.click('#top [data-a=priv]'); await p.waitForTimeout(150);
  const clean = async n => { await unfold(p); A.ok(!money.test(await p.innerText('body')), n + ': ' + (await p.innerText('body')).match(money)) };
  await clean('heute'); for (const k of ['u', 'k']) { await p.click(`[data-a=kpi][data-id=${k}]`); await clean('kpi ' + k); await p.keyboard.press('Escape'); await p.waitForTimeout(200) }
  for (const t of ['plan', 'kunden', 'lager', 'mehr']) { await p.evaluate(t => { location.hash = t }, t); await p.waitForTimeout(150); await clean(t) }
  const view = async (a, id) => { await p.evaluate(([a, id]) => { const b = document.createElement('button'); b.dataset.a = a; b.dataset.id = id; document.body.append(b); b.click(); b.remove() }, [a, id]); await p.waitForTimeout(150); await clean(a + id) };
  for (const x of [['job', 'j1'], ['job', 'j3'], ['obj', 'o1'], ['obj', 'o2'], ['cust', 'c1'], ['dgo', 'team'], ['dgo', 'export'], ['item', 'i1']]) await view(...x); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await openJob(p, 'j1'); await tap(p, '#main [data-a=jedit]'); A.match(await p.$eval('#f_price', e => getComputedStyle(e).filter), /blur/); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  A.equal(+db.fin.job_j1.price, 120); A.equal(db.fin.cust_c1.terms, JSON.parse(before).cust_c1.terms);
  await p.evaluate(() => { location.hash = 'heute' }); await p.reload(); await p.waitForTimeout(900); A.ok(!money.test(await main()), 'bleibt nach Neuladen aus'); await p.click('#top [data-a=priv]'); await p.waitForTimeout(150); A.match(await main(), money); A.deepEqual(S.errors, []) });

test('Mitarbeiter hat keinen Beträge-Knopf', async () => { const { p } = await open({ me: 's2' }); A.equal(await p.locator('[data-a=priv]').count(), 0) });

for (const w of [390, 1280]) test(`Feiertag: Details erst nach Antippen, ${w}px`, async () => {
  const { p, main } = await open({ hash: '#plan', w }); A.ok(!/ArbZG/.test(await main())); await tap(p, '[data-a=pmode][data-id=monat]'); A.match(await main(), /Weihnachtstag/); A.ok(!/ArbZG/.test(await main()));
  await p.click('#main [data-a=mday][data-id="2026-12-25"]'); await p.waitForTimeout(100); A.match(await main(), /ArbZG/); await p.click('#main [data-a=mday][data-id="2026-12-25"]'); await p.waitForTimeout(100); A.ok(!/ArbZG/.test(await main()));
  await tap(p, '[data-a=pmode][data-id=woche]'); await p.locator('#main [data-a=holt][data-id="2026-12-25"]').click(); await p.waitForTimeout(100); A.match(await main(), /ArbZG/) });

test('Checkliste ist eingeklappt und bleibt beim Abhaken offen', async () => {
  const { p } = await open({ me: 's2' }); await p.locator('#main [data-a=job]', { hasText: 'öffnen' }).click(); await p.waitForTimeout(150); const c = p.locator('#main [data-a=chk]').first(); A.equal(await c.isVisible(), false); A.match(await p.innerText('#main'), /0 von 4/);
  await p.locator('#main summary', { hasText: 'Checkliste' }).click(); await c.click(); await p.waitForTimeout(300); A.equal(await c.isVisible(), true); A.match(await p.innerText('#main'), /1 von 4/) });

test('Checklistenpunkte beim Anlegen auswählen und später ändern', async () => {
  const { p, db, main } = await open({ hash: '#plan' }); await tap(p, '#main [data-a=newJob]'); await p.selectOption('#f_objectId', 'o1'); await p.locator('#layer summary', { hasText: 'Checkliste' }).click();
  A.equal(await p.locator('#f_pts input:checked').count(), 4); await p.locator('#f_pts label', { hasText: 'Müll leeren' }).click(); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  const [id, j] = Object.entries(db.docs.jobs).find(([, j]) => j.clSkip); A.deepEqual(j.clSkip, ['Müll leeren']); await openJob(p, id); A.match(await main(), /0 von 3/); A.ok(!/Müll leeren/.test(await main()));
  await p.click('#main [data-a=chkAll]'); await p.waitForTimeout(300); A.match(await main(), /3 von 3/); A.deepEqual(db.docs.jobs[id].check, { 0: true, 1: true, 3: true });
  await p.click('#main [data-a=jpts]'); await p.locator('#f_pts label', { hasText: 'Müll leeren' }).click(); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); A.match(await main(), /3 von 4/); A.deepEqual(db.docs.jobs[id].clSkip, []) });

test('Serie: Auswahl der Punkte gilt für jeden Termin, alle Einstellungen bleiben erhalten', async () => {
  const db = seed(); db.docs.series.r1 = { ...db.docs.series.r1, name: 'Flur', end: '2027-06-30', plan: { s2: 30 } }; db.fin.series_r1 = { price: 60, travel: 3, travelIn: 5 }; const old = structuredClone(db.docs.series.r1);
  const { p, main } = await open({ db }); await p.evaluate(() => { location.hash = 'kunden' }); await p.waitForTimeout(150); await p.click('[data-a=ctog][data-id=c-c1]'); await p.click('[data-a=obj][data-id=o2]'); await p.waitForTimeout(150); await unfold(p); await p.click('[data-a=editSeries]');
  A.match(await p.locator('#layer summary', { hasText: 'Wiederholung' }).innerText(), /Jede Woche · Mi/); await p.locator('#layer summary', { hasText: 'Checkliste' }).click(); await p.locator('#f_pts label', { hasText: 'Geländer' }).click(); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  const { assignedAt, ...n } = db.docs.series.r1; for (const k in old) A.deepEqual(n[k], old[k], k); A.deepEqual(n.clSkip, ['Geländer abwischen']); A.deepEqual(Object.values(db.fin.series_r1).map(Number), [60, 3, 5]);
  await openJob(p, 's-r1-20261223'); A.match(await main(), /0 von 1/) });

test('neues Objekt: Punkte aus vorhandenen Checklisten übernehmen', async () => {
  const { p, db } = await open({ hash: '#kunden' }); await p.click('[data-a=cust][data-id=c1]'); await p.waitForTimeout(150); await p.click('[data-a=newObj]'); await p.fill('#f_name', 'Neubau'); await p.locator('#layer summary', { hasText: 'Checkliste' }).click(); await p.locator('#layer .clpick summary').click();
  await p.locator('.clpick label', { hasText: 'Böden wischen' }).click(); await p.locator('.clpick label', { hasText: 'Treppen kehren' }).click(); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); A.deepEqual(Object.values(db.docs.objects).find(o => o.name === 'Neubau').checklist, ['Böden wischen', 'Treppen kehren']) });

test('Pflichtfeld in zugeklapptem Bereich klappt auf', async () => {
  const { p } = await open({ hash: '#plan' }); await tap(p, '#main [data-a=newSeries]'); await p.$$eval('#f_days input:checked', L => L.forEach(x => { x.checked = false })); await p.$$eval('#layer details.fg', L => L.forEach(x => { x.open = false })); await p.click('#layer [type=submit]'); await p.waitForTimeout(150);
  A.match(await p.innerText('#ferr'), /Wochentage/); A.equal(await p.locator('#f_days').isVisible(), true) });

for (const w of [360, 390, 768, 1024, 1440]) test(`Formulare und Ansichten laufen nicht seitlich über, ${w}px`, async () => {
  const { p, S } = await open({ w, h: 900 }); const ok = async n => { const o = await p.evaluate(() => [document.documentElement.scrollWidth > innerWidth + 1, [...document.querySelectorAll('.sheet')].some(s => s.scrollWidth > s.clientWidth + 1)]); A.deepEqual(o, [false, false], n) };
  for (const t of ['heute', 'plan', 'kunden', 'lager', 'mehr']) { await p.evaluate(t => { location.hash = t }, t); await p.waitForTimeout(100); await unfold(p); await ok(t) }
  for (const [a, id] of [['newJob'], ['newSeries'], ['newCust'], ['newItem'], ['job', 'j1'], ['jedit'], ['jwhen'], ['jpts'], ['obj', 'o1'], ['oedit'], ['cledit', 'std'], ['cust', 'c1']]) { await p.evaluate(([a, id]) => { const b = document.createElement('button'); b.dataset.a = a; if (id) b.dataset.id = id; document.body.append(b); b.click(); b.remove() }, [a, id]); await p.waitForTimeout(120); await unfold(p); await ok(a); if (await p.locator('#layer .sheet').count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(120) } }
  A.deepEqual(S.errors, []) });
