// SHEP's service worker: shows notifications pushed by your SHEP server, even when the page is
// closed or the phone is locked, and opens the right chat when you tap one.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "SHEP", body: e.data ? e.data.text() : "" }; }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // someone is looking at SHEP right now: tell the page instead of popping up a notification
    const watching = wins.find(c => c.visibilityState === "visible" && c.focused);
    if (watching && d.kind !== "test" && d.kind !== "address") {
      wins.forEach(c => c.postMessage({ type: "shep-push", data: d }));
      return;
    }
    await self.registration.showNotification(d.title || "SHEP", {
      body: d.body || "", icon: d.icon || undefined, badge: d.icon || undefined,
      tag: d.chat_id || "shep", renotify: true, data: d,
    });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  const page = d.page || self.registration.scope;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = wins.find(c => c.url.split("#")[0] === page.split("#")[0]) || wins[0];
    if (d.connect) {                      // the tunnel restarted with a new address: reconnect to it
      if (open) { await open.focus(); open.postMessage({ type: "new-address", connect: d.connect }); return; }
      await self.clients.openWindow(page.split("#")[0] + "#connect=" + encodeURIComponent(d.connect));
      return;
    }
    if (open) {
      await open.focus();
      if (d.chat_id) open.postMessage({ type: "open-chat", chat_id: d.chat_id });
      return;
    }
    await self.clients.openWindow(page.split("#")[0] + (d.chat_id ? "#chat=" + encodeURIComponent(d.chat_id) : ""));
  })());
});
