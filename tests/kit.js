// Gemeinsame Helfer. SHARD=1/4 führt nur jeden vierten Test aus, damit mehrere Läufe parallel gehen.
const nt = require('node:test'), { close } = require('./harness'), [k, n] = (process.env.SHARD || '1/1').split('/').map(Number); let i = 0;
nt.after(close);
const test = (name, f) => { if (i++ % n === k - 1) nt.test(name, f) };
const unfold = async p => { await p.evaluate(() => document.querySelectorAll('#main details:not(.route), #layer details').forEach(d => { d.open = true })); await p.waitForTimeout(60) };
/* klickt auch in zugeklappten Bereichen und Menüs */
const tap = async (p, s) => { await p.evaluate(s => { let e = document.querySelector(s); if (!e) throw Error('fehlt: ' + s); e.click() }, s); await p.waitForTimeout(150) };
const openJob = async (p, id) => { await p.evaluate(id => { const b = document.createElement('button'); b.dataset.a = 'job'; b.dataset.id = id; document.body.append(b); b.click(); b.remove() }, id); await p.waitForTimeout(150); await unfold(p) };
module.exports = { test, tap, unfold, openJob };
