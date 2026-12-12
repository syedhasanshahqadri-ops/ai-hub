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
  const btn = (a, label) => `<button class="btn" type="button" data-a="${a}">${label}</button>`;
  const field = (id, label) => `<input type="password" id="${id}" placeholder="${label}" autocomplete="off">`;
  const eye = '<label class="acct-eye"><input type="checkbox" data-eye> Show password</label>';
  const mail = '<input type="email" placeholder="Email" autocomplete="email">';
  let view = "signin";
  function show(v) {
    view = v || (user ? "account" : "signin");
    const two = field("p1", view === "signup" ? "Write your password (8 or more)" : "New password") + field("p2", "Write the password again") + eye;
    dlg.innerHTML = {
      signin: "<h3>Sign in</h3><p>Get your chats on any device.</p>" + mail + field("p1", "Password") + eye + btn("signin", "Sign in") + btn("signup", "Create account") + btn("close", "Not now"),
      signup: "<h3>Create account</h3><p>Choose a password you can remember.</p>" + mail + two + btn("register", "Sign up") + btn("back", "I have an account") + btn("close", "Not now"),
      change: "<h3>Change password</h3>" + two + btn("save", "Save password") + btn("close", "Cancel"),
      account: "<h3>Your account</h3><p></p>" + btn("change", "Change password") + btn("out", "Sign out") + btn("close", "Close")
    }[view] + '<small role="status"></small>';
    if (view === "account") dlg.querySelector("p").textContent = "Signed in as " + user.email;
    if (!dlg.open) dlg.showModal();
  }
  const note = (t) => { const s = dlg.querySelector("small"); if (s) s.textContent = t; };
  async function derive(email, pass) {
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("aihub:" + email), iterations: 200000 }, base, 256);
    return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  function signedIn(email, token) { user = { email, token }; write("ai-hub-user", user); }
  dlg.addEventListener("change", (e) => {
    if (e.target.matches("[data-eye]")) dlg.querySelectorAll("#p1, #p2").forEach((i) => (i.type = e.target.checked ? "text" : "password"));
  });
  dlg.addEventListener("click", async (e) => {
    const a = e.target.dataset.a;
    if (!a) return;
    if (a === "close") return dlg.close();
    if (a === "back") return show("signin");
    if (["signup", "change"].includes(a)) return show(a);
    if (a === "out") {
      await sync();
      user = null; pulled = false;
      localStorage.removeItem("ai-hub-user"); localStorage.removeItem("ai-hub-synced");
      window.AIHubData.set([]);
      return dlg.close();
    }
    const email = view === "change" ? user.email : dlg.querySelector("[type=email]").value.trim().toLowerCase();
    const p1 = dlg.querySelector("#p1").value, p2 = dlg.querySelector("#p2");
    if (!/^\S+@\S+\.\S+$/.test(email) || p1.length < 8) return note("Enter a valid email and a password of 8 or more characters.");
    if (p2 && p2.value !== p1) return note("The two passwords do not match.");
    note("Please wait");
    try {
      const key = await derive(email, p1);
      if (a === "save") {
        signedIn(email, (await post("/auth", { action: "password", token: user.token, key })).token);
        show("account"); note("Password changed. Other devices must sign in again.");
      } else {
        signedIn(email, (await post("/auth", { action: a === "register" ? "signup" : "signin", email, key })).token);
        dlg.close();
      }
      sync();
    } catch (err) { note(err.message); }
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

  // Canvas image editor: applies the operations the Worker derives from the user's instruction
  window.AIHubImageEdit = { apply(img, ops) {
    let cv = document.createElement("canvas"); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    cv.getContext("2d").drawImage(img, 0, 0);
    let mime = "image/png", q = 0.92;
    const num = (v, d, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+v) && v !== "" && v != null ? +v : d));
    const col = (v, d) => (/^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(v) ? v : d);
    const draw = (w, h, fn) => { const n = document.createElement("canvas"); n.width = Math.max(1, Math.round(w)); n.height = Math.max(1, Math.round(h)); fn(n.getContext("2d"), n); cv = n; };
    const FILT = { grayscale: () => "grayscale(1)", sepia: () => "sepia(1)", invert: () => "invert(1)", blur: (v) => `blur(${num(v, 4, 0, 40)}px)`, brightness: (v) => `brightness(${num(v, 1.3, 0, 4)})`, contrast: (v) => `contrast(${num(v, 1.3, 0, 4)})`, saturate: (v) => `saturate(${num(v, 1.5, 0, 6)})`, hue: (v) => `hue-rotate(${num(v, 90, 0, 360)}deg)` };
    for (const o of ops) {
      const W = cv.width, H = cv.height, s = cv;
      if (o.op === "resize") {
        let w = o.scale ? W * num(o.scale, 1, 0.05, 8) : num(o.width, 0, 0, 6000), h = o.scale ? H * num(o.scale, 1, 0.05, 8) : num(o.height, 0, 0, 6000);
        if (!w && !h) continue;
        if (!w) w = (h * W) / H;
        if (!h) h = (w * H) / W;
        draw(w, h, (c) => c.drawImage(s, 0, 0, w, h));
      } else if (o.op === "crop") {
        const x = num(o.x, 0, 0, 0.95) * W, y = num(o.y, 0, 0, 0.95) * H, w = num(o.w, 1, 0.05, 1) * W, h = num(o.h, 1, 0.05, 1) * H;
        draw(w, h, (c) => c.drawImage(s, x, y, w, h, 0, 0, w, h));
      } else if (o.op === "rotate") {
        const a = (num(o.deg, 0, -360, 360) * Math.PI) / 180, sn = Math.abs(Math.sin(a)), cs = Math.abs(Math.cos(a));
        draw(W * cs + H * sn, W * sn + H * cs, (c, n) => { c.translate(n.width / 2, n.height / 2); c.rotate(a); c.drawImage(s, -W / 2, -H / 2); });
      } else if (o.op === "flip") {
        draw(W, H, (c) => { if (o.axis === "v") { c.translate(0, H); c.scale(1, -1); } else { c.translate(W, 0); c.scale(-1, 1); } c.drawImage(s, 0, 0); });
      } else if (o.op === "filter" && FILT[o.name]) {
        draw(W, H, (c) => { c.filter = FILT[o.name](o.value); c.drawImage(s, 0, 0); });
      } else if (o.op === "text") {
        draw(W, H, (c) => {
          const z = num(o.size, 0.06, 0.01, 0.5) * H, x = num(o.x, 0.5, 0, 1) * W, y = num(o.y, 0.9, 0, 1) * H, t = String(o.text || "").slice(0, 200);
          c.drawImage(s, 0, 0); c.font = "700 " + z + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
          c.lineWidth = z / 8; c.strokeStyle = "rgba(0,0,0,.65)"; c.fillStyle = col(o.color, "#ffffff"); c.strokeText(t, x, y); c.fillText(t, x, y);
        });
      } else if (o.op === "border") {
        const p = num(o.px, 12, 1, 200);
        draw(W + 2 * p, H + 2 * p, (c) => { c.fillStyle = col(o.color, "#ffffff"); c.fillRect(0, 0, W + 2 * p, H + 2 * p); c.drawImage(s, p, p); });
      } else if (o.op === "round") {
        const r = num(o.radius, 0.1, 0, 0.5) * Math.min(W, H);
        draw(W, H, (c) => { c.beginPath(); c.roundRect(0, 0, W, H, r); c.clip(); c.drawImage(s, 0, 0); }); mime = "image/png";
      } else if (o.op === "format") {
        mime = { png: "image/png", jpeg: "image/jpeg", jpg: "image/jpeg", webp: "image/webp" }[o.type] || mime; q = num(o.quality, 0.9, 0.1, 1);
      }
    }
    return cv.toDataURL(mime, q);
  } };

  window.zipFiles = zip;
  $("#accountBtn")?.addEventListener("click", () => show());
  window.AIHubAccount = show;
  const ask = () => { if (!user && !document.querySelector("dialog[open]") && !window.AIHubData?.busy() && !$("textarea")?.value) show(); };
  setTimeout(ask, 1500);
  setInterval(ask, 5 * 60000);
  setTimeout(sync, 800);
  setInterval(sync, 30000);
  document.addEventListener("visibilitychange", sync);
})();
