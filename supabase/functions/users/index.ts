import { createClient } from "npm:@supabase/supabase-js@2.119.2";
const MAIL = "@team.rhg-app.de";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const okLogin = (l: string) => /^[a-z0-9._-]{2,30}$/.test(l);
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function chefExists() {
  const { data } = await admin.from("docs").select("data").eq("col", "staff");
  return (data || []).some((r: any) => r.data?.role === "chef" && r.data?.uid);
}
async function callerIsChef(req: Request) {
  const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) return false;
  const { data } = await admin.auth.getUser(t);
  const uid = data?.user?.id;
  if (!uid) return false;
  const { data: rows } = await admin.from("docs").select("data").eq("col", "staff");
  return (rows || []).some((r: any) => r.data?.uid === uid && r.data?.role === "chef");
}
async function staffDoc(id: string) {
  const { data } = await admin.from("docs").select("data").eq("col", "staff").eq("id", id).maybeSingle();
  return data?.data as any;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  try {
    if (b.action === "status") return json({ needsSetup: !(await chefExists()) });
    if (b.action === "bootstrap") {
      if (await chefExists()) return json({ error: "Es gibt schon ein Chef-Konto." }, 403);
      const login = String(b.login || "").toLowerCase(), pw = String(b.password || ""), name = String(b.name || "").trim();
      if (!okLogin(login) || pw.length < 8 || !name) return json({ error: "Eingaben prüfen." }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email: login + MAIL, password: pw, email_confirm: true });
      if (error) return json({ error: error.message.includes("already") ? "Benutzername ist vergeben." : error.message }, 400);
      const id = rid();
      await admin.from("docs").insert({ col: "staff", id, data: { name, role: "chef", uid: data.user.id, login, phone: "" } });
      await admin.from("fin").insert({ id: "staff_" + id, data: { rate: 0 } });
      return json({ ok: true });
    }
    if (!(await callerIsChef(req))) return json({ error: "Nur der Chef darf das." }, 403);
    const s = await staffDoc(String(b.staffId || ""));
    if (!s) return json({ error: "Mitarbeiter nicht gefunden." }, 404);
    if (b.action === "create") {
      const login = String(b.login || "").toLowerCase(), pw = String(b.password || "");
      if (!okLogin(login) || pw.length < 8) return json({ error: "Benutzername oder Passwort ungültig." }, 400);
      if (s.uid) return json({ error: "Hat schon einen Zugang." }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email: login + MAIL, password: pw, email_confirm: true });
      if (error) return json({ error: error.message.includes("already") ? "Benutzername ist vergeben." : error.message }, 400);
      await admin.from("docs").update({ data: { ...s, uid: data.user.id, login } }).eq("col", "staff").eq("id", b.staffId);
      return json({ ok: true });
    }
    if (b.action === "setpw") {
      if (!s.uid || String(b.password || "").length < 8) return json({ error: "Passwort: mindestens 8 Zeichen." }, 400);
      const { error } = await admin.auth.admin.updateUserById(s.uid, { password: String(b.password) });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    if (b.action === "delete") {
      if (s.uid) await admin.auth.admin.deleteUser(s.uid);
      return json({ ok: true });
    }
    return json({ error: "Unbekannte Aktion" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
