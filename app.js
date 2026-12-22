const app = document.getElementById("app");
const bn = n => String(n).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const canEdit = t => store.isAdmin && !t.seed;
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

/* ---------- বংশের তথ্য ---------- */

const seeds = [];
let trees = [], offline = false;

const newId = () => Math.random().toString(36).slice(2, 10);

// লেখা তালিকা থেকে ডাটাবেসে রাখার মতো রূপ
function toRecords(text) {
  const { people } = parseTree(text), ids = people.map(newId);
  return {
    records: people.map((p, i) => ({
      id: ids[i], p: p.parent ? ids[p.parent.i] : "", n: p.name, f: p.female, w: p.wide, notes: p.notes
    })),
    phones: people.flatMap((p, i) => p.phone ? [[ids[i], p.phone]] : []),
    photos: people.flatMap((p, i) => p.photo ? [[ids[i], p.photo]] : [])
  };
}

// ডাটাবেসের তালিকা থেকে গাছ
function build(data, old) {
  const byId = {}, roots = [], people = [];
  for (const r of data.people) byId[r.id] = {
    id: r.id, name: r.n, female: r.f, wide: r.w, notes: r.notes || [], unknown: r.n === "?", children: [],
    phone: old?.phones[r.id] || "", photo: old?.photos[r.id] || "", parentId: r.p
  };
  for (const r of data.people) {
    const p = byId[r.id];
    p.parent = byId[r.p] || null;
    (p.parent ? p.parent.children : roots).push(p);
  }
  const walk = (p, gen) => {
    p.gen = gen;
    p.i = people.length;
    people.push(p);
    p.children.forEach(c => walk(c, gen + 1));
  };
  roots.forEach(r => walk(r, 1));
  return {
    id: data.id, title: data.title, updated: data.updated || "", seed: data.seed,
    records: data.people, roots, people,
    photos: old?.photos || {}, phones: old?.phones || {}
  };
}

function addTree(info, text) {
  seeds.push({ ...info, seed: true, people: toRecords(text).records, text });
}

async function loadExtras(t) {
  if (t.seed) return;
  const jobs = [];
  if (!t.gotPhotos) jobs.push(store.photos(t.id).then(x => { Object.assign(t.photos, x); t.gotPhotos = true; }));
  if (store.isAdmin && !t.gotPhones) jobs.push(store.phones(t.id).then(x => { Object.assign(t.phones, x); t.gotPhones = true; }));
  await Promise.all(jobs);
  for (const p of t.people) {
    p.photo = t.photos[p.id] || "";
    p.phone = store.isAdmin ? t.phones[p.id] || "" : "";
  }
}

const label = p => p.unknown ? "নাম অজানা" : p.name;
const generations = t => Math.max(0, ...t.people.map(p => p.gen));
const ancestors = p => p.parent ? [p.parent, ...ancestors(p.parent)] : [];
const named = t => t.people.filter(p => !p.unknown).length;
const initial = p => p.unknown ? "?" : [...new Intl.Segmenter("bn").segment(p.name)][0].segment;
const telHref = s => "tel:" + s.replace(/[০-৯]/g, d => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/[^\d+]/g, "");

