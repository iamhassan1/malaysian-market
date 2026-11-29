// Malaysian Market page for GitHub Pages.
// Imported files stay in this browser. They're treated as untrusted: every value is checked,
// and text is only ever added as text, never as HTML.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const FORMAT = "malaysian-market-research";
  const MAX_FILE = 80 * 1024 * 1024;
  const MAX_CARDS = 3000;
  const MAX_PICTURE = 600000;
  const PAGE = 48;
  const LABELS = {
    top: ["Top pick", "Sales are shown, and it passes the profit target", "top-pick"],
    profit: ["Good profit", "It passes the profit target, but has little or no sales proof", "profit"],
    popular: ["Popular", "50+ sold or recent sales shown, but below the profit target", "popular"],
    test: ["Idea to test", "Little sales proof, and below the profit target or no fair price", ""],
  };

  let cards = [];
  let products = new Map();
  let limit = PAGE;
  const chosen = new Set();
  const filter = { text: "", category: "", label: "", sort: "best", losses: false };
  const loses = (c) => c.profit !== null && c.profit < 0;

  // ---- checking an imported file ----
  const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  const number = (v) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e6 ? v : null);

  function link(value) {
    try {
      const url = new URL(text(value, 2000));
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  function cleanCard(c) {
    if (!c || typeof c !== "object" || !/^[0-9a-f]{12}$/.test(c.id)) return null;
    const name = text(c.simple_name, 80);
    const url = link(c.url);
    if (!name || !url) return null;
    const picture = typeof c.picture === "string" && c.picture.length <= MAX_PICTURE &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(c.picture) ? c.picture : "";
    const range = Array.isArray(c.range) ? c.range.slice(0, 2).map(number) : [];
    return {
      id: c.id, simple_name: name, url, picture,
      title: text(c.title, 300), category: text(c.category, 60) || "Other",
      platform: text(c.platform, 60), summary: text(c.summary, 400),
      tags: Array.isArray(c.tags) ? c.tags.map((t) => text(t, 40)).filter(Boolean).slice(0, 10) : [],
      price: number(c.price), profit: number(c.profit), sold: number(c.sold) || 0,
      range: range.length === 2 && range.every((n) => n !== null) ? range : null,
      recent: c.recent === true, says_3d_printed: c.says_3d_printed === true,
      demand_short: text(c.demand_short, 160),
      label: Object.hasOwn(LABELS, c.label) ? c.label : "test",
      engine: text(c.engine, 30), researched_on: text(c.researched_on, 10),
      reasons: Array.isArray(c.reasons) ? c.reasons.slice(0, 10)
        .filter(Array.isArray).map((r) => [text(r[0], 80), text(r[1], 600)]).filter((r) => r[0] && r[1]) : [],
    };
  }

  function readFile(content) {
    let data;
    try {
      data = JSON.parse(content);
    } catch {
      throw new Error("This file can't be read. Choose the file you exported from the PC app.");
    }
    if (!data || data.format !== FORMAT) {
      throw new Error("This isn't a research file. In the PC app, click Export and use that file.");
    }
    if (!Array.isArray(data.cards) || !Array.isArray(data.products)) {
      throw new Error("This is an older research file. In the PC app, click Export again.");
    }
    if (data.cards.length > MAX_CARDS) throw new Error("This file has too many products.");
    const seen = new Set();
    const good = data.cards.map(cleanCard).filter((c) => c && !seen.has(c.id) && seen.add(c.id));
    if (!good.length) throw new Error("There are no usable products in this file.");
    // Kept only so selected products can be sent back to the PC app, which checks them again.
    const originals = new Map(data.products.filter((p) => p && seen.has(p.id)).map((p) => [p.id, p]));
    return { cards: good, products: originals, skipped: data.cards.length - good.length };
  }

  // ---- saving in this browser ----
  function database() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("malaysian-market", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("files");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function stored(mode, action) {
    const db = await database();
    try {
      return await new Promise((resolve, reject) => {
        const change = db.transaction("files", mode);
        const request = action(change.objectStore("files"));
        change.oncomplete = () => resolve(request.result);
        change.onerror = () => reject(change.error);
        change.onabort = () => reject(change.error);
      });
    } finally {
      db.close();
    }
  }

  function say(message) {
    $("message").textContent = message;
    $("message").hidden = !message;
  }

  function use(result) {
    cards = result.cards;
    products = result.products;
    chosen.clear();
    Object.assign(filter, { text: "", category: "", label: "", sort: "best", losses: false });
    $("search").value = "";
    $("sort").value = "best";
    $("losses").checked = false;
    limit = PAGE;
    const any = cards.length > 0;
    $("start").hidden = any;
    $("tools").hidden = !any;
    $("remove-data").hidden = !any;
    $("import-button").textContent = any ? "Import another file" : "Import research";
    $("intro").textContent = any
      ? "Ideas from Malaysian shops that you could 3D print after each order. Click See why, then tick the ones you like."
      : "Product ideas you could 3D print after each order. Import your research file to see them.";
    drawChips();
    draw();
  }

  async function importFile(file) {
    if (!file) return;
    say("Opening your file…");
    let result;
    let content;
    try {
      if (file.size > MAX_FILE) throw new Error("This file is too large (80 MB maximum).");
      content = await file.text();
      result = readFile(content);
    } catch (error) {
      say(error.message);
      return;
    }
    use(result);
    const skipped = result.skipped ? ` ${result.skipped} didn't pass the checks.` : "";
    try {
      await stored("readwrite", (files) => files.put(content, "research"));
      say(`Imported ${cards.length} product${cards.length === 1 ? "" : "s"}.${skipped} Saved in this browser.`);
    } catch {
      say(`Imported ${cards.length} products.${skipped} This browser couldn't save them, so you'll need to import the file again next time.`);
    }
  }

  // ---- drawing ----
  const el = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined && content !== null) node.textContent = content;
    return node;
  };
  const button = (className, label, action) => {
    const node = el("button", className, label);
    node.type = "button";
    node.onclick = action;
    return node;
  };
  const rm = (n) => "RM" + n.toFixed(2);

  function badge(card, extra = "") {
    const [label, help, style] = LABELS[card.label];
    const node = el("span", `badge ${style} ${extra}`, label);
    node.title = help;
    return node;
  }

  function photo(card, tag = "div") {
    const box = el(tag, "photo");
    const missing = () => {
      const note = el("span", "no-photo");
      note.append(el("b", "", "No picture saved"), el("span", "", "You can see it on the listing"));
      box.replaceChildren(note);
    };
    if (!card.picture) {
      missing();
      return box;
    }
    const img = el("img");
    img.alt = `Similar product: ${card.simple_name}`;
    img.onerror = missing;
    img.src = card.picture;
    box.append(img);
    return box;
  }

  function profitText(card) {
    if (card.profit === null) return "Profit unknown";
    return card.profit < 0 ? `Est. loss ${rm(-card.profit)}` : `Est. profit ${rm(card.profit)}`;
  }

  function tags(card, most) {
    const box = el("div", "tags");
    card.tags.slice(0, most).forEach((t) => box.append(el("span", "tag", t)));
    return box;
  }

  function listingLink(card, label) {
    const node = el("a", "button", label);
    node.href = card.url;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
    return node;
  }

  function drawCard(card) {
    const box = el("article", "card" + (chosen.has(card.id) ? " chosen" : ""));
    const pick = el("label", "choose");
    const tick = el("input");
    tick.type = "checkbox";
    tick.checked = chosen.has(card.id);
    tick.setAttribute("aria-label", `Select ${card.simple_name}`);
    tick.onchange = () => {
      if (tick.checked) chosen.add(card.id);
      else chosen.delete(card.id);
      box.classList.toggle("chosen", tick.checked);
      drawBar();
    };
    pick.append(tick);

    const picture = photo(card, "button");
    picture.type = "button";
    picture.setAttribute("aria-label", `See details for ${card.simple_name}`);
    picture.onclick = () => showDetail(card);

    const line = el("div", "price-line");
    const tone = card.profit === null ? "soft" : card.profit < 0 ? "bad" : "ok";
    line.append(el("span", "price", card.price === null ? "Price not shown" : rm(card.price)),
      el("span", `small ${tone}`, profitText(card)));
    const why = el("div", "why");
    why.append(el("b", "", "Why this product?"),
      el("span", "", `${card.demand_short || "No sales shown"} · ${card.platform}`));
    const actions = el("div", "card-actions");
    actions.append(button("main-button", "See why", () => showDetail(card)), listingLink(card, "Listing"));
    const body = el("div", "card-body");
    body.append(el("h3", "", card.simple_name), line, el("p", "clamp", card.summary), why,
      tags(card, 4), actions);
    box.append(pick, badge(card, "float"), picture, body);
    return box;
  }

  function showDetail(card) {
    const head = el("div", "dialog-head");
    const name = el("div");
    name.append(el("h2", "", card.simple_name), el("p", "soft small", `${card.category} · ${card.platform}`));
    const close = button("close", "×", () => $("detail").close());
    close.setAttribute("aria-label", "Close");
    head.append(name, close);

    const left = el("div");
    left.append(photo(card));
    if (card.picture) left.append(el("p", "soft small", "This is another seller's picture. Use it for ideas only, and don't use it in your listing."));
    const right = el("div");
    const kind = el("div", "row");
    kind.append(badge(card), el("span", "small soft", LABELS[card.label][1]));
    const price = card.range ? `${rm(card.range[0])} to ${rm(card.range[1])}`
      : card.price === null ? "Price not shown" : rm(card.price);
    right.append(kind, el("div", "price", price), el("p", "", card.summary), tags(card, 10),
      listingLink(card, "View original listing"));
    const top = el("div", "detail");
    top.append(left, right);

    const reasons = el("dl", "reasons");
    card.reasons.forEach(([question, answer]) => {
      const item = el("div");
      item.append(el("dt", "", question), el("dd", "", answer));
      reasons.append(item);
    });
    const facts = el("p", "soft small",
      (card.says_3d_printed ? "The listing says it's 3D printed. " : "The listing doesn't say it's 3D printed. ") +
      "Sales and prices come from the listing. The Malaysia reason, ideas and warning are AI suggestions. " +
      `Researched on ${card.researched_on || "an unknown date"} with ${card.engine || "an unknown tool"}.`);
    $("detail-body").replaceChildren(head, top, el("h3", "", "Why was this chosen?"), reasons, facts);
    $("detail").showModal();
  }

  function matches() {
    const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
    const found = cards.filter((c) => {
      if (!filter.losses && loses(c)) return false;
      if (filter.category && c.category !== filter.category) return false;
      if (filter.label && c.label !== filter.label) return false;
      const all = [c.simple_name, c.title, c.summary, c.category, c.platform, ...c.tags].join(" ").toLowerCase();
      return words.every((w) => all.includes(w));
    });
    const last = (v) => (v === null ? -Infinity : v);
    const sorts = {
      profit: (a, b) => last(b.profit) - last(a.profit),
      sold: (a, b) => b.recent - a.recent || b.sold - a.sold,
      low: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
    };
    return sorts[filter.sort] ? found.sort(sorts[filter.sort]) : found;
  }

  function draw() {
    const found = matches();
    $("grid").replaceChildren(...found.slice(0, limit).map(drawCard));
    $("shown").textContent = `${found.length} product${found.length === 1 ? "" : "s"}`;
    $("none").hidden = found.length > 0 || cards.length === 0;
    $("more").hidden = found.length <= limit;
    $("more").textContent = `Show more (${Math.max(0, found.length - limit)} left)`;
    drawBar();
  }

  function drawBar() {
    $("bar").hidden = chosen.size === 0;
    $("chosen-count").textContent = `${chosen.size} selected`;
  }

  function chips(box, options, key) {
    box.replaceChildren(...options.map(([value, label, help]) => {
      const chip = button("chip", label, () => {
        filter[key] = value;
        [...box.children].forEach((b) => b.setAttribute("aria-pressed", String(b === chip)));
        limit = PAGE;
        draw();
      });
      if (help) chip.title = help;
      chip.setAttribute("aria-pressed", String(filter[key] === value));
      return chip;
    }));
  }

  function drawChips() {
    const visible = cards.filter((c) => filter.losses || !loses(c));
    const count = (test) => visible.filter(test).length;
    chips($("labels"), [["", `All (${visible.length})`], ...Object.entries(LABELS)
      .map(([id, l]) => [id, `${l[0]} (${count((c) => c.label === id)})`, l[1]])], "label");
    const names = [...new Set(cards.map((c) => c.category))].sort();
    chips($("categories"), [["", "All types"], ...names
      .map((n) => [n, `${n} (${count((c) => c.category === n)})`])], "category");
    const losing = cards.filter(loses).length;
    $("loss-row").hidden = losing === 0;
    $("loss-text").textContent = `Also show ${losing} likely to lose money`;
  }

  // ---- downloads ----
  function download(name, type, content) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = el("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const selected = () => cards.filter((c) => chosen.has(c.id));

  function sheetCell(value) {
    let cell = value === null ? "" : String(value);
    if (typeof value !== "number" && /^[\s]*[=+\-@\t\r]/.test(cell)) cell = "'" + cell; // never a formula
    return `"${cell.replace(/"/g, '""')}"`;
  }

  function listFile() {
    const rows = selected().map((c) => [c.simple_name, c.category, LABELS[c.label][0], c.price, c.profit,
      c.demand_short || "No sales shown", c.platform, c.summary, c.tags.join(", "),
      c.reasons.map((r) => r.join(" ")).join(" | "), c.url]);
    const head = ["Product", "Type", "Rating", "Price (RM)", "Estimated profit (RM)", "Sales shown",
      "Platform", "Description", "Tags", "Why it was chosen", "Listing"];
    return "﻿" + [head, ...rows].map((r) => r.map(sheetCell).join(",")).join("\r\n");
  }

  function appFile() {
    return JSON.stringify({
      format: FORMAT, version: 1, selected: true, notes: [],
      products: selected().map((c) => products.get(c.id)).filter(Boolean),
    });
  }

  $("download-list").onclick = () => download("my-selected-products.csv", "text/csv", listFile());
  $("download-app").onclick = () => {
    download("selected-for-my-pc-app.json", "application/json", appFile());
    say("Downloaded. In the PC app, open Market, click Import and choose this file. Your products will go into My Products.");
    $("message").scrollIntoView({ block: "center" });
  };

  // ---- controls ----
  $("import-button").onclick = () => $("import-file").click();
  $("import-file").onchange = (e) => {
    importFile(e.target.files[0]);
    e.target.value = "";
  };
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    importFile(e.dataTransfer?.files[0]);
  });
  $("search").oninput = (e) => { filter.text = e.target.value; limit = PAGE; draw(); };
  $("sort").onchange = (e) => { filter.sort = e.target.value; draw(); };
  $("losses").onchange = (e) => {
    filter.losses = e.target.checked;
    if (!filter.losses) cards.filter(loses).forEach((c) => chosen.delete(c.id));
    limit = PAGE;
    drawChips();
    draw();
  };
  $("more").onclick = () => { limit += PAGE; draw(); };
  $("select-all").onclick = () => { matches().forEach((c) => chosen.add(c.id)); draw(); };
  $("clear").onclick = () => { chosen.clear(); draw(); };
  $("remove-data").onclick = async () => {
    if (!window.confirm("Remove the imported products from this browser? Your research file won't be deleted.")) return;
    try {
      await stored("readwrite", (files) => files.delete("research"));
      use({ cards: [], products: new Map() });
      say("Removed from this browser");
    } catch {
      say("The products couldn't be removed. Clear this site's data in your browser settings.");
    }
  };

  (async () => {
    try {
      const content = await stored("readonly", (files) => files.get("research"));
      if (content) use(readFile(content)); // saved files are checked again too
    } catch {
      say("Your saved products couldn't be opened. Please import your research file again.");
    }
  })();
})();
