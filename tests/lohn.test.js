// Bezahlung: offener Betrag je Mitarbeiter, Teilzahlung, Nachtrag, Korrektur; Kalender
const A = require('node:assert'), { open, seed, T, at } = require('./harness'), { test, tap, openJob, unfold } = require('./kit');
const done = (date, h, min, staffIds = ['s2'], x = {}) => ({ objectId: 'o1', date, time: '08:00', staffIds, minutes: min, status: 'erledigt', times: Object.fromEntries(staffIds.map(s => [s, [{ s: at(date, h), e: at(date, h, min % 60) + Math.floor(min / 60) * 36e5 }]])), ...x });
/* Ali 15 €/h: a 2 h + 10 € Fahrt = 40, b 1 h = 15, j3 1,5 h = 22,50 (22.12.) */
const base = () => { const d = seed(); d.docs.jobs.a = done('2026-12-10', 8, 120); d.docs.jobs.b = done('2026-12-15', 8, 60); d.fin.job_a = { price: 100, travel: 10 }; return d };
const go = async p => { await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'dgo'; b.dataset.id = 'lohn'; document.body.append(b); b.click(); b.remove() }); await p.waitForTimeout(200); await unfold(p); return (await p.innerText('#main')).replace(/\s+/g, ' ') };
const pay = async (p, { until, amount, rest } = {}) => { await tap(p, '[data-a=payNew]'); if (until) { await p.fill('#f_until', until); await p.waitForTimeout(60) } const due = await p.inputValue('#f_amount'); if (amount != null) await p.fill('#f_amount', String(amount)); if (rest) await p.selectOption('#f_rest', rest); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); return due };
/* Stand aus der Karte: + schuldet, - vorausbezahlt */
const sum = s => { const m = /Ali Kaya.*?(Du schuldest noch|Im Voraus bezahlt|Ausgeglichen) ([\d.,]+) €/.exec(s); return (m[1][0] === 'I' ? '-' : '') + m[2] };

test('offen = Arbeit + Fahrt aller erledigten Einsätze, einzeln aufklappbar', async () => {
  const db = base(); db.docs.jobs.x = { ...done('2026-12-19', 8, 60), status: 'geplant' }; const { p, S } = await open({ db }), s = await go(p); A.equal(sum(s), '77,50'); A.match(s, /Arbeit · 4:30 h 67,50/); A.match(s, /Fahrtkosten 10,00/); A.match(s, /Do 10\.12\. · Praxis Weber 2:00 h · Lohn 30,00 € · Fahrt 10,00 €/); A.match(s, /1 Einsatz mit erfasster Zeit ist noch nicht/); A.deepEqual(S.errors, []) });

test('alte Zahlung ohne Abrechnung gilt als vollständig bis zu ihrem Datum', async () => {
  const db = base(); db.docs.pays.p0 = { staffId: 's2', from: '', until: '2026-12-12', at: '2026-12-12T10:00:00Z', by: 's1', confirmedAt: '' }; db.fin.pay_p0 = { amount: '30' }; const { p } = await open({ db }); A.equal(sum(await go(p)), '37,50') });

test('Zahlung bis Datum, Teilzahlung bleibt offen, nächste Zahlung gleicht aus', async () => {
  const db = base(), { p } = await open({ db }); await go(p); A.equal(await pay(p, { until: '2026-12-15', amount: 50 }), '55.00'); let s = await go(p); A.equal(sum(s), '27,50'); A.match(s, /Rest von früher 5,00/); A.match(s, /Bezahlt bis Di 15\.12\./);
  A.equal(await pay(p), '27.50'); s = await go(p); A.equal(sum(s), '0,00'); A.equal(Object.keys(db.docs.pays).length, 2); A.doesNotMatch(JSON.stringify(Object.values(db.docs.pays)), /amount|jobs|due/) });

test('Unterschied als erledigt markieren; zu viel gezahlt wird verrechnet', async () => {
  const db = base(), { p } = await open({ db }); await go(p); await pay(p, { until: '2026-12-15', amount: 50, rest: 'ok' }); A.equal(sum(await go(p)), '22,50'); await pay(p, { amount: 30 }); const s = await go(p); A.equal(sum(s), '-7,50'); A.match(s, /Schon vorausgezahlt − 7,50/) });