/* ---------- ছবি ---------- */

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
    <li><a href="${url(t)}/${p.id}">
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
    ${offline ? `<p class="notice">ডাটাবেসের সাথে সংযোগ হয়নি। আগে থেকে রাখা তালিকা দেখানো হচ্ছে।</p>` : ""}
    <section class="hero">
      <p class="eyebrow">রৌহাদহ গ্রাম</p>
      <h1>আমাদের শিকড়, আমাদের পরিচয়</h1>
      <p>গ্রামের পরিবারগুলোর বংশধারা এক জায়গায়। নাম লিখে খুঁজুন, বা একটি বংশ খুলে দেখুন।</p>
      ${searchBox("নাম লিখে খুঁজুন…")}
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
        ${store.isAdmin ? `<a class="tree-card new" href="#/add">
          <span class="plus">+</span>
          <h3>নতুন বংশ যোগ করুন</h3>
          <p>পরিবারের তালিকা লিখুন</p>
        </a>` : ""}
      </div>
    </section>`;
  wireSearch(trees);
}

function treePage(t, focusId, keep) {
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
        ${canEdit(t) ? `<button id="manage" class="btn icon" aria-label="বংশ সম্পাদনা" title="বংশ সম্পাদনা">${ICON.edit}</button>` : ""}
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

  const sheet = html => {
    info.hidden = false;
    info.innerHTML = `<button class="btn icon close" aria-label="বন্ধ">${ICON.close}</button>${html}`;
    info.querySelector(".close").onclick = close;
  };
  const act = name => info.querySelector(`[data-act="${name}"]`);

  // ডাটাবেসে লিখে পাতা নতুন করে আঁকে
  const save = async (work, focusId) => {
    const buttons = info.querySelectorAll("button");
    buttons.forEach(b => { b.disabled = true; });
    try {
      await work();
    } catch (err) {
      console.error(err);
      const box = $("error");
      if (box) box.textContent = "সংরক্ষণ হয়নি। ইন্টারনেট ও অ্যাডমিন লগইন দেখে আবার চেষ্টা করুন।";
      buttons.forEach(b => { b.disabled = false; });
      return;
    }
    const fresh = trees.find(x => x.id === t.id);
    if (!fresh) { location.hash = "#/"; return; }
    const keep = { zoom, x: canvas.scrollLeft, y: canvas.scrollTop };
    treePage(fresh, focusId, keep);
  };

  const rebuild = data => {
    const next = build({ ...data, id: t.id }, t);
    next.gotPhotos = t.gotPhotos;
    next.gotPhones = t.gotPhones;
    for (const p of next.people) { p.photo = next.photos[p.id] || ""; p.phone = next.phones[p.id] || ""; }
    trees[trees.findIndex(x => x.id === t.id)] = next;
  };
  const today = () => new Date().toLocaleDateString("bn-BD", { month: "long", year: "numeric" });
  const change = async fn => rebuild(await store.updateTree(t.id, d => { fn(d); d.updated = today(); }));

  const panel = p => {
    const person = x => `<button class="chip g${Math.min(x.gen, 9)}" data-go="${x.i}">${esc(label(x))}</button>`;
    const line = ancestors(p);
    sheet(`
      <div class="who">
        ${p.photo ? `<img class="avatar big" src="${esc(p.photo)}" alt="${esc(label(p))} এর ছবি">` : `<span class="avatar big g${Math.min(p.gen, 9)}">${esc(initial(p))}</span>`}
        <h2>${esc(label(p))}</h2>
        <p>${bn(p.gen)} নং প্রজন্ম${p.female ? " · মেয়ে" : ""}</p>
      </div>
      <div class="actions">
        ${p.phone ? `<a class="btn primary" href="${esc(telHref(p.phone))}">${ICON.phone} ${esc(p.phone)}</a>` : ""}
        ${canEdit(t) ? `<button class="btn" data-act="edit">${ICON.edit} সম্পাদনা</button>
          <button class="btn" data-act="child">+ সন্তান যোগ</button>` : ""}
      </div>
      ${p.notes.length ? `<ul class="notes">${p.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      ${line.length ? `<h4>পূর্বপুরুষ</h4><div class="chips">${line.map(person).join("")}</div>` : ""}
      ${p.children.length ? `<h4>সন্তান (${bn(p.children.length)})</h4><div class="chips">${p.children.map(person).join("")}</div>` : ""}`);
    info.querySelectorAll("[data-go]").forEach(b => { b.onclick = () => show(t.people[b.dataset.go]); });
    if (!canEdit(t)) return;
    act("edit").onclick = () => form(p);
    act("child").onclick = () => form(null, p);
  };

  // p থাকলে সম্পাদনা, না থাকলে parent এর নতুন সন্তান
  const form = (p, parent) => {
    const gen = Math.min(p ? p.gen : parent.gen + 1, 9);
    let photo = p?.photo || "";
    const face = () => photo ? `<img class="avatar big" src="${esc(photo)}" alt="">`
      : `<span class="avatar big g${gen}">${esc(p ? initial(p) : "+")}</span>`;
    sheet(`
      <div class="who">${face()}<h2>${p ? "সম্পাদনা" : `${esc(label(parent))} এর নতুন সন্তান`}</h2></div>
      <form>
        <label>নাম<input id="name" value="${esc(p && !p.unknown ? p.name : "")}" placeholder="নাম অজানা হলে ফাঁকা রাখুন" autocomplete="off"></label>
        <label class="check"><input id="female" type="checkbox"${p?.female ? " checked" : ""}> মেয়ে</label>
        <label class="check"><input id="wide" type="checkbox"${p?.wide ? " checked" : ""}> চার্টে সন্তানদের পাশাপাশি দেখান</label>
        <label>বাড়তি তথ্য (প্রতি লাইনে একটি)<textarea id="notes" rows="3">${esc((p?.notes || []).join("\n"))}</textarea></label>
        <label>ফোন নম্বর (শুধু অ্যাডমিন দেখবেন)<input id="phone" type="tel" inputmode="tel" value="${esc(p?.phone || "")}"></label>
        <label class="btn wide">${ICON.camera} ছবি বাছাই করুন<input id="file" type="file" accept="image/*" hidden></label>
        <button type="button" class="link" data-act="nophoto">ছবি সরান</button>
        <p class="hint">ছবি সবাই দেখতে পাবে। যাঁর ছবি, তাঁর অনুমতি নিন।</p>
        <p class="error" id="error" role="alert"></p>
        <div class="actions">
          <button class="btn primary">সংরক্ষণ</button>
          <button type="button" class="btn" data-act="cancel">বাতিল</button>
          ${p ? `<button type="button" class="btn danger" data-act="delete">মুছে ফেলুন</button>` : ""}
        </div>
      </form>`);
    const error = $("error");
    const preview = () => { info.querySelector(".who .avatar").outerHTML = face(); };
    $("file").onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try { photo = await shrinkPhoto(file); error.textContent = ""; preview(); }
      catch { error.textContent = "ছবিটি খোলা যায়নি। JPG বা PNG ছবি দিন।"; }
    };
    act("nophoto").onclick = () => { photo = ""; preview(); };
    act("cancel").onclick = () => panel(p || parent);
    if (p) act("delete").onclick = () => {
      const ids = [];
      const collect = x => { ids.push(x.id); x.children.forEach(collect); };
      collect(p);
      if (ids.length === t.people.length) { error.textContent = "পুরো বংশ মুছতে উপরের বংশ সম্পাদনা বোতাম ব্যবহার করুন।"; return; }
      if (!confirm(`${label(p)}${ids.length > 1 ? ` এবং বংশের আরও ${bn(ids.length - 1)} জন` : ""} মুছে যাবে। ফেরানো যাবে না। মুছবেন?`)) return;
      save(async () => {
        await change(d => {
          // অন্য ডিভাইসে পরে যোগ হওয়া বংশধরও সাথে যাবে
          const gone = new Set([p.id]);
          for (let more = true; more;) {
            more = false;
            for (const r of d.people) if (!gone.has(r.id) && gone.has(r.p)) { gone.add(r.id); more = true; }
          }
          d.people = d.people.filter(r => !gone.has(r.id));
        });
        await store.removePeople(t.id, ids);
      });
    };
    info.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const phone = $("phone").value.trim();
      if (phone && !/^[\d০-৯+\-\s()]{6,20}$/.test(phone)) { error.textContent = "ফোন নম্বরটি ঠিক করে লিখুন।"; return; }
      const id = p ? p.id : newId();
      const record = {
        id, p: p ? p.parentId : parent.id,
        n: $("name").value.trim().normalize("NFC") || "?",
        f: $("female").checked, w: $("wide").checked,
        notes: $("notes").value.split("\n").map(s => s.trim()).filter(Boolean)
      };
      save(async () => {
        if (photo !== (p?.photo || "")) { await store.setExtra(t.id, "photos", id, photo); t.photos[id] = photo; }
        if (phone !== (p?.phone || "")) { await store.setExtra(t.id, "phones", id, phone); t.phones[id] = phone; }
        await change(d => {
          const at = d.people.findIndex(r => r.id === id);
          if (at >= 0) d.people[at] = record;
          else if (p || !d.people.some(r => r.id === record.p)) throw new Error("missing");
          else d.people.push(record);
        });
      }, id);
    };
  };

  const manage = () => {
    close();
    sheet(`
      <div class="who"><h2>বংশ সম্পাদনা</h2></div>
      <form>
        <label>বংশের নাম<input id="name" value="${esc(t.title)}" required></label>
        <p class="error" id="error" role="alert"></p>
        <div class="actions">
          <button class="btn primary">সংরক্ষণ</button>
          <button type="button" class="btn danger" data-act="delete">পুরো বংশ মুছুন</button>
        </div>
      </form>`);
    info.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const title = $("name").value.trim();
      if (title) save(() => change(d => { d.title = title; }));
    };
    act("delete").onclick = () => {
      if (!confirm(`"${t.title}" এর ${bn(t.people.length)} জনের সব তথ্য মুছে যাবে। ফেরানো যাবে না। মুছবেন?`)) return;
      save(async () => {
        await store.removeTree(t.id);
        trees = trees.filter(x => x.id !== t.id);
      });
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
  wireSearch([t], id => show(t.people.find(p => p.id === id)));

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

  if (canEdit(t)) $("manage").onclick = manage;
  draw();
  if (keep) {
    setZoom(keep.zoom);
    canvas.scrollLeft = keep.x;
    canvas.scrollTop = keep.y;
  }
  const focus = t.people.find(p => p.id === focusId);
  if (focus) show(focus);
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
          <label>ইংরেজিতে ছোট নাম (ঠিকানার জন্য)<input id="slug" value="new-family"></label>
          <label>তালিকা<textarea id="text" rows="14" spellcheck="false"></textarea></label>
          <button class="btn primary wide" id="save">বংশ সংরক্ষণ করুন</button>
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
  $("save").onclick = async () => {
    const note = $("next"), button = $("save");
    const id = $("slug").value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    const title = $("title").value.trim();
    const { records, phones, photos } = toRecords(text.value);
    if (!id || !title || !records.length) { note.textContent = "বংশের নাম, ইংরেজি ছোট নাম ও তালিকা দিন।"; return; }
    button.disabled = true;
    note.textContent = "সংরক্ষণ হচ্ছে…";
    try {
      await store.createTree(id, { title, updated: "", people: records });
      for (const [pid, v] of phones) await store.setExtra(id, "phones", pid, v);
      for (const [pid, v] of photos) await store.setExtra(id, "photos", pid, v);
      await loadTrees();
      location.hash = `#/tree/${id}`;
    } catch (err) {
      console.error(err);
      note.textContent = err.message === "exists" ? "এই ইংরেজি নামে আগেই একটি বংশ আছে। অন্য নাম দিন।" : "সংরক্ষণ হয়নি। ইন্টারনেট ও লগইন দেখে আবার চেষ্টা করুন।";
      button.disabled = false;
    }
  };
  preview();
}

