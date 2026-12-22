const trees = [];
const app = document.getElementById("app");
const bn = n => String(n).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const url = t => `#/tree/${encodeURIComponent(t.id)}`;

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  phone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  fit: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  print: svg('<path d="M7 9V3h10v6M7 18H4V9h16v9h-3M7 14h10v7H7z"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>')
};

/* ---------- ডেটা পড়া ---------- */

const PHONE = /^(ফোন|phone)\s*:\s*/i;
const PHOTO = /^(ছবি|photo)\s*:\s*/i;

function parseTree(text) {
  const roots = [], people = [], stack = [], seen = {};
  const lines = text.split("\n").map(l => l.replace(/\r$/, ""));
  lines.forEach((raw, line) => {
    if (!raw.trim()) return;
    const indent = raw.replace(/\t/g, "  ").match(/^ */)[0].length;
    let [name, ...extra] = raw.split("|").map(s => s.trim().normalize("NFC"));
    let wide = false, female = false, phone = "", photo = "", m;
    const notes = [];
    for (const x of extra) {
      if (PHONE.test(x)) phone = x.replace(PHONE, "");
      else if (PHOTO.test(x)) photo = x.replace(PHOTO, "");
      else if (x) notes.push(x);
    }
    while ((m = name.match(/\s*([*>])$/))) {
      if (m[1] === "*") female = true; else wide = true;
      name = name.slice(0, m.index);
    }
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack.length ? stack[stack.length - 1].person : null;
    // ছবি/ফোন কার, তা চেনার জন্য পূর্বপুরুষসহ নাম
    const path = `${parent ? parent.key : ""}/${name}`;
    seen[path] = (seen[path] || 0) + 1;
    const person = {
      i: people.length, line, key: `${path}#${seen[path]}`, name, notes, female, wide, parent,
      phone, photo, saved: { phone, photo },
      unknown: name === "?", gen: parent ? parent.gen + 1 : 1, children: []
    };
    (parent ? parent.children : roots).push(person);
    people.push(person);
    stack.push({ indent, person });
  });
  return { roots, people, lines };
}

function addTree(info, text) {
  trees.push({ ...info, info, ...parseTree(text) });
}

const label = p => p.unknown ? "নাম অজানা" : p.name;
const generations = t => Math.max(0, ...t.people.map(p => p.gen));
const ancestors = p => p.parent ? [p.parent, ...ancestors(p.parent)] : [];
const named = t => t.people.filter(p => !p.unknown).length;
const initial = p => p.unknown ? "?" : [...new Intl.Segmenter("bn").segment(p.name)][0].segment;
const telHref = s => "tel:" + s.replace(/[০-৯]/g, d => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/[^\d+]/g, "");

/* ---------- এই ডিভাইসে রাখা ছবি ও ফোন ---------- */

const STORE = "rowhadaha-drafts";
let drafts = {};
try { drafts = JSON.parse(localStorage.getItem(STORE)) || {}; } catch {}

function storeDrafts() {
  try { localStorage.setItem(STORE, JSON.stringify(drafts)); return true; }
  catch { return false; }
}

function applyDrafts() {
  for (const t of trees) {
    const d = drafts[t.id];
    if (!d) continue;
    for (const p of t.people) {
      const x = d[p.key];
      if (!x) continue;
      // আপলোড করা ফাইলে তথ্যটি চলে এলে খসড়া মুছে যায়
      if (x.phone === p.saved.phone && x.photo === p.saved.photo) delete d[p.key];
      else Object.assign(p, x);
    }
    if (!Object.keys(d).length) delete drafts[t.id];
  }
  storeDrafts();
}

function fileText(info, body) {
  return `/*
  প্রতি লাইনে একজন; সন্তানের লাইনে ২টি স্পেস বেশি।
  *  = মেয়ে    ?  = নাম অজানা    >  = সন্তানরা পাশাপাশি
  |  এর পরে বাড়তি তথ্য, যেমন  | ফোন: 01XXXXXXXXX  | ছবি: photos/nam.jpg
*/
addTree(${JSON.stringify(info, null, 2)}, \`
${body.replace(/[`\\]/g, "").replace(/\$\{/g, "{").replace(/^\n+/, "").trimEnd()}
\`);
`;
}

