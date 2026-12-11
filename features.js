// Accounts, cross-device sync and website file downloads
(function () {
  const $ = (s) => document.querySelector(s);
  const API = String((window.AI_HUB_CONFIG || {}).apiBase || "https://ai-hub-api.syedhasanshahqadri.workers.dev").replace(/\/+$/, "");
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  let user = read("ai-hub-user", null), syncing = false, pulled = false;

  async function post(path, body) {
    const r = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong. Try again."), { status: r.status });
    return d;
  }

  const dlg = document.createElement("dialog");
  dlg.className = "acct";
  document.body.append(dlg);
  function show(msg) {
    dlg.innerHTML = user
      ? '<h3>Your account</h3><p></p><div class="acct-row"><button class="btn" data-a="close">Close</button><button class="btn" data-a="out">Sign out</button></div>'
      : '<h3>Save your chats</h3><p>Sign in to get your chats on any device.</p><input type="email" placeholder="Email" autocomplete="email"><input type="password" placeholder="Password (at least 8 characters)" autocomplete="current-password"><small role="status"></small><div class="acct-row"><button class="btn" data-a="signin">Sign in</button><button class="btn" data-a="signup">Sign up</button></div><button class="btn" data-a="close">Not now</button>';
    if (user) dlg.querySelector("p").textContent = msg || "Signed in as " + user.email;
    if (!dlg.open) dlg.showModal();
  }
  dlg.addEventListener("click", async (e) => {
    const a = e.target.dataset.a;
    if (!a) return;
    if (a === "close") return dlg.close();
    if (a === "out") {
      await sync();
      user = null; pulled = false;
      localStorage.removeItem("ai-hub-user"); localStorage.removeItem("ai-hub-synced");
      window.AIHubData.set([]);
      return dlg.close();
    }
    const email = dlg.querySelector("[type=email]").value.trim().toLowerCase(), pass = dlg.querySelector("[type=password]").value, note = dlg.querySelector("small");
    if (!/^\S+@\S+\.\S+$/.test(email) || pass.length < 8) return (note.textContent = "Enter a valid email and a password of 8 or more characters.");
    note.textContent = "Please wait";
    try {
      const enc = new TextEncoder();
      const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("aihub:" + email), iterations: 200000 }, base, 256);
      const key = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
      user = { email, token: (await post("/auth", { action: a, email, key })).token };
      write("ai-hub-user", user);
      dlg.close();
      sync();
    } catch (err) { note.textContent = err.message; }
  });

  async function sync() {
    const app = window.AIHubData;
    if (!user || !app || syncing || app.busy()) return;
    syncing = true;
    try {
      const remote = (await post("/sync", { token: user.token })).data || { chats: [], deleted: [] };
      const local = app.get(), have = new Set(local.map((c) => c.id));
      const deleted = new Set([...(remote.deleted || []), ...read("ai-hub-synced", []).filter((id) => !have.has(id))]);
      const map = new Map();
      for (const c of [...remote.chats, ...local]) if (!deleted.has(c.id) && (!map.has(c.id) || c.updated >= map.get(c.id).updated)) map.set(c.id, c);
      const chats = [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
      const sorted = JSON.stringify([...local].sort((a, b) => a.id.localeCompare(b.id)));
      if (JSON.stringify(chats) !== sorted && !app.set(chats)) return;
      if (!pulled && remote.settings) app.setSettings(remote.settings);
      pulled = true;
      const data = { chats, deleted: [...deleted].slice(-500), settings: app.getSettings() };
      if (JSON.stringify(data) !== JSON.stringify(remote)) await post("/sync", { token: user.token, data });
      write("ai-hub-synced", chats.map((c) => c.id));
    } catch (err) {
      if (err.status === 401) { user = null; localStorage.removeItem("ai-hub-user"); }
    } finally { syncing = false; }
  }

  // Store-only ZIP writer for generated website files
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = [];
    const crc = (b) => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (c ^ -1) >>> 0; };
    const head = (list) => { const out = []; for (const [v, n] of list) for (let i = 0; i < n; i++) out.push((v >>> (8 * i)) & 255); return new Uint8Array(out); };
    let off = 0;
    for (const [name, text] of files) {
      const n = enc.encode(name), d = enc.encode(text);
      const common = [[20, 2], [0x800, 2], [0, 2], [0, 4], [crc(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
      parts.push(head([[0x04034b50, 4], ...common]), n, d);
      dir.push(head([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [off, 4]]), n);
      off += 30 + n.length + d.length;
    }
    const size = dir.reduce((s, p) => s + p.length, 0);
    return new Blob([...parts, ...dir, head([[0x06054b50, 4], [0, 4], [files.length, 2], [files.length, 2], [size, 4], [off, 4], [0, 2]])], { type: "application/zip" });
  }
  function save(blob, name) {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".asfile [data-dl-code], [data-zip]");
    if (!btn) return;
    e.stopPropagation(); e.preventDefault();
    const block = btn.closest(".asfile");
    if (btn.hasAttribute("data-dl-code")) return save(new Blob([block.querySelector("code").textContent]), block.dataset.name.split("/").pop());
    const msg = block.closest(".msg") || block.parentElement;
    save(zip([...msg.querySelectorAll(".asfile")].map((b) => [b.dataset.name, b.querySelector("code").textContent])), "website.zip");
  }, true);

  window.zipFiles = zip;
  $("#accountBtn")?.addEventListener("click", () => show());
  const ask = () => { if (!user && !document.querySelector("dialog[open]") && !window.AIHubData?.busy() && !$("textarea")?.value) show(); };
  setTimeout(ask, 1500);
  setInterval(ask, 5 * 60000);
  setTimeout(sync, 800);
  setInterval(sync, 30000);
  document.addEventListener("visibilitychange", sync);
})();