function adminPage() {
  const waiting = seeds.filter(x => !trees.some(t => t.id === x.id && !t.seed));
  app.innerHTML = `
    <section class="page narrow">
      <div class="box">
        <h1>অ্যাডমিন</h1>
        ${store.isAdmin ? `
          <p>আপনি লগইন করা আছেন। বংশ খুলে যে কারও উপর চাপ দিয়ে সম্পাদনা করুন।</p>
          ${waiting.length && !offline ? waiting.map(x => `<button class="btn primary wide" data-seed="${esc(x.id)}">"${esc(x.title)}" ডাটাবেসে তুলুন</button>`).join("") : ""}
          ${offline ? `<p class="error">ডাটাবেস পড়া যাচ্ছে না। Firestore এর নিয়ম (rules) প্রকাশ করা হয়েছে কিনা দেখুন।</p>` : ""}
          <p class="error" id="error" role="alert"></p>
          <a class="btn wide" href="#/add">নতুন বংশ যোগ করুন</a>
          <button class="btn wide" id="logout">লগআউট</button>` : `
          <form>
            <label>ইমেইল<input id="email" type="email" autocomplete="username" required></label>
            <label>পাসওয়ার্ড<input id="password" type="password" autocomplete="current-password" required></label>
            <p class="error" id="error" role="alert"></p>
            <button class="btn primary wide">লগইন</button>
          </form>`}
      </div>
    </section>`;
  const $ = id => document.getElementById(id);
  if (!store.isAdmin) {
    app.querySelector("form").onsubmit = async e => {
      e.preventDefault();
      $("error").textContent = "";
      try {
        await store.login($("email").value.trim(), $("password").value);
        await loadTrees();
        route();
      } catch (err) {
        console.error(err);
        $("error").textContent = err.message === "not-admin" ? "এই অ্যাকাউন্টটি অ্যাডমিন নয়।" : "লগইন হয়নি। ইমেইল, পাসওয়ার্ড ও ইন্টারনেট দেখুন।";
      }
    };
    return;
  }
  $("logout").onclick = async () => { await store.logout(); await loadTrees(); route(); };
  app.querySelectorAll("[data-seed]").forEach(button => {
    button.onclick = async () => {
      const x = seeds.find(y => y.id === button.dataset.seed);
      button.disabled = true;
      try {
        await store.createTree(x.id, { title: x.title, updated: x.updated || "", people: x.people });
        await loadTrees();
        location.hash = `#/tree/${x.id}`;
      } catch (err) {
        console.error(err);
        $("error").textContent = "তোলা যায়নি। Firestore এর নিয়ম (rules) প্রকাশ করা হয়েছে কিনা দেখুন।";
        button.disabled = false;
      }
    };
  });
}

