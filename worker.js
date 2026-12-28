// يخزّن نسخة الخريطة في KV تحت مفتاح مشتق من كلمة المزامنة (التجزئة فقط تصل للسيرفر).
const MAX = 400000;
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname !== "/api/data") return env.ASSETS.fetch(req);
    const k = req.headers.get("x-key") || "";
    if (!/^[0-9a-f]{64}$/.test(k)) return J({ error: "bad key" }, 400);
    if (!env.KV) return J({ error: "kv missing" }, 501);
    const key = "d:" + k;
    if (req.method === "GET") {
      const v = await env.KV.get(key);
      return J({ data: v ? JSON.parse(v) : null });
    }
    if (req.method === "PUT") {
      const body = await req.text();
      if (body.length > MAX) return J({ error: "too large" }, 413);
      let d; try { d = JSON.parse(body); } catch (e) { return J({ error: "bad json" }, 400); }
      if (!d || !Array.isArray(d.nodes) || !Array.isArray(d.edges)) return J({ error: "bad data" }, 400);
      await env.KV.put(key, body);
      return J({ ok: true });
    }
    return J({ error: "method" }, 405);
  },
};