test('Nachtrag, Korrektur und Löschen nach der Zahlung; neuer Lohn ändert Bezahltes nicht', async () => {
  const db = base(), { p } = await open({ db }); await go(p); await pay(p); A.equal(sum(await go(p)), '0,00');
  db.fin.staff_s2.rate = 20; db.docs.jobs.n = done('2026-12-11', 8, 60); db.docs.jobs.b.payMin = { s2: 90 }; db.fin.obj_o1 = { travel: 99 }; db.fin.job_n = { travel: 0 }; await p.reload(); await p.waitForTimeout(700); let s = await go(p); A.equal(sum(s), '27,50'); A.match(s, /Korrektur nach der Zahlung · \+ 0:30 h 7,50/);
  A.equal(await pay(p), '27.50'); A.equal(sum(await go(p)), '0,00'); delete db.docs.jobs.b; await p.reload(); await p.waitForTimeout(700); s = await go(p); A.equal(sum(s), '-22,50'); A.match(s, /zählt nicht mehr/) });

test('letzte Zahlung löschen macht die Einsätze wieder offen', async () => {
  const db = base(), { p } = await open({ db }); await go(p); await pay(p); await go(p); A.equal(await p.locator('[data-a=payDel]').count(), 1); await tap(p, '[data-a=payDel]'); await p.click('#cy'); await p.waitForTimeout(300); A.equal(sum(await go(p)), '77,50') });

test('Fahrtkosten werden geteilt, Chef zählt nicht, Beträge ausblendbar', async () => {
  const db = base(); db.docs.staff.s3 = { name: 'Zoe', role: 'ma' }; db.fin.staff_s3 = { rate: 10 }; db.docs.jobs = { a: done('2026-12-10', 8, 60, ['s1', 's2', 's3']) }; db.fin.job_a = { travel: 10.01 }; const { p } = await open({ db }); let s = await go(p); A.match(s, /Du schuldest noch 35,01/); A.match(s, /Ali Kaya.*Fahrtkosten 5,01.*Zoe.*Fahrtkosten 5,00/); A.ok(!/Deniz/.test(s)); await tap(p, '[data-a=priv]'); s = await go(p); A.ok(!/\d,\d\d/.test(s)) });

test('Mitarbeiter sieht die Bezahlungsseite nicht', async () => { const { p } = await open({ me: 's2', db: base() }); const s = await go(p); A.ok(!/schuldest|€/.test(s)) });

test('Vorauszahlung wird von erledigten Einsätzen abgebaut, Verlauf mit laufendem Stand', async () => {
  const db = base(); delete db.docs.jobs.a; delete db.docs.jobs.b; const { p, S } = await open({ db }); await go(p); await tap(p, '[data-a=payVor]'); await p.fill('#f_amount', '100'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); let s = await go(p); A.equal(sum(s), '-77,50'); A.match(s, /Schon vorausgezahlt − 100,00/);
  db.docs.jobs.n = done('2026-12-23', 8, 360); await p.reload(); await p.waitForTimeout(700); s = await go(p); A.equal(sum(s), '12,50'); A.match(s, /Mi 23\.12\..*?90,00 € Stand − 12,50.*Vorauszahlung wartet auf Bestätigung − 100,00 € Stand \+ 77,50.*Praxis Weber 1:30 h.*?22,50 € Stand − 22,50/);
  A.equal(await pay(p, { until: '2026-12-23' }), '12.50'); s = await go(p); A.equal(sum(s), '0,00'); const v = Object.values(db.docs.pays).find(x => x.kind === 'vor'); A.equal(v.until, T); A.doesNotMatch(JSON.stringify(Object.values(db.docs.pays)), /amount|100/); A.deepEqual(S.errors, []) });

test('Sekunden machen keine krummen Cent, auch nicht bei schon bezahlten Einsätzen', async () => {
  const sec = (d, n) => { const j = done(d, 8, 60); j.times.s2[0].e += n * 1000; return j };
  const db = base(); delete db.docs.jobs.a; db.docs.jobs.b = sec('2026-12-15', 3); db.docs.jobs.c = sec('2026-12-16', 4); const ms = 36e5 + 4000;
  db.docs.pays.p1 = { staffId: 's2', from: '', until: '2026-12-16', at: '2026-12-16T18:00:00Z', by: 's1', confirmedAt: '' }; db.fin.pay_p1 = { amount: 15.02, due: 15.02, paid: 15.02, jobs: { c: { dt: '2026-12-16', ms, t: 0, n: 0, r: 15, d: 15.02, est: false } } };
  const { p } = await open({ db }), s = await go(p); A.match(s, /Di 15\.12\..*?1:00 h · Lohn 15,00 €/); A.ok(!/Korrektur/.test(s)); A.equal(sum(s), '37,50');
  db.docs.jobs.c.payMin = { s2: 61 }; await p.reload(); await p.waitForTimeout(700); A.equal(sum(await go(p)), '37,73') });

