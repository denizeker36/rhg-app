// Web-Push an den Chef, wenn Mitarbeiter etwas melden/ändern.
// Aktionen: key (VAPID-Public-Key), subscribe/unsubscribe (nur Chef), send (jeder Mitarbeiter), test (nur Chef).
// VAPID-Schlüssel werden beim ersten Aufruf erzeugt und in push_cfg gespeichert (nur Service-Role liest die Tabelle).
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SUBJECT = "https://denizeker36.github.io/rhg-app/";
const cut = (s: unknown, n: number) => String(s ?? "").slice(0, n);

let vapid: { pub: string; priv: string } | null = null;
async function keys() {
  if (vapid) return vapid;
  const { data } = await admin.from("push_cfg").select("pub,priv").eq("id", 1).maybeSingle();
  if (data) return (vapid = data);
  const k = webpush.generateVAPIDKeys();
  await admin.from("push_cfg").upsert({ id: 1, pub: k.publicKey, priv: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
  const { data: d2 } = await admin.from("push_cfg").select("pub,priv").eq("id", 1).single();
  return (vapid = d2!);
}

async function caller(req: Request) {
  const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) return null;
  const { data } = await admin.auth.getUser(t);
  const uid = data?.user?.id;
  if (!uid) return null;
  const { data: rows } = await admin.from("docs").select("id,data").eq("col", "staff");
  const r = (rows || []).find((x: any) => x.data?.uid === uid);
  return r ? { uid, staffId: r.id as string, name: String(r.data?.name || "Mitarbeiter"), chef: r.data?.role === "chef" } : null;
}

// Standard: alles an außer diesen (Chef kann es unter Mehr → Benachrichtigungen ändern)
const OFF_DEFAULT = ["job_start", "photo"];
async function pushAll(payload: Record<string, unknown>, type?: string) {
  const k = await keys();
  let { data: subs } = await admin.from("push_subs").select("endpoint,uid,sub");
  if (type) {
    const { data: pr } = await admin.from("push_prefs").select("uid,prefs");
    const pm = new Map((pr || []).map((r: any) => [r.uid, r.prefs || {}]));
    subs = (subs || []).filter((s: any) => { const v = (pm.get(s.uid) || {})[type]; return v === undefined ? !OFF_DEFAULT.includes(type) : !!v; });
  }
  let sent = 0;
  const errs: string[] = [];
  for (const s of subs || []) {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify(payload), { vapidDetails: { subject: SUBJECT, publicKey: k.pub, privateKey: k.priv }, TTL: 86400, urgency: "high" });
      sent++;
    } catch (e: any) {
      const c = e?.statusCode;
      if (c === 404 || c === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint);
      errs.push(String(c || e?.message || e));
    }
  }
  return { sent, total: (subs || []).length, errs };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  try {
    const me = await caller(req);
    if (!me) return json({ error: "Nicht angemeldet." }, 401);
    if (b.action === "key") return json({ key: (await keys()).pub });
    if (b.action === "subscribe") {
      if (!me.chef) return json({ error: "Nur für Chefs." }, 403);
      const s = b.sub;
      if (!s?.endpoint || !/^https:\/\//.test(s.endpoint) || !s?.keys?.p256dh || !s?.keys?.auth) return json({ error: "Ungültiges Abo." }, 400);
      await admin.from("push_subs").upsert({ endpoint: s.endpoint, uid: me.uid, sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } } });
      return json({ ok: true });
    }
    if (b.action === "unsubscribe") {
      await admin.from("push_subs").delete().eq("endpoint", cut(b.endpoint, 2000)).eq("uid", me.uid);
      return json({ ok: true });
    }
    if (b.action === "getprefs") {
      const { data } = await admin.from("push_prefs").select("prefs").eq("uid", me.uid).maybeSingle();
      const { count } = await admin.from("push_subs").select("endpoint", { count: "exact", head: true }).eq("uid", me.uid);
      return json({ prefs: data?.prefs || {}, off: OFF_DEFAULT, devices: count || 0 });
    }
    if (b.action === "setprefs") {
      if (!me.chef) return json({ error: "Nur für Chefs." }, 403);
      const p: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(b.prefs || {})) if (/^[a-z_]{1,30}$/.test(k)) p[k] = !!v;
      await admin.from("push_prefs").upsert({ uid: me.uid, prefs: p });
      return json({ ok: true });
    }
    if (b.action === "test") {
      if (!me.chef) return json({ error: "Nur für Chefs." }, 403);
      return json(await pushAll({ title: "RHG: Test", body: "Benachrichtigungen funktionieren.", tag: "test", url: "./" }));
    }
    if (b.action === "send") {
      if (me.chef) return json({ ok: true, skipped: "chef" });
      const title = cut(b.title, 80) || "RHG";
      const body = me.name + ": " + cut(b.body, 300);
      return json(await pushAll({ title, body, tag: cut(b.tag, 80) || undefined, url: "./" }, /^[a-z_]{1,30}$/.test(String(b.type || "")) ? b.type : "other"));
    }
    return json({ error: "Unbekannte Aktion" }, 400);
  } catch (e: any) {
    console.error(e);
    return json({ error: e?.message || "Fehler" }, 500);
  }
});
