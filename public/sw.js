/* CowLOW service worker — deixa o app abrir e funcionar sem internet.
 * - Páginas: rede primeiro, cache se estiver offline.
 * - Arquivos estáticos (_next/static, ícones): cache primeiro.
 * - /api e Supabase: nunca em cache (os dados offline ficam no IndexedDB). */
const VERSAO = "cowlow-v3";
const PAGINAS = [
  "/",
  "/entrar",
  "/produtor",
  "/produtor/registrar",
  "/produtor/pastos",
  "/produtor/tecnico",
  "/produtor/assistente",
  "/produtor/propriedade",
  "/tecnico",
  "/admin",
  "/offline.html",
  "/manifest.webmanifest",
  "/icone-192.png",
  "/icone-512.png",
  "/marca/logo-horizontal.svg",
  "/marca/logo-vaca.svg",
  "/marca/simbolo.svg",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSAO).then((c) => Promise.allSettled(PAGINAS.map((p) => c.add(p)))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, IA etc.
  if (url.pathname.startsWith("/api/")) return;

  // estáticos com hash: cache primeiro
  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|webmanifest|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (r) =>
          r ||
          fetch(req).then((resp) => {
            const copia = resp.clone();
            caches.open(VERSAO).then((c) => c.put(req, copia));
            return resp;
          }),
      ),
    );
    return;
  }

  // navegação e dados RSC: rede primeiro, cache como reserva
  e.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp.ok && resp.type === "basic") {
          const copia = resp.clone();
          caches.open(VERSAO).then((c) => c.put(req, copia));
        }
        return resp;
      })
      .catch(async () => {
        const cache = await caches.match(req, { ignoreSearch: true });
        if (cache) return cache;
        if (req.mode === "navigate") {
          // a rede falhou numa navegação: tenta mais uma vez antes de cair no modo offline
          try {
            return await fetch(req.url, { credentials: "same-origin" });
          } catch {}
          const offline = await caches.match("/offline.html");
          if (offline) return offline;
          return new Response("<h1>Sem conexão</h1><p>Abra o CowLOW de novo quando tiver internet.</p>", {
            status: 503,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        // dados RSC sem rede: deixa o Next fazer a navegação completa
        return new Response("", { status: 503, statusText: "offline" });
      }),
  );
});