test('Lohn nach geplanter Dauer, erfasste Zeit nur Info, nur der Chef ändert sie', async () => {
  const db = seed(); db.docs.jobs.k = { ...done('2026-12-15', 8, 73), minutes: '' }; db.docs.objects.o1.minutes = 60; db.docs.jobs.k.times.s1 = []; const { p, S } = await open({ db }); let s = await go(p); A.match(s, /Praxis Weber 1:00 h · Lohn 15,00 € · erfasst 1:13 h/);
  const rec = structuredClone(db.docs.jobs.k.times.s2); await openJob(p, 'k'); await tap(p, '#main [data-a=jedit]'); await unfold(p); A.equal(await p.inputValue('#f_m_s2'), '60'); A.match(await p.innerText('#layer'), /Ali Kaya 1:13 h/);
  await p.selectOption('#f_m_s2', '75'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400); A.deepEqual(db.docs.jobs.k.times.s2, rec); A.equal(db.docs.jobs.k.payMin.s2, 75); A.match(await go(p), /Praxis Weber 1:15 h · Lohn 18,75 €/); A.deepEqual(S.errors, []) });

test('Dauer wird beim Erledigen festgehalten, spätere Änderung am Objekt verschiebt alte Löhne nicht', async () => {
  const db = seed(); const { p } = await open({ db }); await openJob(p, 'j2'); await p.click('[data-a=jstat][data-id=erledigt]'); await p.waitForTimeout(400); const w = db.docs.jobs.j2.soll.s2; A.ok(w > 0); for (const o of Object.values(db.docs.objects)) o.minutes = 600; for (const r of Object.values(db.docs.series)) r.minutes = 600;
  await p.reload(); await p.waitForTimeout(700); const s = await go(p); A.ok(s.includes(Math.floor(w / 60) + ':' + String(w % 60).padStart(2, '0') + ' h · Lohn'), s) });

test('Anfangsstand ersetzt alles davor, auch alte Zahlungen', async () => {
  const db = base(); db.docs.pays.p0 = { staffId: 's2', until: '2026-12-09', at: '2026-12-09T10:00:00Z', by: 's1', confirmedAt: '' }; const { p } = await open({ db }); await go(p); await tap(p, '[data-a=payStart]'); await p.fill('#f_date', '2026-12-14'); await p.selectOption('#f_dir', '-1'); await p.fill('#f_amount', '20'); await p.click('#layer [type=submit]'); await p.waitForTimeout(400);
  const s = await go(p); A.equal(sum(s), '17,50'); A.match(s, /Mo 14\.12\. · Anfangsstand − 20,00/); A.equal(await pay(p), '17.50'); A.equal(sum(await go(p)), '0,00') });

test('Mitarbeiter bestätigt Vorauszahlung ohne Betrag zu sehen', async () => {
  const db = base(); db.docs.pays.v = { staffId: 's2', kind: 'vor', until: T, at: '2026-12-22T08:00:00Z', by: 's1', confirmedAt: '' }; db.fin.pay_v = { amount: 100, paid: 100, jobs: {} }; const { p } = await open({ me: 's2', db, hash: '#mehr' }); await tap(p, '[data-id=inbox]'); const s = await p.innerText('#main'); A.match(s, /Vorauszahlung für dich/); A.ok(!/100/.test(s)); await tap(p, '[data-a=payOk]'); await p.waitForTimeout(300); A.ok(db.docs.pays.v.confirmedAt) });

for (const w of [390, 1280]) test(`Feiertage im Monat eingefärbt und benannt, Heute-Knopf springt zurück, ${w}px`, async () => {
  const { p } = await open({ w, hash: '#plan' }); await tap(p, '[data-a=pmode][data-id=monat]'); A.ok((await p.locator('#main .hol').count()) >= 4); A.match(await p.innerText('#main'), /Heiligabend/); await tap(p, '[data-a=mo][data-id="1"]'); await tap(p, '[data-a=mo][data-id="1"]'); A.match(await p.innerText('#main'), /Februar 2027/); await tap(p, '[data-a=mo][data-id="0"]'); A.match(await p.innerText('#main'), /Dezember 2026/); A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) });
for (const w of [1024, 1100]) test(`PC-Kalender läuft nicht über, ${w}px`, async () => { const { p } = await open({ w, hash: '#plan' }); for (const m of ['woche', 'monat']) { await tap(p, `[data-a=pmode][data-id=${m}]`); A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) } });
