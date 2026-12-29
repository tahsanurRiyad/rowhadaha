const app = document.getElementById("app");
const bn = n => lang === "en" ? String(n) : String(n).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);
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
const NAME_EN = /^(ইংরেজি|en)\s*:\s*/i;

function parseTree(text) {
  const roots = [], people = [], stack = [], seen = {};
  const lines = text.split("\n").map(l => l.replace(/\r$/, ""));
  lines.forEach((raw, line) => {
    if (!raw.trim()) return;
    const indent = raw.replace(/\t/g, "  ").match(/^ */)[0].length;
    let [name, ...extra] = raw.split("|").map(s => s.trim().normalize("NFC"));
    let wide = false, female = false, phone = "", photo = "", nameEn = "", m;
    const notes = [];
    for (const x of extra) {
      if (PHONE.test(x)) phone = x.replace(PHONE, "");
      else if (PHOTO.test(x)) photo = x.replace(PHOTO, "");
      else if (NAME_EN.test(x)) nameEn = x.replace(NAME_EN, "");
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
      i: people.length, line, key: `${path}#${seen[path]}`, name, nameEn, notes, female, wide, parent,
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
      id: ids[i], p: p.parent ? ids[p.parent.i] : "", n: p.name, e: p.nameEn, f: p.female, w: p.wide, notes: p.notes
    })),
    phones: people.flatMap((p, i) => p.phone ? [[ids[i], p.phone]] : []),
    photos: people.flatMap((p, i) => p.photo ? [[ids[i], p.photo]] : [])
  };
}

const SPOUSE = /^(স্ত্রী|স্বামী|wife|husband|spouse)\s*:\s*/i;

// আগের তথ্যে স্ত্রী/স্বামী "বাড়তি তথ্য" এ লেখা থাকলে সেখান থেকে আলাদা করে নেয়
function splitSpouse(r) {
  if (r.s !== undefined) return { spouse: r.s, notes: r.notes || [] };
  const names = [], notes = [];
  for (const n of r.notes || []) {
    if (SPOUSE.test(n)) names.push(n.replace(SPOUSE, ""));
    else if (names.length && /^[২-৯2-9]\./.test(n)) names.push(n);
    else notes.push(n);
  }
  return { spouse: names.join(", "), notes };
}