function download(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: "text/javascript" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportTree(t) {
  const lines = t.lines.slice();
  for (const p of t.people) {
    const head = lines[p.line].match(/^\s*/)[0] + lines[p.line].split("|")[0].trim();
    lines[p.line] = [head, ...p.notes, p.phone && `ফোন: ${p.phone}`, p.photo && `ছবি: ${p.photo}`]
      .filter(Boolean).join(" | ");
  }
  download(`${t.id}.js`, fileText(t.info, lines.join("\n")));
}

function draftBar() {
  const bar = document.getElementById("drafts");
  const changed = trees.filter(t => drafts[t.id]);
  bar.hidden = !changed.length;
  bar.innerHTML = changed.map(t => `
    <div data-id="${esc(t.id)}">
      <p><b>${bn(Object.keys(drafts[t.id]).length)} জনের নতুন তথ্য শুধু এই ডিভাইসে আছে।</b>
      সবাই দেখতে পাবে যখন ফাইলটি ডাউনলোড করে <code>data</code> ফোল্ডারে আপলোড করবেন।</p>
      <button class="btn primary" data-act="save">${esc(t.id)}.js ডাউনলোড</button>
      <button class="btn" data-act="drop">বাতিল</button>
    </div>`).join("");
  bar.onclick = e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const t = trees.find(x => x.id === btn.parentElement.dataset.id);
    if (btn.dataset.act === "save") exportTree(t);
    else if (confirm("এই ডিভাইসে যোগ করা ছবি ও ফোন নম্বর মুছে ফেলবেন?")) {
      delete drafts[t.id];
      t.people.forEach(p => Object.assign(p, p.saved));
      storeDrafts();
      route();
    }
  };
}

