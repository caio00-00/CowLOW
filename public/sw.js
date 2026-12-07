/* CowLOW service worker — deixa o app abrir e funcionar sem internet.
 * - Páginas: rede primeiro, cache se estiver offline.
 * - Arquivos estáticos (_next/static, ícones): cache primeiro.
 * - /api e Supabase: nunca em cache (os dados offline ficam no IndexedDB). */
const VERSAO = "cowlow-v2";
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
        if (resp.ok) {
          const copia = resp.clone();
          caches.open(VERSAO).then((c) => c.put(req, copia));
        }
        return resp;
      })
      .catch(async () => {
        const cache = await caches.match(req, { ignoreSearch: true });
        if (cache) return cache;
        if (req.mode === "navigate") {
          // rota dinâmica nunca visitada: tenta a página-mãe, senão a página offline
          const partes = url.pathname.split("/").filter(Boolean);
          while (partes.length) {
            partes.pop();
            const mae = await caches.match("/" + partes.join("/"));
            if (mae) return mae;
          }
          return (await caches.match("/offline.html")) || Response.error();
        }
        return Response.error();
      }),
  );
});