// ডাটাবেসের তালিকা থেকে গাছ
function build(data, old) {
  const byId = {}, roots = [], people = [];
  for (const r of data.people) byId[r.id] = {
    id: r.id, name: r.n, nameEn: r.e || "", female: r.f, wide: r.w, ...splitSpouse(r), spouseEn: r.se || "", unknown: r.n === "?", children: [],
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
    id: data.id, title: data.title, titleEn: data.titleEn || "", updated: data.updated || "", seed: data.seed,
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

const enName = p => p.nameEn || english(p.name) || p.name;
const label = p => p.unknown ? tr("নাম অজানা", "Unknown") : tr(p.name, enName(p));
const titleOf = t => tr(t.title, t.titleEn || english(t.title) || t.title);
const noteText = n => tr(n, english(n) || n);
const spouseName = p => tr(p.spouse, p.spouseEn || english(p.spouse) || p.spouse);
const spouseRole = p => p.female ? tr("স্বামী", "Husband") : tr("স্ত্রী", "Wife");
const generations = t => Math.max(0, ...t.people.map(p => p.gen));
const ancestors = p => p.parent ? [p.parent, ...ancestors(p.parent)] : [];
const named = t => t.people.filter(p => !p.unknown).length;
const initial = p => p.unknown ? "?" : [...new Intl.Segmenter("bn").segment(label(p))][0].segment;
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
      <b>${esc(label(p))}${p.female ? `<i>${tr("মেয়ে", "Daughter")}</i>` : ""}${p.phone ? `<em title="${tr("ফোন নম্বর আছে", "Has a phone number")}">${ICON.phone}</em>` : ""}</b>
      ${p.spouse ? `<small>${spouseRole(p)}: ${esc(spouseName(p))}</small>` : ""}
      ${p.notes.map(n => `<small>${esc(noteText(n))}</small>`).join("")}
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
      ${kids ? `<button class="toggle" aria-label="${tr("সন্তান দেখান বা লুকান", "Show or hide children")}" aria-expanded="true">−</button>` : ""}
    </div>
    ${kids ? `<ul class="${row ? "row" : "col"}">${p.children.map(c => nodeHtml(c, list)).join("")}</ul>` : ""}
  </li>`;
}

const treeHtml = (t, list) =>
  `<ul class="tree ${list ? "col" : "row"}">${t.roots.map(r => nodeHtml(r, list)).join("")}</ul>`;

// শুধু পূর্বপুরুষদের ধারা আর এই ব্যক্তির বংশধর
function branchOf(t, person) {
  let node = person;
  for (let up = person.parent; up; up = up.parent) node = { ...up, children: [node] };
  return { ...t, roots: [node] };
}

function legend(t) {
  const names = tr(["১ম", "২য়", "৩য়", "৪র্থ", "৫ম", "৬ষ্ঠ", "৭ম", "৮ম", "৯ম+"], ["1", "2", "3", "4", "5", "6", "7", "8", "9+"]);
  return `<div class="legend"><span>${tr("প্রজন্ম", "Generation")}</span>${names.slice(0, generations(t))
    .map((n, i) => `<span class="chip g${i + 1}">${n}</span>`).join("")}</div>`;
}

function setOpen(li, open) {
  li.classList.toggle("closed", !open);
  const btn = li.querySelector(":scope > .node > .toggle");
  if (btn) { btn.textContent = open ? "−" : "+"; btn.setAttribute("aria-expanded", open); }
}

/* ---------- খোঁজা ---------- */

function search(query, inTrees) {
  const q = query.trim().normalize("NFC"), low = q.toLowerCase();
  if (!q) return "";
  const hits = inTrees.flatMap(t => t.people
    .filter(p => !p.unknown && (p.name.includes(q) || enName(p).toLowerCase().includes(low) || p.spouse?.includes(q) || (p.spouse && (p.spouseEn || english(p.spouse) || "").toLowerCase().includes(low)) ||(p.phone && p.phone.includes(q))))
    .map(p => ({ t, p })));
  if (!hits.length) return `<li class="none">${tr("কাউকে পাওয়া যায়নি", "No one found")}</li>`;
  return hits.slice(0, 40).map(({ t, p }) => `
    <li><a href="${url(t)}/${p.id}">
      ${p.photo ? `<img class="avatar" src="${esc(p.photo)}" alt="">` : `<span class="avatar g${Math.min(p.gen, 9)}">${esc(initial(p))}</span>`}
      <span><b>${esc(label(p))}</b>
      <small>${p.parent ? esc(tr(`${label(p.parent)} এর সন্তান`, `Child of ${label(p.parent)}`)) + " · " : ""}${esc(titleOf(t))}</small></span>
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

// গ্রামের ছবি বদলাতে: ছবিটি এই ফোল্ডারে রেখে নিচের নামটি বদলান
const VILLAGE_PHOTO = "village.svg";

const aboutVillage = () => `
  <section class="page about">
    <img src="${VILLAGE_PHOTO}" alt="${tr("রৌহাদহ গ্রাম", "Rowhadaha village")}">
    <div>
      <h2>${tr("আমাদের গ্রাম", "Our village")}</h2>
      <p>${tr("রৌহাদহ বগুড়া জেলার সারিয়াকান্দি উপজেলার কামালপুর ইউনিয়নের একটি গ্রাম। যমুনা নদীর পাড়ের এই গ্রামে আছে নদীর ঘাট আর স্থানীয় বাজার।",
        "Rowhadaha is a village in Kamalpur Union, Sariakandi Upazila, Bogura District. It lies beside the Jamuna River, with a river ghat and a local bazaar.")}</p>
      <p>${tr("কৃষি আর নদীর মাছ ধরা এখানকার মানুষের জীবিকার বড় অংশ। ধান, পাট, গম, সরিষা ও শাকসবজি চাষ হয়। বর্ষায় বন্যা ও নদীভাঙনের সাথে লড়াই করেই গ্রামের মানুষ টিকে আছেন।",
        "Farming and river fishing are a large part of village life, with paddy, jute, wheat, mustard and vegetables grown here. In the monsoon, people live with floods and riverbank erosion.")}</p>
      <dl>
        <div><dt>${tr("ইউনিয়ন", "Union")}</dt><dd>${tr("কামালপুর", "Kamalpur")}</dd></div>
        <div><dt>${tr("উপজেলা", "Upazila")}</dt><dd>${tr("সারিয়াকান্দি", "Sariakandi")}</dd></div>
        <div><dt>${tr("জেলা", "District")}</dt><dd>${tr("বগুড়া", "Bogura")}</dd></div>
      </dl>
    </div>
  </section>`;

function home() {
  const total = trees.reduce((n, t) => n + named(t), 0);
  const most = Math.max(0, ...trees.map(generations));
  app.innerHTML = `
    ${offline ? `<p class="notice">${tr("ডাটাবেসের সাথে সংযোগ হয়নি। আগে থেকে রাখা তালিকা দেখানো হচ্ছে।", "Could not reach the database. Showing the saved copy.")}</p>` : ""}
    <section class="hero">
      <p class="eyebrow">${tr("রৌহাদহ গ্রাম", "Rowhadaha Village")}</p>
      <h1>${tr("আমাদের শিকড়, আমাদের পরিচয়", "Our roots, our identity")}</h1>
      <p>${tr("গ্রামের পরিবারগুলোর বংশধারা এক জায়গায়। নাম লিখে খুঁজুন, বা একটি বংশ খুলে দেখুন।", "The family lines of our village in one place. Search a name, or open a family tree.")}</p>
      ${searchBox(tr("নাম লিখে খুঁজুন…", "Search by name…"))}
      <dl class="stats">
        <div><dt>${tr("বংশ", "Families")}</dt><dd>${bn(trees.length)}</dd></div>
        <div><dt>${tr("মানুষ", "People")}</dt><dd>${bn(total)}</dd></div>
        <div><dt>${tr("প্রজন্ম", "Generations")}</dt><dd>${bn(most)}</dd></div>
      </dl>
    </section>
    ${aboutVillage()}
    <section class="page">
      <h2>${tr("সব বংশতালিকা", "All family trees")}</h2>
      <div class="cards">${trees.map(t => `
        <a class="tree-card" href="${url(t)}">
          <span class="bar">${Array.from({ length: Math.min(generations(t), 9) }, (_, i) => `<i class="g${i + 1}"></i>`).join("")}</span>
          <h3>${esc(titleOf(t))}</h3>
          <p>${bn(named(t))} ${tr("জন", "people")} · ${bn(generations(t))} ${tr("প্রজন্ম", "generations")}</p>
          <span class="go">${tr("বংশ দেখুন", "View tree")} ${ICON.arrow}</span>
        </a>`).join("")}
        ${store.isAdmin ? `<a class="tree-card new" href="#/add">
          <span class="plus">+</span>
          <h3>${tr("নতুন বংশ যোগ করুন", "Add a new family")}</h3>
          <p>${tr("পরিবারের তালিকা লিখুন", "Type the family list")}</p>
        </a>` : ""}
      </div>
    </section>`;
  wireSearch(trees);
}

function treePage(t, focusId, keep) {
  let list = innerWidth < 700, zoom = 1, branch = null;
  app.innerHTML = `
    <div class="tree-page">
      <section class="tree-head">
        <div class="title">
          <h1>${esc(titleOf(t))}</h1>
          <p>${bn(named(t))} ${tr("জন", "people")} · ${bn(generations(t))} ${tr("প্রজন্ম", "generations")}</p>
        </div>
        ${searchBox(tr("এই বংশে খুঁজুন…", "Search this family…"))}
        <div class="seg" role="group" aria-label="${tr("দেখার ধরন", "View")}">
          <button id="chart">${tr("চার্ট", "Chart")}</button>
          <button id="list">${tr("তালিকা", "List")}</button>
        </div>
        ${canEdit(t) ? `<button id="manage" class="btn icon" aria-label="${tr("বংশ সম্পাদনা", "Edit family")}" title="${tr("বংশ সম্পাদনা", "Edit family")}">${ICON.edit}</button>` : ""}
        <button id="print" class="btn icon" aria-label="${tr("প্রিন্ট", "Print")}" title="${tr("প্রিন্ট", "Print")}">${ICON.print}</button>
      </section>
      ${legend(t)}
      <div class="view">
        <div id="canvas"><div id="stage"></div></div>
        <div id="branch" hidden><span></span><button class="btn">${tr("পুরো বংশ দেখুন", "Show whole family")}</button></div>
        <div class="zoom">
          <button id="in" aria-label="${tr("বড় করুন", "Zoom in")}">+</button>
          <button id="out" aria-label="${tr("ছোট করুন", "Zoom out")}">−</button>
          <button id="fit" aria-label="${tr("পুরোটা দেখুন", "Fit to screen")}" title="${tr("পুরোটা দেখুন", "Fit to screen")}">${ICON.fit}</button>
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
  const branches = () => [...stage.querySelectorAll("li")].filter(li => li.querySelector(":scope > ul"));
  const personOf = li => t.people[li.querySelector(":scope > .node > .card").dataset.i];
  const draw = closed => {
    stage.innerHTML = treeHtml(branch ? branchOf(t, branch) : t, list);
    $("branch").hidden = !branch;
    if (branch) $("branch").querySelector("span").textContent = tr(`${label(branch)} এর শাখা`, `Branch of ${label(branch)}`);
    $("chart").setAttribute("aria-pressed", !list);
    $("list").setAttribute("aria-pressed", list);
    setZoom(1);
    if (closed) branches().forEach(li => { if (closed.has(personOf(li).id)) setOpen(li, false); });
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
    info.innerHTML = `<button class="btn icon close" aria-label="${tr("বন্ধ", "Close")}">${ICON.close}</button>${html}`;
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
      if (box) box.textContent = tr("সংরক্ষণ হয়নি। ইন্টারনেট ও অ্যাডমিন লগইন দেখে আবার চেষ্টা করুন।", "Not saved. Check your internet and admin login, then try again.");
      buttons.forEach(b => { b.disabled = false; });
      return;
    }
    const fresh = trees.find(x => x.id === t.id);
    if (!fresh) { location.hash = "#/"; return; }
    const closed = new Set(branches().filter(li => li.classList.contains("closed")).map(li => personOf(li).id));
    const keep = { zoom, x: canvas.scrollLeft, y: canvas.scrollTop, closed, branch: branch?.id };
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

  const share = async (p, button) => {
    const link = `${location.origin}${location.pathname}${url(t)}/${p.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `${label(p)} · ${titleOf(t)}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        button.textContent = tr("লিংক কপি হয়েছে", "Link copied");
      }
    } catch (err) {
      if (err.name !== "AbortError") prompt(tr("লিংকটি কপি করুন", "Copy this link"), link);
    }
  };

  const panel = p => {
    const person = x => `<button class="chip g${Math.min(x.gen, 9)}" data-go="${x.i}">${esc(label(x))}</button>`;
    const family = (title, html) => html ? `<div class="rel"><h4>${title}</h4><div class="chips">${html}</div></div>` : "";
    const line = ancestors(p).slice(1);
    const siblings = p.parent ? p.parent.children.filter(c => c !== p) : [];
    sheet(`
      <div class="who">
        ${p.photo ? `<img class="avatar big" src="${esc(p.photo)}" alt="${esc(label(p))}">` : `<span class="avatar big g${Math.min(p.gen, 9)}">${esc(initial(p))}</span>`}
        <h2>${esc(label(p))}</h2>
        <p>${tr(`${bn(p.gen)} নং প্রজন্ম`, `Generation ${p.gen}`)}${p.female ? ` · ${tr("মেয়ে", "Daughter")}` : ""}</p>
      </div>
      <div class="actions">
        ${p.phone ? `<a class="btn primary" href="${esc(telHref(p.phone))}">${ICON.phone} ${esc(p.phone)}</a>` : ""}
        <div class="pair">
          <button class="btn" data-act="branch">${tr("এই শাখা দেখুন", "View this branch")}</button>
          <button class="btn" data-act="share">${tr("শেয়ার", "Share")}</button>
        </div>
      </div>
      ${family(p.parent?.female ? tr("মা", "Mother") : tr("বাবা", "Father"), p.parent ? person(p.parent) : "")}
      ${family(spouseRole(p), p.spouse ? `<span class="chip plain">${esc(spouseName(p))}</span>` : "")}
      ${family(`${tr("ভাই-বোন", "Siblings")} (${bn(siblings.length)})`, siblings.map(person).join(""))}
      ${family(`${tr("সন্তান", "Children")} (${bn(p.children.length)})`, p.children.map(person).join(""))}
      ${family(tr("পূর্বপুরুষ", "Ancestors"), line.map(person).join(""))}
      ${p.notes.length ? `<ul class="notes">${p.notes.map(n => `<li>${esc(noteText(n))}</li>`).join("")}</ul>` : ""}
      ${canEdit(t) ? `<div class="pair admin">
        <button class="btn" data-act="edit">${ICON.edit} ${tr("সম্পাদনা", "Edit")}</button>
        <button class="btn" data-act="child">+ ${tr("সন্তান যোগ", "Add child")}</button></div>` : ""}`);
    info.querySelectorAll("[data-go]").forEach(b => { b.onclick = () => show(t.people[b.dataset.go]); });
    act("branch").onclick = () => showBranch(p);
    act("share").onclick = e => share(p, e.currentTarget);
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
      <div class="who">${face()}<h2>${p ? tr("সম্পাদনা", "Edit") : esc(tr(`${label(parent)} এর নতুন সন্তান`, `New child of ${label(parent)}`))}</h2></div>
      <form>
        <label>${tr("নাম (বাংলা)", "Name (Bangla)")}<input id="name" value="${esc(p && !p.unknown ? p.name : "")}" placeholder="${tr("নাম অজানা হলে ফাঁকা রাখুন", "Leave empty if unknown")}" autocomplete="off"></label>
        <label>${tr("ইংরেজি নাম", "Name (English)")}<input id="nameEn" value="${esc(p?.nameEn || "")}" placeholder="${esc((p && english(p.name)) || "")}" autocomplete="off"></label>
        <label class="check"><input id="female" type="checkbox"${p?.female ? " checked" : ""}> ${tr("মেয়ে", "Daughter")}</label>
        <label class="check"><input id="wide" type="checkbox"${p?.wide ? " checked" : ""}> ${tr("চার্টে সন্তানদের পাশাপাশি দেখান", "Show children side by side in chart")}</label>
        <label>${tr("স্ত্রী / স্বামী (একাধিক হলে কমা দিন)", "Spouse (separate several with commas)")}<input id="spouse" value="${esc(p?.spouse || "")}" autocomplete="off"></label>
        <label>${tr("স্ত্রী / স্বামী (ইংরেজি)", "Spouse (English)")}<input id="spouseEn" value="${esc(p?.spouseEn || "")}" placeholder="${esc((p?.spouse && english(p.spouse)) || "")}" autocomplete="off"></label>
        <label>${tr("বাড়তি তথ্য (প্রতি লাইনে একটি)", "Notes (one per line)")}<textarea id="notes" rows="3">${esc((p?.notes || []).join("\n"))}</textarea></label>
        <label>${tr("ফোন নম্বর (শুধু অ্যাডমিন দেখবেন)", "Phone number (admin only)")}<input id="phone" type="tel" inputmode="tel" value="${esc(p?.phone || "")}"></label>
        <label class="btn wide">${ICON.camera} ${tr("ছবি বাছাই করুন", "Choose a photo")}<input id="file" type="file" accept="image/*" hidden></label>
        <button type="button" class="link" data-act="nophoto">${tr("ছবি সরান", "Remove photo")}</button>
        <p class="hint">${tr("ছবি সবাই দেখতে পাবে। যাঁর ছবি, তাঁর অনুমতি নিন।", "Everyone can see photos. Ask the person first.")}</p>
        <p class="error" id="error" role="alert"></p>
        <div class="actions">
          <button class="btn primary">${tr("সংরক্ষণ", "Save")}</button>
          <button type="button" class="btn" data-act="cancel">${tr("বাতিল", "Cancel")}</button>
          ${p ? `<button type="button" class="btn danger" data-act="delete">${tr("মুছে ফেলুন", "Delete")}</button>` : ""}
        </div>
      </form>`);
    const error = $("error");
    const preview = () => { info.querySelector(".who .avatar").outerHTML = face(); };
    $("file").onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try { photo = await shrinkPhoto(file); error.textContent = ""; preview(); }
      catch { error.textContent = tr("ছবিটি খোলা যায়নি। JPG বা PNG ছবি দিন।", "Could not open the photo. Use a JPG or PNG."); }
    };
    act("nophoto").onclick = () => { photo = ""; preview(); };
    act("cancel").onclick = () => panel(p || parent);
    if (p) act("delete").onclick = () => {
      const ids = [];
      const collect = x => { ids.push(x.id); x.children.forEach(collect); };
      collect(p);
      if (ids.length === t.people.length) { error.textContent = tr("পুরো বংশ মুছতে উপরের বংশ সম্পাদনা বোতাম ব্যবহার করুন।", "To delete the whole family, use the edit family button above."); return; }
      const more = ids.length - 1;
      if (!confirm(tr(`${label(p)}${more ? ` এবং বংশের আরও ${bn(more)} জন` : ""} মুছে যাবে। ফেরানো যাবে না। মুছবেন?`,
        `${label(p)}${more ? ` and ${more} descendant(s)` : ""} will be deleted. This cannot be undone. Delete?`))) return;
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
      if (phone && !/^[\d০-৯+\-\s()]{6,20}$/.test(phone)) { error.textContent = tr("ফোন নম্বরটি ঠিক করে লিখুন।", "Enter a valid phone number."); return; }
      const id = p ? p.id : newId();
      const record = {
        id, p: p ? p.parentId : parent.id,
        n: $("name").value.trim().normalize("NFC") || "?",
        e: $("nameEn").value.trim(),
        s: $("spouse").value.trim().normalize("NFC"), se: $("spouseEn").value.trim(),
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
      <div class="who"><h2>${tr("বংশ সম্পাদনা", "Edit family")}</h2></div>
      <form>
        <label>${tr("বংশের নাম (বাংলা)", "Family name (Bangla)")}<input id="name" value="${esc(t.title)}" required></label>
        <label>${tr("ইংরেজি নাম", "Family name (English)")}<input id="nameEn" value="${esc(t.titleEn)}" placeholder="${esc(english(t.title) || "")}"></label>
        <p class="error" id="error" role="alert"></p>
        <div class="actions">
          <button class="btn primary">${tr("সংরক্ষণ", "Save")}</button>
          <button type="button" class="btn danger" data-act="delete">${tr("পুরো বংশ মুছুন", "Delete whole family")}</button>
        </div>
      </form>`);
    info.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const title = $("name").value.trim(), titleEn = $("nameEn").value.trim();
      if (title) save(() => change(d => { d.title = title; d.titleEn = titleEn; }));
    };
    act("delete").onclick = () => {
      if (!confirm(tr(`"${t.title}" এর ${bn(t.people.length)} জনের সব তথ্য মুছে যাবে। ফেরানো যাবে না। মুছবেন?`,
        `All ${t.people.length} people in "${titleOf(t)}" will be deleted. This cannot be undone. Delete?`))) return;
      save(async () => {
        await store.removeTree(t.id);
        trees = trees.filter(x => x.id !== t.id);
      });
    };
  };

  function showBranch(p) {
    branch = p;
    close();
    draw();
    const card = stage.querySelector(`.card[data-i="${p.i}"]`);
    card.classList.add("selected");
    card.scrollIntoView({ block: "center", inline: "center" });
  }
  $("branch").querySelector("button").onclick = () => {
    const p = branch;
    branch = null;
    draw();
    show(p);
  };

  function show(p) {
    close();
    // শাখার বাইরের কাউকে খুঁজলে পুরো বংশে ফিরে যায়
    if (!stage.querySelector(`.card[data-i="${p.i}"]`)) { branch = null; draw(); }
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
      const before = toggle.getBoundingClientRect();
      const opening = li.classList.contains("closed");
      setOpen(li, opening);
      li.querySelector(":scope > ul").classList.toggle("opening", opening);
      // চাপা বোতামটি পর্দার একই জায়গায় থাকে
      const after = toggle.getBoundingClientRect();
      canvas.scrollLeft += after.left - before.left;
      canvas.scrollTop += after.top - before.top;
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
    const closed = branches().filter(li => li.classList.contains("closed"));
    closed.forEach(li => setOpen(li, true));
    stage.style.zoom = 1;
    stage.style.zoom = Math.min(1, 1040 / stage.offsetWidth, 600 / stage.offsetHeight);
    onafterprint = () => { stage.style.zoom = before; closed.forEach(li => setOpen(li, false)); };
  };

  if (canEdit(t)) $("manage").onclick = manage;
  branch = t.people.find(p => p.id === keep?.branch) || null;
  draw(keep?.closed);
  if (keep) {
    setZoom(keep.zoom);
    canvas.scrollLeft = keep.x;
    canvas.scrollTop = keep.y;
  }
  const focus = t.people.find(p => p.id === focusId);
  if (focus) show(focus);
}

function addPage() {
  const sample = tr("দাদার নাম | স্ত্রী: নাম\n  বড় ছেলে | en: Eldest Son | ফোন: 01XXXXXXXXX\n    নাতি\n    নাতনি *\n  মেয়ে *\n",
    "Grandfather | Wife: name\n  Eldest son | phone: 01XXXXXXXXX\n    Grandson\n    Granddaughter *\n  Daughter *\n");
  app.innerHTML = `
    <section class="page add">
      <h1>${tr("নতুন বংশ যোগ করুন", "Add a new family")}</h1>
      <p class="lead">${tr("প্রতি লাইনে একজন। সন্তানের লাইনে ২টি স্পেস বেশি দিন।", "One person per line. Indent a child by 2 more spaces.")}</p>
      <div class="rules">
        <span><code>*</code> ${tr("মেয়ে", "daughter")}</span><span><code>?</code> ${tr("নাম অজানা", "unknown name")}</span><span><code>|</code> ${tr("বাড়তি তথ্য", "note")}</span><span><code>| en:</code> ${tr("ইংরেজি নাম", "English name")}</span><span><code>| ${tr("ফোন", "phone")}:</code> ${tr("নম্বর", "number")}</span>
      </div>
      <div class="split">
        <div class="box">
          <label>${tr("বংশের নাম (বাংলা)", "Family name (Bangla)")}<input id="title" value="… এর বংশতালিকা"></label>
          <label>${tr("বংশের নাম (ইংরেজি)", "Family name (English)")}<input id="titleEn"></label>
          <label>${tr("ইংরেজিতে ছোট নাম (ঠিকানার জন্য)", "Short name in English (for the web address)")}<input id="slug" value="new-family"></label>
          <label>${tr("তালিকা", "Family list")}<textarea id="text" rows="14" spellcheck="false"></textarea></label>
          <button class="btn primary wide" id="save">${tr("বংশ সংরক্ষণ করুন", "Save family")}</button>
          <p id="next" class="hint"></p>
        </div>
        <div class="box preview"><h4>${tr("প্রিভিউ", "Preview")}</h4><div id="canvas"><div id="stage"></div></div></div>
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
    if (!id || !title || !records.length) { note.textContent = tr("বংশের নাম, ইংরেজি ছোট নাম ও তালিকা দিন।", "Enter the family name, short name and list."); return; }
    button.disabled = true;
    note.textContent = tr("সংরক্ষণ হচ্ছে…", "Saving…");
    try {
      await store.createTree(id, { title, titleEn: $("titleEn").value.trim(), updated: "", people: records });
      for (const [pid, v] of phones) await store.setExtra(id, "phones", pid, v);
      for (const [pid, v] of photos) await store.setExtra(id, "photos", pid, v);
      await loadTrees();
      location.hash = `#/tree/${id}`;
    } catch (err) {
      console.error(err);
      note.textContent = err.message === "exists"
        ? tr("এই ইংরেজি নামে আগেই একটি বংশ আছে। অন্য নাম দিন।", "A family with this short name already exists. Choose another.")
        : tr("সংরক্ষণ হয়নি। ইন্টারনেট ও লগইন দেখে আবার চেষ্টা করুন।", "Not saved. Check your internet and login, then try again.");
      button.disabled = false;
    }
  };
  preview();
}

/* ---------- ব্যাকআপ ---------- */

// ব্যাকআপ ফাইল পড়ে যাচাই করে; গোলমাল থাকলে কিছু লেখার আগেই থামে
function readBackup(text) {
  const file = JSON.parse(text);
  const isObject = x => !!x && typeof x === "object" && !Array.isArray(x);
  const isId = x => typeof x === "string" && x !== "" && !x.includes("/");
  const extras = (x, ok) => isObject(x) && Object.entries(x).every(([id, v]) => isId(id) && typeof v === "string" && ok(v));
  const good = file?.app === "rowhadaha" && file.version === 1 && Array.isArray(file.trees) && file.trees.length > 0
    && file.trees.every(t => isId(t?.id) && typeof t.data?.title === "string" && Array.isArray(t.data.people)
      && t.data.people.every(r => isId(r?.id) && typeof r.n === "string")
      && extras(t.photos, v => v.startsWith("data:image/")) && extras(t.phones, () => true));
  if (!good) throw new Error("bad-backup");
  return file;
}

async function downloadBackup() {
  const trees = await store.backup();
  if (!trees.length) throw new Error("empty");
  const json = JSON.stringify({ app: "rowhadaha", version: 1, saved: new Date().toISOString(), trees });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = `rowhadaha-backup-${new Date().toLocaleDateString("en-CA")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return trees;
}

function wireBackup() {
  const $ = id => document.getElementById(id);
  const download = $("backup"), input = $("restore"), note = $("backup-note"), error = $("backup-error");
  const busy = on => { download.disabled = input.disabled = on; };
  const count = list => list.reduce((n, t) => n + t.data.people.length, 0);

  download.onclick = async () => {
    busy(true);
    error.textContent = "";
    note.textContent = tr("ব্যাকআপ তৈরি হচ্ছে…", "Preparing the backup…");
    try {
      const saved = await downloadBackup();
      note.textContent = tr(`${bn(saved.length)}টি বংশের ${bn(count(saved))} জনের ব্যাকআপ ডাউনলোড হলো।`,
        `Downloaded ${saved.length} family tree(s), ${count(saved)} people.`);
    } catch (err) {
      console.error(err);
      note.textContent = "";
      error.textContent = err.message === "empty"
        ? tr("ডাটাবেসে এখনও কোনো বংশ নেই।", "There are no family trees in the database yet.")
        : tr("ব্যাকআপ হয়নি। ইন্টারনেট ও অ্যাডমিন লগইন দেখে আবার চেষ্টা করুন।", "Backup failed. Check your internet and admin login, then try again.");
    }
    busy(false);
  };

  input.onchange = async () => {
    const chosen = input.files[0];
    input.value = "";
    if (!chosen) return;
    note.textContent = error.textContent = "";
    let file;
    try { file = readBackup(await chosen.text()); }
    catch (err) {
      console.error(err);
      error.textContent = tr("এটি সঠিক ব্যাকআপ ফাইল নয়।", "This is not a valid backup file.");
      return;
    }
    const date = new Date(file.saved).toLocaleString(tr("bn-BD", "en-GB"), { dateStyle: "medium", timeStyle: "short" });
    const list = file.trees.map(t => `• ${t.data.title} (${bn(t.data.people.length)})`).join("\n");
    if (!confirm(tr(
      `${date} এর ব্যাকআপ:\n${list}\n\nএই বংশগুলো ব্যাকআপের অবস্থায় ফিরে যাবে। এরপরে করা পরিবর্তন মুছে যাবে। ফেরাবেন?`,
      `Backup from ${date}:\n${list}\n\nThese family trees will go back to how they were then. Later changes to them will be lost. Restore?`))) return;
    busy(true);
    note.textContent = tr("ফেরানো হচ্ছে… পাতাটি বন্ধ করবেন না।", "Restoring… keep this page open.");
    try {
      await store.restore(file.trees);
      await loadTrees();
      busy(false);
      note.textContent = tr("ব্যাকআপ থেকে ফেরানো হয়েছে।", "Restored from the backup.");
    } catch (err) {
      console.error(err);
      note.textContent = "";
      error.textContent = tr("পুরোটা ফেরানো যায়নি। ইন্টারনেট ও লগইন দেখে একই ফাইল দিয়ে আবার চেষ্টা করুন।", "Restore did not finish. Check your internet and login, then try again with the same file.");
      busy(false);
    }
  };
}

function adminPage() {
  const waiting = seeds.filter(x => !trees.some(t => t.id === x.id && !t.seed));
  app.innerHTML = `
    <section class="page narrow">
      <div class="box">
        <h1>${tr("অ্যাডমিন", "Admin")}</h1>
        ${store.isAdmin ? `
          <p>${tr("আপনি লগইন করা আছেন। বংশ খুলে যে কারও উপর চাপ দিয়ে সম্পাদনা করুন।", "You are logged in. Open a tree and tap anyone to edit.")}</p>
          ${waiting.length && !offline ? waiting.map(x => `<button class="btn primary wide" data-seed="${esc(x.id)}">${esc(tr(`"${x.title}" ডাটাবেসে তুলুন`, `Copy "${titleOf(x)}" to the database`))}</button>`).join("") : ""}
          ${offline ? `<p class="error">${tr("ডাটাবেস পড়া যাচ্ছে না। Firestore এর নিয়ম (rules) প্রকাশ করা হয়েছে কিনা দেখুন।", "Cannot read the database. Check that the Firestore rules are published.")}</p>` : ""}
          <p class="error" id="error" role="alert"></p>
          <a class="btn wide" href="#/add">${tr("নতুন বংশ যোগ করুন", "Add a new family")}</a>
          ${offline ? "" : `
          <h2>${tr("ব্যাকআপ", "Backup")}</h2>
          <p class="hint">${tr("ফাইলে ফোন নম্বরও থাকে। নিজের কাছে নিরাপদে রাখুন, কাউকে পাঠাবেন না।", "The file includes phone numbers. Keep it somewhere safe and do not share it.")}</p>
          <button class="btn wide" id="backup">${tr("ব্যাকআপ ডাউনলোড", "Download backup")}</button>
          <label class="btn wide">${tr("ব্যাকআপ থেকে ফেরান", "Restore from backup")}<input id="restore" type="file" accept=".json,application/json" hidden></label>
          <p class="hint" id="backup-note" role="status"></p>
          <p class="error" id="backup-error" role="alert"></p>`}
          <button class="btn wide" id="logout">${tr("লগআউট", "Log out")}</button>` : `
          <form>
            <label>${tr("ইমেইল", "Email")}<input id="email" type="email" autocomplete="username" required></label>
            <label>${tr("পাসওয়ার্ড", "Password")}<input id="password" type="password" autocomplete="current-password" required></label>
            <p class="error" id="error" role="alert"></p>
            <button class="btn primary wide">${tr("লগইন", "Log in")}</button>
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
        $("error").textContent = err.message === "not-admin"
          ? tr("এই অ্যাকাউন্টটি অ্যাডমিন নয়।", "This account is not the admin.")
          : tr("লগইন হয়নি। ইমেইল, পাসওয়ার্ড ও ইন্টারনেট দেখুন।", "Login failed. Check email, password and internet.");
      }
    };
    return;
  }
  $("logout").onclick = async () => { await store.logout(); await loadTrees(); route(); };
  if (!offline) wireBackup();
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
        $("error").textContent = tr("তোলা যায়নি। Firestore এর নিয়ম (rules) প্রকাশ করা হয়েছে কিনা দেখুন।", "Could not copy. Check that the Firestore rules are published.");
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

// পাতার স্থির লেখাগুলো
function applyLang() {
  document.documentElement.lang = lang;
  document.title = tr("রৌহাদহ গ্রামের বংশতালিকা", "Rowhadaha Village Family Trees");
  document.querySelectorAll("[data-en]").forEach(e => { e.textContent = tr(e.dataset.bn, e.dataset.en); });
  document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === lang));
}

function setLang(next) {
  if (next === lang) return;
  // নতুন বংশ পাতায় লেখা জিনিস যেন হারিয়ে না যায়
  const typed = [...app.querySelectorAll(".add input, .add textarea")].map(e => [e.id, e.value]);
  lang = next;
  try { localStorage.setItem("rowhadaha-lang", lang); } catch {}
  applyLang();
  route();
  for (const [id, value] of typed) {
    const field = document.getElementById(id);
    if (field) { field.value = value; field.oninput?.(); }
  }
}

async function start() {
  document.querySelectorAll("[data-lang]").forEach(b => { b.onclick = () => setLang(b.dataset.lang); });
  applyLang();
  app.innerHTML = `<div class="loading" role="status" aria-label="${tr("লোড হচ্ছে…", "Loading…")}"><i></i><i></i><div><i></i><i></i><i></i></div></div>`;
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