// ডাটাবেস থেকে আনে; না পারলে বা ফাঁকা হলে আগে থেকে রাখা তালিকা
async function loadTrees() {
  let rows = [];
  offline = false;
  try { rows = await store.listTrees(); }
  catch (err) { console.error(err); offline = true; }
  trees = (rows.length ? rows : seeds).map(x => build(x));
}

async function route() {
  const [, page, id, person] = location.hash.split("/");
  const tree = trees.find(t => t.id === decodeURIComponent(id || ""));
  window.scrollTo(0, 0);
  onbeforeprint = onafterprint = onkeydown = null;
  document.querySelectorAll("nav a").forEach(a => {
    if (a.hash === "#/add") a.hidden = !store.isAdmin;
    a.toggleAttribute("aria-current", a.hash === (["add", "admin"].includes(page) ? `#/${page}` : "#/"));
  });
  if (page === "tree" && tree) {
    try { await loadExtras(tree); } catch (err) { console.error(err); }
    // লোড হতে হতে অন্য পাতায় চলে গেলে আর আঁকবে না
    if (location.hash.split("/")[2] === id) treePage(tree, person);
  }
  else if (page === "add" && store.isAdmin) addPage();
  else if (page === "admin" || page === "add") adminPage();
  else home();
}

async function start() {
  app.innerHTML = `<p class="loading">লোড হচ্ছে…</p>`;
  try {
    await store.init(async () => { await loadTrees(); route(); });
    await loadTrees();
  } catch (err) {
    console.error(err);
    offline = true;
    trees = seeds.map(x => build(x));
  }
  window.onhashchange = route;
  route();
}