// ছবি ছোট করে (২৪০×২৪০) নেয়, যাতে ফাইল ভারী না হয়
async function shrinkPhoto(file) {
  const img = new Image(), src = URL.createObjectURL(file);
  img.src = src;
  try { await img.decode(); } finally { URL.revokeObjectURL(src); }
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const c = document.createElement("canvas");
  c.width = c.height = 240;
  c.getContext("2d").drawImage(img,
    (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 240, 240);
  return c.toDataURL("image/jpeg", 0.8);
}

/* ---------- গাছ আঁকা ---------- */

function cardHtml(p) {
  const cls = `card g${Math.min(p.gen, 9)}${p.unknown ? " unknown" : ""}${p.photo ? " has-photo" : ""}`;
  return `<button class="${cls}" data-i="${p.i}">
    ${p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : ""}
    <span>
      <b>${esc(label(p))}${p.female ? '<i title="মেয়ে">♀</i>' : ""}${p.phone ? `<em title="ফোন নম্বর আছে">${ICON.phone}</em>` : ""}</b>
      ${p.notes.map(n => `<small>${esc(n)}</small>`).join("")}
    </span>
  </button>`;
}

function nodeHtml(p, list) {
  const kids = p.children.length;
  // প্রথম চার প্রজন্ম পাশাপাশি, বাকিরা নিচে নিচে
  const row = !list && (p.gen <= 4 || p.wide);
  return `<li>
    <div class="node">
      ${cardHtml(p)}
      ${kids ? `<button class="toggle" aria-label="সন্তান দেখান বা লুকান" aria-expanded="true">−</button>` : ""}
    </div>
    ${kids ? `<ul class="${row ? "row" : "col"}">${p.children.map(c => nodeHtml(c, list)).join("")}</ul>` : ""}
  </li>`;
}

const treeHtml = (t, list) =>
  `<ul class="tree ${list ? "col" : "row"}">${t.roots.map(r => nodeHtml(r, list)).join("")}</ul>`;

function legend(t) {
  const names = ["১ম", "২য়", "৩য়", "৪র্থ", "৫ম", "৬ষ্ঠ", "৭ম", "৮ম", "৯ম+"];
  return `<div class="legend"><span>প্রজন্ম</span>${names.slice(0, generations(t))
    .map((n, i) => `<span class="chip g${i + 1}">${n}</span>`).join("")}<span>♀ মেয়ে</span></div>`;
}

function setOpen(li, open) {
  li.classList.toggle("closed", !open);
  const btn = li.querySelector(":scope > .node > .toggle");
  if (btn) { btn.textContent = open ? "−" : "+"; btn.setAttribute("aria-expanded", open); }
}

/* ---------- খোঁজা ---------- */

function search(query, inTrees) {
  const q = query.trim().normalize("NFC");
  if (!q) return "";
  const hits = inTrees.flatMap(t => t.people
    .filter(p => !p.unknown && (p.name.includes(q) || (p.phone && p.phone.includes(q))))
    .map(p => ({ t, p })));
  if (!hits.length) return "<li class='none'>কাউকে পাওয়া যায়নি</li>";
  return hits.slice(0, 40).map(({ t, p }) => `
    <li><a href="${url(t)}/${p.i}">
      ${p.photo ? `<img class="avatar" src="${esc(p.photo)}" alt="">` : `<span class="avatar g${Math.min(p.gen, 9)}">${esc(initial(p))}</span>`}
      <span><b>${esc(p.name)}</b>
      <small>${p.parent ? esc(label(p.parent)) + " এর সন্তান · " : ""}${esc(t.title)}</small></span>
    </a></li>`).join("");
}

const searchBox = text => `
  <div class="find">
    ${ICON.search}
    <input id="q" type="search" placeholder="${text}" autocomplete="off" aria-label="${text}">
    <ul id="results"></ul>
  </div>`;

function wireSearch(inTrees, pick) {
  const q = document.getElementById("q"), results = document.getElementById("results");
  const clear = () => { q.value = ""; results.innerHTML = ""; };
  q.oninput = () => { results.innerHTML = search(q.value, inTrees); };
  q.onkeydown = e => {
    if (e.key === "Enter") results.querySelector("a")?.click();
    if (e.key === "Escape") clear();
  };
  if (pick) results.onclick = e => {
    const a = e.target.closest("a");
    if (!a) return;
    e.preventDefault();
    clear();
    q.blur();
    pick(a.getAttribute("href").split("/").pop());
  };
}

/* ---------- পাতাগুলো ---------- */

function home() {
  const total = trees.reduce((n, t) => n + named(t), 0);
  const most = Math.max(0, ...trees.map(generations));
  app.innerHTML = `
    <section class="hero">
      <p class="eyebrow">রৌহাদহ গ্রাম</p>
      <h1>আমাদের শিকড়, আমাদের পরিচয়</h1>
      <p>গ্রামের পরিবারগুলোর বংশধারা এক জায়গায়। নাম লিখে খুঁজুন, বা একটি বংশ খুলে দেখুন।</p>
      ${searchBox("নাম বা ফোন নম্বর লিখে খুঁজুন…")}
      <dl class="stats">
        <div><dt>বংশ</dt><dd>${bn(trees.length)}</dd></div>
        <div><dt>মানুষ</dt><dd>${bn(total)}</dd></div>
        <div><dt>প্রজন্ম</dt><dd>${bn(most)}</dd></div>
      </dl>
    </section>
    <section class="page">
      <h2>সব বংশতালিকা</h2>
      <div class="cards">${trees.map(t => `
        <a class="tree-card" href="${url(t)}">
          <span class="bar">${Array.from({ length: Math.min(generations(t), 9) }, (_, i) => `<i class="g${i + 1}"></i>`).join("")}</span>
          <h3>${esc(t.title)}</h3>
          <p>${bn(named(t))} জন · ${bn(generations(t))} প্রজন্ম</p>
          <span class="go">বংশ দেখুন ${ICON.arrow}</span>
        </a>`).join("")}
        <a class="tree-card new" href="#/add">
          <span class="plus">+</span>
          <h3>নতুন বংশ যোগ করুন</h3>
          <p>আপনার পরিবারের তালিকা লিখুন</p>
        </a>
      </div>
    </section>`;
  wireSearch(trees);
}

function treePage(t, focus) {
  let list = innerWidth < 700, zoom = 1;
  app.innerHTML = `
    <div class="tree-page">
      <section class="tree-head">
        <div class="title">
          <h1>${esc(t.title)}</h1>
          <p>${bn(named(t))} জন · ${bn(generations(t))} প্রজন্ম</p>
        </div>
        ${searchBox("এই বংশে খুঁজুন…")}
        <div class="seg" role="group" aria-label="দেখার ধরন">
          <button id="chart">চার্ট</button>
          <button id="list">তালিকা</button>
        </div>
        <button id="print" class="btn icon" aria-label="প্রিন্ট" title="প্রিন্ট">${ICON.print}</button>
      </section>
      ${legend(t)}
      <div class="view">
        <div id="canvas"><div id="stage"></div></div>
        <div class="zoom">
          <button id="in" aria-label="বড় করুন">+</button>
          <button id="out" aria-label="ছোট করুন">−</button>
          <button id="fit" aria-label="পুরোটা দেখুন" title="পুরোটা দেখুন">${ICON.fit}</button>
        </div>
      </div>
    </div>
    <aside id="info" hidden></aside>`;

  const $ = id => document.getElementById(id);
  const canvas = $("canvas"), stage = $("stage"), info = $("info");

  // মাঝখানের জায়গা ঠিক রেখে ছোট-বড় করা
  const setZoom = z => {
    const next = Math.min(2, Math.max(0.25, z)), k = next / zoom;
    const x = canvas.scrollLeft + canvas.clientWidth / 2, y = canvas.scrollTop + canvas.clientHeight / 2;
    zoom = next;
    stage.style.zoom = zoom;
    canvas.scrollLeft = x * k - canvas.clientWidth / 2;
    canvas.scrollTop = y * k - canvas.clientHeight / 2;
  };
  const draw = () => {
    stage.innerHTML = treeHtml(t, list);
    $("chart").setAttribute("aria-pressed", !list);
    $("list").setAttribute("aria-pressed", list);
    setZoom(1);
    canvas.scrollTop = 0;
    // চার্টে প্রথম মানুষটি মাঝখানে
    canvas.scrollLeft = 0;
    const first = stage.querySelector(".card");
    if (!list && first) canvas.scrollLeft = first.getBoundingClientRect().left
      + first.offsetWidth / 2 - canvas.getBoundingClientRect().left - canvas.clientWidth / 2;
  };

  const close = () => {
    info.hidden = true;
    stage.querySelectorAll(".selected").forEach(e => e.classList.remove("selected"));
  };

  const panel = (p, editing) => {
    const line = ancestors(p);
    const person = x => `<button class="chip g${Math.min(x.gen, 9)}" data-go="${x.i}">${esc(label(x))}</button>`;
    info.hidden = false;
    info.innerHTML = `
      <button class="btn icon close" aria-label="বন্ধ">${ICON.close}</button>
      <div class="who">
        ${p.photo ? `<img class="avatar big" src="${esc(p.photo)}" alt="${esc(label(p))} এর ছবি">` : `<span class="avatar big g${Math.min(p.gen, 9)}">${esc(initial(p))}</span>`}
        <h2>${esc(label(p))}</h2>
        <p>${bn(p.gen)} নং প্রজন্ম${p.female ? " · মেয়ে" : ""}</p>
      </div>
      ${editing ? `
        <form>
          <label class="btn wide">${ICON.camera} ছবি বাছাই করুন<input id="file" type="file" accept="image/*" hidden></label>
          ${p.photo ? `<button type="button" class="link" data-act="nophoto">ছবি সরান</button>` : ""}
          <label>ফোন নম্বর<input id="phone" type="tel" inputmode="tel" value="${esc(p.phone)}" placeholder="01XXXXXXXXX"></label>
          <p class="hint">আপলোড করলে ছবি ও নম্বর সবাই দেখতে পাবে। যাঁর তথ্য, তাঁর অনুমতি নিন।</p>
          <p class="error" id="error" role="alert"></p>
          <div class="actions"><button class="btn primary">সংরক্ষণ</button><button type="button" class="btn" data-act="cancel">বাতিল</button></div>
        </form>` : `
        <div class="actions">
          ${p.phone ? `<a class="btn primary" href="${esc(telHref(p.phone))}">${ICON.phone} ${esc(p.phone)}</a>` : ""}
          <button class="btn" data-act="edit">${ICON.edit} ${p.photo || p.phone ? "ছবি / ফোন বদলান" : "ছবি / ফোন যোগ করুন"}</button>
        </div>
        ${p.notes.length ? `<ul class="notes">${p.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
        ${line.length ? `<h4>পূর্বপুরুষ</h4><div class="chips">${line.map(person).join("")}</div>` : ""}
        ${p.children.length ? `<h4>সন্তান (${bn(p.children.length)})</h4><div class="chips">${p.children.map(person).join("")}</div>` : ""}`}`;

    info.querySelector(".close").onclick = close;
    info.querySelectorAll("[data-go]").forEach(b => { b.onclick = () => show(t.people[b.dataset.go]); });
    const act = name => info.querySelector(`[data-act="${name}"]`);
    if (!editing) { act("edit").onclick = () => panel(p, true); return; }

    let photo = p.photo;
    const error = $("error");
    const preview = () => {
      const old = info.querySelector(".avatar");
      const el = document.createElement(photo ? "img" : "span");
      el.className = `avatar big g${Math.min(p.gen, 9)}`;
      if (photo) { el.src = photo; el.alt = ""; } else el.textContent = initial(p);
      old.replaceWith(el);
    };
    $("file").onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try { photo = await shrinkPhoto(file); error.textContent = ""; preview(); }
      catch { error.textContent = "ছবিটি খোলা যায়নি। JPG বা PNG ছবি দিন।"; }
    };
    if (act("nophoto")) act("nophoto").onclick = () => { photo = ""; preview(); };
    act("cancel").onclick = () => panel(p);
    info.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const phone = $("phone").value.trim();
      if (phone && !/^[\d০-৯+\-\s()]{6,20}$/.test(phone)) {
        error.textContent = "ফোন নম্বরটি ঠিক করে লিখুন।";
        return;
      }
      const before = { phone: p.phone, photo: p.photo };
      const tree = drafts[t.id] || (drafts[t.id] = {});
      const old = tree[p.key];
      Object.assign(p, { phone, photo });
      if (phone === p.saved.phone && photo === p.saved.photo) delete tree[p.key];
      else tree[p.key] = { phone, photo };
      if (!Object.keys(tree).length) delete drafts[t.id];
      if (!storeDrafts()) {
        Object.assign(p, before);
        if (old) tree[p.key] = old; else delete tree[p.key];
        error.textContent = "এই ডিভাইসে আর জায়গা নেই। আগে ফাইল ডাউনলোড করে আপলোড করুন।";
        return;
      }
      const card = stage.querySelector(`.card[data-i="${p.i}"]`);
      card.outerHTML = cardHtml(p);
      stage.querySelector(`.card[data-i="${p.i}"]`).classList.add("selected");
      draftBar();
      panel(p);
    };
  };

  function show(p) {
    close();
    const card = stage.querySelector(`.card[data-i="${p.i}"]`);
    for (let li = card.closest("li"); li; li = li.parentElement.closest("li")) setOpen(li, true);
    card.classList.add("selected");
    panel(p);
    card.scrollIntoView({ block: "center", inline: "center" });
  }

  stage.onclick = e => {
    const toggle = e.target.closest(".toggle"), card = e.target.closest(".card");
    if (toggle) {
      const li = toggle.closest("li");
      setOpen(li, li.classList.contains("closed"));
    } else if (card) show(t.people[card.dataset.i]);
  };
  $("chart").onclick = () => { list = false; close(); draw(); };
  $("list").onclick = () => { list = true; close(); draw(); };
  $("in").onclick = () => setZoom(zoom * 1.2);
  $("out").onclick = () => setZoom(zoom / 1.2);
  $("fit").onclick = () => {
    setZoom(1);
    setZoom(Math.min(1, canvas.clientWidth / canvas.scrollWidth));
  };
  $("print").onclick = () => print();
  wireSearch([t], i => show(t.people[i]));

  // মাউস দিয়ে টেনে সরানো
  let drag = null;
  canvas.onpointerdown = e => {
    if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("button")) return;
    drag = { x: e.clientX + canvas.scrollLeft, y: e.clientY + canvas.scrollTop };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    canvas.scrollLeft = drag.x - e.clientX;
    canvas.scrollTop = drag.y - e.clientY;
  };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  // দুই আঙুলে ছোট-বড়
  let pinch = null;
  const gap = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  canvas.addEventListener("touchstart", e => { if (e.touches.length === 2) pinch = { d: gap(e), zoom }; }, { passive: true });
  canvas.addEventListener("touchmove", e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    setZoom(pinch.zoom * gap(e) / pinch.d);
  }, { passive: false });
  canvas.addEventListener("touchend", () => { pinch = null; });
  canvas.addEventListener("wheel", e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  }, { passive: false });
  onkeydown = e => { if (e.key === "Escape") close(); };

  // প্রিন্টে পুরো চার্ট এক পাতায় (A4 আড়াআড়ি)
  onbeforeprint = () => {
    const before = zoom;
    stage.style.zoom = 1;
    stage.style.zoom = Math.min(1, 1040 / stage.offsetWidth, 600 / stage.offsetHeight);
    onafterprint = () => { stage.style.zoom = before; };
  };

  draw();
  if (t.people[focus]) show(t.people[focus]);
}

function addPage() {
  const sample = "দাদার নাম | স্ত্রী: নাম\n  বড় ছেলে | ফোন: 01XXXXXXXXX\n    নাতি\n    নাতনি *\n  মেয়ে *\n";
  app.innerHTML = `
    <section class="page add">
      <h1>নতুন বংশ যোগ করুন</h1>
      <p class="lead">প্রতি লাইনে একজন। সন্তানের লাইনে ২টি স্পেস বেশি দিন।</p>
      <div class="rules">
        <span><code>*</code> মেয়ে</span><span><code>?</code> নাম অজানা</span><span><code>|</code> বাড়তি তথ্য</span><span><code>| ফোন:</code> নম্বর</span>
      </div>
      <div class="split">
        <div class="box">
          <label>বংশের নাম<input id="title" value="… এর বংশতালিকা"></label>
          <label>ইংরেজিতে ছোট নাম (ফাইলের নাম)<input id="slug" value="new-family"></label>
          <label>তালিকা<textarea id="text" rows="14" spellcheck="false"></textarea></label>
          <button class="btn primary wide" id="save">ফাইল ডাউনলোড করুন</button>
          <p id="next" class="hint"></p>
        </div>
        <div class="box preview"><h4>প্রিভিউ</h4><div id="canvas"><div id="stage"></div></div></div>
      </div>
    </section>`;
  const $ = id => document.getElementById(id);
  const text = $("text");
  text.value = sample;
  const preview = () => { $("stage").innerHTML = treeHtml(parseTree(text.value), true); };
  text.oninput = preview;
  // Tab চাপলে দুটি স্পেস
  text.onkeydown = e => {
    if (e.key !== "Tab" || e.shiftKey) return;
    e.preventDefault();
    text.setRangeText("  ", text.selectionStart, text.selectionEnd, "end");
    preview();
  };
  $("save").onclick = () => {
    const id = $("slug").value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "new-family";
    download(`${id}.js`, fileText({ id, title: $("title").value.trim() }, text.value));
    $("next").innerHTML = `এবার <code>${id}.js</code> ফাইলটি <code>data</code> ফোল্ডারে রাখুন, আর <code>index.html</code> এ এই লাইনটি যোগ করুন:<br><code>&lt;script src="data/${id}.js"&gt;&lt;/script&gt;</code>`;
  };
  preview();
}

function route() {
  const [, page, id, person] = location.hash.split("/");
  const tree = trees.find(t => t.id === decodeURIComponent(id || ""));
  window.scrollTo(0, 0);
  onbeforeprint = onafterprint = onkeydown = null;
  draftBar();
  if (page === "tree" && tree) treePage(tree, person);
  else if (page === "add") addPage();
  else home();
  document.querySelectorAll("nav a").forEach(a =>
    a.toggleAttribute("aria-current", a.hash === (page === "add" ? "#/add" : "#/")));
}

function start() {
  applyDrafts();
  window.onhashchange = route;
  route();
}
