importScripts("/assets/transport/bare.js");
importScripts("/assets/history/config.js?v=2025-05-02b");
importScripts("/assets/history/worker.js?v=2025-05-02b");
importScripts("/assets/mathematics/bundle.js?v=2025-05-02b");
importScripts("/assets/mathematics/config.js?v=2025-05-02b");
importScripts(__uv$config.sw || "/assets/mathematics/sw.js?v=2025-05-02b");

// ── EPOXY transport ─────────────────────────────────────────────────────────
// Client is created lazily on the first bare v1 request and cached.
// On any failure it's reset to null so the next request gets a fresh attempt.
// This avoids an unhandled rejection at module load time (EPOXY isn't ready yet).

let _epoxy = null;

function getEpoxy() {
  if (!_epoxy) _epoxy = new BareMux.BareClient();
  return _epoxy;
}

const _origFetch = self.fetch.bind(self);

self.fetch = async function (resource, init) {
  // Only intercept bare v1 requests UV sends to /ca/
  if (
    resource instanceof Request &&
    resource.url.includes("/ca/") &&
    resource.headers.has("x-bare-host")
  ) {
    try {
      const req      = resource;
      const protocol = req.headers.get("x-bare-protocol") || "https:";
      const host     = req.headers.get("x-bare-host");
      const path     = req.headers.get("x-bare-path") || "/";
      const portRaw  = req.headers.get("x-bare-port");
      const port     = portRaw || (protocol === "https:" ? "443" : "80");
      const fwdHdrs  = JSON.parse(req.headers.get("x-bare-headers") || "{}");
      const target   = `${protocol}//${host}:${port}${path}`;

      const res = await getEpoxy().fetch(target, {
        method:   req.method,
        headers:  fwdHdrs,
        body:     ["GET", "HEAD"].includes(req.method) ? null : req.body,
        redirect: "manual",
      });

      const hdrs = {};
      if (res.rawHeaders) {
        Object.assign(hdrs, res.rawHeaders);
      } else {
        res.headers.forEach((v, k) => { hdrs[k] = v; });
      }

      return new Response(res.body, {
        status: 200,
        headers: {
          "x-bare-status":      String(res.status),
          "x-bare-status-text": res.statusText || "",
          "x-bare-headers":     JSON.stringify(hdrs),
          "content-type":       "application/octet-stream",
        },
      });
    } catch (_) {
      // EPOXY not ready or failed — reset and fall back to the bare server
      _epoxy = null;
      return _origFetch(resource, init);
    }
  }

  return _origFetch(resource, init);
};

// ── UV + Dynamic proxy ──────────────────────────────────────────────────────
const uv      = new UVServiceWorker();
const dynamic = new Dynamic();
const userKey = new URL(location).searchParams.get("userkey");
self.dynamic  = dynamic;

self.addEventListener("fetch", event => {
  event.respondWith(
    (async () => {
      try {
        if (await dynamic.route(event)) return await dynamic.fetch(event);
        if (event.request.url.startsWith(`${location.origin}/a/`)) return await uv.fetch(event);
        // Passthrough for same-origin assets; silently swallow failures for
        // cross-origin requests (analytics, GTM, etc.) that can't be proxied.
        try {
          return await _origFetch(event.request);
        } catch (_) {
          return new Response("", { status: 200, headers: { "content-type": "text/plain" } });
        }
      } catch (err) {
        return new Response(err.toString(), { status: 500 });
      }
    })()
  );
});
