/* Service Worker — منصة المعمل: كاش خفيف + إشعارات + فحص دوري للتحديثات */
const CACHE = "lab-v3";
const SHELL = ["./", "index.html", "manifest.json", "peter.jpg"];
const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTmPE4pl-kW-ghQ7PEmTRZneUq--3_6NQK3cjbjVMyA2fFUuTVsJq1J0tmdYyaFjtZCw4pW5ytyPdbP/pub?output=csv";

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== "lab-state").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/* الصفحة تُجلب من الشبكة أولًا (لتصلك التحديثات) وتُخزَّن احتياطيًا فقط. الفيديو والـ API لا يُخزَّنان */
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)).catch(() => {}); return res; }).catch(() => caches.match(r).then(m => m || caches.match("index.html"))));
});

/* عند الضغط على الإشعار: افتح المنصة مباشرة */
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) { if ("focus" in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

/* دفع حقيقي (لو ربطت سيرفر Web Push مستقبلًا) */
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || "🚀 تحديث جديد في المنصة", {
    body: d.body || "ادخل جربه الآن!", icon: "peter.jpg", badge: "peter.jpg",
    vibrate: [200, 100, 200, 100, 300], silent: false, dir: "rtl", lang: "ar", data: { url: d.url || "./" }
  }));
});

/* فحص دوري في الخلفية (Chrome أندرويد بعد التثبيت) — يقارن عدد المحاضرات/الامتحانات بآخر نسخة محفوظة */
async function checkSheet() {
  try {
    const res = await fetch(SHEET_CSV_URL, { cache: "no-store" }); if (!res.ok) return;
    const txt = await res.text();
    const rows = txt.split(/\r?\n/).filter(Boolean);
    const sig = rows.map(r => r.trim()).join("\n");
    const cache = await caches.open("lab-state");
    const prev = await cache.match("sig");
    await cache.put("sig", new Response(sig));
    if (!prev) return;
    const old = (await prev.text()).split("\n");
    const set = new Set(old);
    const added = sig.split("\n").filter(r => !set.has(r));
    if (!added.length) return;
    const quiz = added.some(r => /quiz|امتحان|واجب/i.test(r));
    await self.registration.showNotification(quiz ? "📝 امتحان / واجب جديد في منصة المعمل" : "🧪 محاضرة جديدة نزلت الآن في منصة المعمل", {
      body: "اضغط للمشاهدة!", icon: "peter.jpg", badge: "peter.jpg", tag: "lab-bg",
      vibrate: [200, 100, 200, 100, 300], silent: false, dir: "rtl", lang: "ar", data: { url: "./" }
    });
  } catch (_) {}
}
self.addEventListener("periodicsync", e => { if (e.tag === "lab-check") e.waitUntil(checkSheet()); });
