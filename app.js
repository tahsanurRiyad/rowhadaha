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
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  download: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  upload: svg('<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>'),
  up: svg('<path d="m6 14 6-6 6 6"/>'),
  down: svg('<path d="m6 10 6 6 6-6"/>'),
  drop: svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'),
  logout: svg('<path d="M14 4h5v16h-5M4 12h11M11 8l4 4-4 4"/>'),
  eye: svg('<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM4 4l16 16"/><circle cx="12" cy="12" r="3"/>')
};

/* ---------- ডায়ালগ ---------- */

// ব্রাউজারের confirm/alert এর বদলে সাইটের নিজের জানালা। ok চাপলে true, অন্যভাবে বন্ধ করলে false।
function ask({ title, text = "", ok, icon = ICON.trash, danger = false, cancel = true, copy }) {
  const box = document.createElement("dialog");
  box.className = `ask${danger ? " danger" : ""}`;
  box.setAttribute("aria-labelledby", "ask-title");
  box.innerHTML = `
    <form method="dialog">
      <span class="mark">${icon}</span>
      <h2 id="ask-title">${esc(title)}</h2>
      ${text ? `<p>${esc(text)}</p>` : ""}
      ${copy ? `<input value="${esc(copy)}" readonly aria-label="${esc(title)}">` : ""}
      <div class="pair">
        ${cancel ? `<button class="btn" value="">${tr("বাতিল", "Cancel")}</button>` : ""}
        <button class="btn primary" value="ok">${esc(ok || tr("ঠিক আছে", "OK"))}</button>
      </div>
    </form>`;
  document.body.append(box);
  box.showModal();
  const input = box.querySelector("input");
  if (input) input.select();
  // Esc যেন পেছনের পাতার প্যানেল বন্ধ না করে
  box.onkeydown = e => e.stopPropagation();
  // বাইরে চাপলে বন্ধ
  box.onclick = e => { if (e.target === box) box.close(); };
  return new Promise(done => { box.onclose = () => { box.remove(); done(box.returnValue === "ok"); }; });
}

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
    phone: old?.phones[r.id] || "", photo: old?.photos[r.id] || "", address: old?.addresses[r.id] || "", parentId: r.p,
    born: r.b || "", died: r.d || "", late: !!(r.l || r.d), job: r.o || ""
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
    photos: old?.photos || {}, phones: old?.phones || {}, addresses: old?.addresses || {}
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
  if (store.isAdmin && !t.gotAddresses) jobs.push(store.addresses(t.id).then(x => { Object.assign(t.addresses, x); t.gotAddresses = true; }));
  // একটি না এলেও বাকিগুলো দেখানো হয়
  (await Promise.allSettled(jobs)).forEach(j => { if (j.status === "rejected") console.error(j.reason); });
  for (const p of t.people) {
    p.photo = t.photos[p.id] || "";
    p.phone = store.isAdmin ? t.phones[p.id] || "" : "";
    p.address = store.isAdmin ? t.addresses[p.id] || "" : "";
  }
}

const enName = p => p.nameEn || english(p.name) || p.name;
const label = p => p.unknown ? tr("নাম অজানা", "Unknown") : tr(p.name, enName(p));
const titleOf = t => tr(t.title, t.titleEn || english(t.title) || t.title);
const noteText = n => tr(n, english(n) || n);
const spouseName = p => tr(p.spouse, p.spouseEn || english(p.spouse) || p.spouse);
const spouseRole = p => p.female ? tr("স্বামী", "Husband") : tr("স্ত্রী", "Wife");
const lateWord = p => p.female ? tr("মরহুমা", "Late") : tr("মরহুম", "Late");
const years = p => p.born && p.died ? `${bn(p.born)}–${bn(p.died)}`
  : p.born ? `${tr("জন্ম", "Born")} ${bn(p.born)}` : p.died ? `${tr("মৃত্যু", "Died")} ${bn(p.died)}` : "";
// বাংলা বা ইংরেজি অঙ্কে লেখা সাল ইংরেজি অঙ্কে রাখা হয়
const toYear = s => s.trim().replace(/[০-৯]/g, d => "০১২৩৪৫৬৭৮৯".indexOf(d));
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
    ${p.photo ? `<img class="avatar" src="${esc(p.photo)}" alt="" loading="lazy">` : `<span class="avatar" aria-hidden="true">${esc(initial(p))}</span>`}
    <span>
      <b>${esc(label(p))}${p.female ? `<i>${tr("মেয়ে", "Daughter")}</i>` : ""}${p.late ? `<i class="late">${lateWord(p)}</i>` : ""}${p.phone ? `<em title="${tr("ফোন নম্বর আছে", "Has a phone number")}">${ICON.phone}</em>` : ""}</b>
      ${years(p) ? `<small>${years(p)}</small>` : ""}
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
    .map((n, i) => `<span class="gen g${i + 1}">${n}</span>`).join("")}</div>`;
}

function setOpen(li, open) {
  li.classList.toggle("closed", !open);
  const btn = li.querySelector(":scope > .node > .toggle");
  if (btn) { btn.textContent = open ? "−" : "+"; btn.setAttribute("aria-expanded", open); }
}

/* ---------- খোঁজা ---------- */

// নাম, স্ত্রী/স্বামীর নাম বা ফোন নম্বরে মিল আছে কিনা
function matches(p, query) {
  const q = query.trim().normalize("NFC"), low = q.toLowerCase();
  return !!q && !p.unknown && !!(p.name.includes(q) || enName(p).toLowerCase().includes(low) || p.spouse?.includes(q)
    || (p.spouse && (p.spouseEn || english(p.spouse) || "").toLowerCase().includes(low)) || p.phone?.includes(q));
}

function search(query, inTrees) {
  if (!query.trim()) return "";
  const hits = inTrees.flatMap(t => t.people.filter(p => matches(p, query)).map(p => ({ t, p })));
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

const aboutVillage = short => `
  <section class="page about glass${short ? " short" : ""}">
    <img src="${VILLAGE_PHOTO}" alt="${tr("রৌহাদহ গ্রাম", "Rowhadaha village")}">
    <div>
      <h2>${tr("আমাদের গ্রাম", "Our village")}</h2>
      <p>${tr("রৌহাদহ বগুড়া জেলার সারিয়াকান্দি উপজেলার কামালপুর ইউনিয়নের একটি গ্রাম। যমুনা নদীর পাড়ের এই গ্রামে আছে নদীর ঘাট আর স্থানীয় বাজার।",
        "Rowhadaha is a village in Kamalpur Union, Sariakandi Upazila, Bogura District. It lies beside the Jamuna River, with a river ghat and a local bazaar.")}</p>
      ${short ? "" : `<p>${tr("কৃষি আর নদীর মাছ ধরা এখানকার মানুষের জীবিকার বড় অংশ। ধান, পাট, গম, সরিষা ও শাকসবজি চাষ হয়। বর্ষায় বন্যা ও নদীভাঙনের সাথে লড়াই করেই গ্রামের মানুষ টিকে আছেন।",
        "Farming and river fishing are a large part of village life, with paddy, jute, wheat, mustard and vegetables grown here. In the monsoon, people live with floods and riverbank erosion.")}</p>
      <dl>
        <div><dt>${tr("ইউনিয়ন", "Union")}</dt><dd>${tr("কামালপুর", "Kamalpur")}</dd></div>
        <div><dt>${tr("উপজেলা", "Upazila")}</dt><dd>${tr("সারিয়াকান্দি", "Sariakandi")}</dd></div>
        <div><dt>${tr("জেলা", "District")}</dt><dd>${tr("বগুড়া", "Bogura")}</dd></div>
      </dl>`}
      ${short ? `<a class="btn more" href="#/village">${tr("গ্রাম সম্পর্কে আরও", "More about the village")} ${ICON.arrow}</a>` : ""}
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
    ${aboutVillage(true)}
    <section class="page part">
      ${partHead(tr("আমাদের বংশগুলো", "Our families"), trees.length > 6 && "#/families", tr("সব বংশ দেখুন", "View all families"))}
      <div class="cards">${trees.slice(0, 6).map(treeCard).join("")}</div>
    </section>
    <section class="page part" id="home-blood">
      ${partHead(tr("রক্তদাতা", "Blood donors"))}
      <div class="loading"><i></i></div>
    </section>
    <div id="home-village"></div>`;
  wireSearch(trees);
  homeBlood(document.getElementById("home-blood"));
  homeVillage(document.getElementById("home-village"));
}

const treeCard = t => `
  <a class="tree-card" href="${url(t)}">
    <span class="bar">${Array.from({ length: Math.min(generations(t), 9) }, (_, i) => `<i class="g${i + 1}"></i>`).join("")}</span>
    <h3>${esc(titleOf(t))}</h3>
    <p>${bn(named(t))} ${tr("জন", "people")} · ${bn(generations(t))} ${tr("প্রজন্ম", "generations")}</p>
    <span class="go">${tr("বংশ দেখুন", "View tree")} ${ICON.arrow}</span>
  </a>`;

// প্রথম পাতার অংশের শিরোনাম; href থাকলে পাশে "সব দেখুন"
const partHead = (title, href, text) => `<div class="section-head"><h2>${title}</h2>
  ${href ? `<a class="btn" href="${href}">${text} ${ICON.arrow}</a>` : ""}</div>`;

// প্রথম পাতায় বারবার এলে পাঁচ মিনিট আগের তথ্যই চলে; অ্যাডমিন সবসময় নতুনটি পান
const kept = {};
async function recent(name) {
  const old = kept[name];
  if (old && !store.isAdmin && Date.now() - old.at < 300000) return old.data;
  const data = await store[name]();
  kept[name] = { data, at: Date.now() };
  return data;
}

async function homeBlood(box) {
  let donors = [];
  // তথ্য না এলেও নাম দেওয়ার বোতাম ও পাতার লিংক থাকে
  let failed = false;
  try { donors = (await recent("donors")).filter(d => d.id !== "contact"); }
  catch (err) { console.error(err); failed = true; }
  if (!box.isConnected) return;
  const groups = GROUPS.filter(g => donors.some(d => d.group === g));
  const link = g => `#/blood/${encodeURIComponent(g)}`;
  box.innerHTML = `
    ${partHead(tr("রক্তদাতা", "Blood donors"), (failed || donors.length > 3) && "#/blood", tr("সব রক্তদাতা", "View all donors"))}
    <p class="lead">${donors.length ? tr("জরুরি প্রয়োজনে রক্তের গ্রুপ বেছে দাতা খুঁজুন।", "In an emergency, pick a blood group to find a donor.")
      : tr("আপনার দেওয়া রক্তে কারও জীবন বাঁচতে পারে।", "Your blood could save someone's life.")}</p>
    ${groups.length ? `<div class="groups">${groups.map(g => `<a class="btn" href="${link(g)}">${g} (${bn(donors.filter(d => d.group === g).length)})</a>`).join("")}</div>` : ""}
    ${donors.length ? `<div class="donors">${sortDonors(donors).slice(0, 3).map(d => `<a class="glass donor" href="${link(d.group)}">${donorInfo(d)}</a>`).join("")}</div>` : ""}
    <button class="btn primary">${ICON.drop} ${tr("রক্তদাতা হিসেবে নাম দিন", "Sign up as a donor")}</button>`;
  box.querySelector("button").onclick = joinDonors;
}

// কৃতি মানুষ ও ছবি; কিছু যোগ করা না থাকলে অংশটি দেখায় না
async function homeVillage(box) {
  let items = [];
  try { items = await recent("village"); }
  catch (err) { console.error(err); }
  if (!box.isConnected) return;
  const people = villagePeople(items), photos = villagePhotos(items);
  box.innerHTML = `
    ${people.length ? `<section class="page part">
      ${partHead(tr("কৃতি মানুষ", "Notable people"), people.length > 3 && "#/village", tr("সবাইকে দেখুন", "View all people"))}
      <div class="notables">${people.slice(0, 3).map(p => notableCard(p)).join("")}</div>
    </section>` : ""}
    ${photos.length ? `<section class="page part">
      ${partHead(tr("ছবিঘর", "Photo gallery"), photos.length > 4 && "#/village", tr("সব ছবি দেখুন", "View all photos"))}
      <div class="gallery">${photos.slice(0, 4).map((p, i) => photoCard(p, i)).join("")}</div>
    </section>` : ""}`;
  box.onclick = e => {
    const view = e.target.closest("[data-view]");
    if (view) viewPhoto(photos, +view.dataset.view);
  };
}

function familiesPage() {
  app.innerHTML = `
    <section class="page families">
      <h1>${tr("সব বংশতালিকা", "All family trees")}</h1>
      <p class="lead">${tr("নাম লিখে খুঁজুন, বা একটি বংশ খুলে দেখুন।", "Search a name, or open a family tree.")}</p>
      ${searchBox(tr("নাম লিখে খুঁজুন…", "Search by name…"))}
      <div class="cards">${trees.map(treeCard).join("")}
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
        <div id="map" aria-hidden="true" hidden><canvas></canvas><i></i></div>
        <div class="zoom">
          <button id="in" aria-label="${tr("বড় করুন", "Zoom in")}">+</button>
          <button id="out" aria-label="${tr("ছোট করুন", "Zoom out")}">−</button>
          <button id="fit" aria-label="${tr("পুরোটা দেখুন", "Fit to screen")}" title="${tr("পুরোটা দেখুন", "Fit to screen")}">${ICON.fit}</button>
        </div>
      </div>
    </div>
    <aside id="info" tabindex="-1" hidden></aside>`;

  const $ = id => document.getElementById(id);
  const canvas = $("canvas"), stage = $("stage"), info = $("info"), map = $("map");
  const cardOf = p => stage.querySelector(`.card[data-i="${p.i}"]`);
  let chosen = null;

  // বাছাই করা মানুষ থেকে প্রথম পুরুষ পর্যন্ত ধারাটি সোনালি রেখায়
  const drawLine = () => {
    $("lineage")?.remove();
    stage.querySelectorAll(".line").forEach(e => e.classList.remove("line"));
    if (!chosen) return;
    const origin = stage.getBoundingClientRect();
    const at = el => {
      const r = el.getBoundingClientRect();
      return { left: (r.left - origin.left) / zoom, top: (r.top - origin.top) / zoom, bottom: (r.bottom - origin.top) / zoom, mid: (r.left + r.width / 2 - origin.left) / zoom };
    };
    let d = "";
    for (let p = chosen; p.parent; p = p.parent) {
      const card = cardOf(p), up = cardOf(p.parent);
      up.classList.add("line");
      // গুটিয়ে রাখা শাখার ভেতরে রেখা নেই
      if (!card.getClientRects().length) continue;
      const li = card.closest("li"), ul = li.parentElement;
      const from = at(up), to = at(card), item = at(li), group = at(ul);
      if (ul.classList.contains("row")) d += `M${from.mid} ${from.bottom}V${item.top}H${to.mid}V${to.top}`;
      else {
        const inList = ul.parentElement.parentElement.classList.contains("col");
        d += (inList ? `M${group.left} ${from.bottom}` : `M${from.mid} ${from.bottom}V${group.top}H${group.left}`)
          + `V${item.top + 27}H${to.left}`;
      }
    }
    if (d) stage.insertAdjacentHTML("beforeend", `<svg id="lineage" aria-hidden="true"><path d="${d}"/></svg>`);
  };

  // ছোট মানচিত্র: পুরো গাছ, আর এখন কোন অংশ দেখা যাচ্ছে
  const moveMap = () => {
    if (map.hidden) return;
    const k = map.clientWidth / canvas.scrollWidth, s = map.querySelector("i").style;
    s.left = `${canvas.scrollLeft * k}px`;
    s.top = `${canvas.scrollTop * k}px`;
    s.width = `${canvas.clientWidth * k}px`;
    s.height = `${canvas.clientHeight * k}px`;
  };
  const drawMap = () => {
    const w = canvas.scrollWidth, h = canvas.scrollHeight;
    map.hidden = list || (w <= canvas.clientWidth + 1 && h <= canvas.clientHeight + 1);
    if (map.hidden) return;
    const k = Math.min((innerWidth < 700 ? 120 : 190) / w, 120 / h), sharp = devicePixelRatio || 1;
    const paper = map.querySelector("canvas"), pen = paper.getContext("2d");
    map.style.width = `${w * k}px`;
    map.style.height = `${h * k}px`;
    paper.width = w * k * sharp;
    paper.height = h * k * sharp;
    const box = canvas.getBoundingClientRect();
    stage.querySelectorAll(".card").forEach(card => {
      const r = card.getBoundingClientRect();
      if (!r.width) return;
      const strong = card.matches(".selected, .line");
      pen.fillStyle = strong ? "#5c1621" : getComputedStyle(card).getPropertyValue("--c");
      pen.fillRect((r.left - box.left + canvas.scrollLeft) * k * sharp, (r.top - box.top + canvas.scrollTop) * k * sharp,
        Math.max(2, r.width * k) * sharp, Math.max(2, r.height * k) * sharp);
    });
    moveMap();
  };
  let waiting = 0;
  const refresh = () => {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(() => { drawLine(); drawMap(); });
  };

  // মাঝখানের জায়গা ঠিক রেখে ছোট-বড় করা
  const setZoom = z => {
    const next = Math.min(2, Math.max(0.1, z)), k = next / zoom;
    const x = canvas.scrollLeft + canvas.clientWidth / 2, y = canvas.scrollTop + canvas.clientHeight / 2;
    zoom = next;
    stage.style.zoom = zoom;
    canvas.scrollLeft = x * k - canvas.clientWidth / 2;
    canvas.scrollTop = y * k - canvas.clientHeight / 2;
    refresh();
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
    chosen = null;
    refresh();
    stage.querySelectorAll(".selected").forEach(e => e.classList.remove("selected"));
  };

  // নিজে বন্ধ করলে ফোকাস মানুষটির কার্ডে ফেরে, আর বংশের রেখাটি দেখার জন্য থেকে যায়।
  // আবার Esc বা ফাঁকা জায়গায় চাপলে রেখাও মুছে যায়
  const dismiss = () => {
    if (info.hidden) { close(); return; }
    info.hidden = true;
    if (chosen) cardOf(chosen)?.focus({ preventScroll: true });
  };

  const sheet = html => {
    info.hidden = false;
    info.innerHTML = `<button class="btn icon close" aria-label="${tr("বন্ধ", "Close")}">${ICON.close}</button>${html}`;
    info.querySelector(".close").onclick = dismiss;
    info.scrollTop = 0;
    info.focus({ preventScroll: true });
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
    if (!fresh) { location.hash = "#/families"; return; }
    const closed = new Set(branches().filter(li => li.classList.contains("closed")).map(li => personOf(li).id));
    const keep = { zoom, x: canvas.scrollLeft, y: canvas.scrollTop, closed, branch: branch?.id };
    treePage(fresh, focusId, keep);
  };

  const rebuild = data => {
    const next = build({ ...data, id: t.id }, t);
    next.gotPhotos = t.gotPhotos;
    next.gotPhones = t.gotPhones;
    next.gotAddresses = t.gotAddresses;
    for (const p of next.people) { p.photo = next.photos[p.id] || ""; p.phone = next.phones[p.id] || ""; p.address = next.addresses[p.id] || ""; }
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
      if (err.name !== "AbortError") ask({ title: tr("লিংকটি কপি করুন", "Copy this link"), copy: link, icon: ICON.link, cancel: false });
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
        <p>${tr(`${bn(p.gen)} নং প্রজন্ম`, `Generation ${p.gen}`)}${p.female ? ` · ${tr("মেয়ে", "Daughter")}` : ""}${p.late ? ` · ${lateWord(p)}` : ""}</p>
      </div>
      ${years(p) || p.job || p.address ? `<dl class="facts">
        ${years(p) ? `<div><dt>${tr("সাল", "Years")}</dt><dd>${years(p)}</dd></div>` : ""}
        ${p.job ? `<div><dt>${tr("পেশা", "Occupation")}</dt><dd>${esc(noteText(p.job))}</dd></div>` : ""}
        ${p.address ? `<div><dt>${tr("বর্তমান ঠিকানা (শুধু অ্যাডমিন)", "Current address (admin only)")}</dt><dd>${esc(p.address)}</dd></div>` : ""}
      </dl>` : ""}
      <div class="actions">
        ${p.phone ? `<a class="btn primary" href="${esc(telHref(p.phone))}">${ICON.phone} ${esc(p.phone)}</a>` : ""}
        <div class="pair">
          <button class="btn" data-act="branch">${tr("এই শাখা দেখুন", "View this branch")}</button>
          <button class="btn" data-act="share">${tr("শেয়ার", "Share")}</button>
        </div>
        <button class="btn wide" data-act="relate">${tr("সম্পর্ক খুঁজুন", "How are we related?")}</button>
        ${canEdit(t) || t.seed ? "" : `<button class="btn wide" data-act="correct">${tr("ভুল বা বাদ পড়া তথ্য জানান", "Send a correction")}</button>`}
      </div>
      ${family(p.parent?.female ? tr("মা", "Mother") : tr("বাবা", "Father"), p.parent ? person(p.parent) : "")}
      ${family(spouseRole(p), p.spouse ? `<span class="chip plain">${esc(spouseName(p))}</span>` : "")}
      ${family(`${tr("ভাই-বোন", "Siblings")} (${bn(siblings.length)})`, siblings.map(person).join(""))}
      ${family(`${tr("সন্তান", "Children")} (${bn(p.children.length)})`, p.children.map(person).join(""))}
      ${family(tr("পূর্বপুরুষ", "Ancestors"), line.map(person).join(""))}
      ${p.notes.length ? `<ul class="notes">${p.notes.map(n => `<li>${esc(noteText(n))}</li>`).join("")}</ul>` : ""}
      ${canEdit(t) ? `<div class="pair admin">
        <button class="btn" data-act="edit">${ICON.edit} ${tr("সম্পাদনা", "Edit")}</button>
        <button class="btn" data-act="child">+ ${tr("সন্তান যোগ", "Add child")}</button></div>
        ${p.children.length > 1 ? `<button class="btn wide order-open" data-act="order">${tr("সন্তানদের ক্রম সাজান", "Reorder children")}</button>` : ""}` : ""}`);
    info.querySelectorAll("[data-go]").forEach(b => { b.onclick = () => show(t.people[b.dataset.go]); });
    act("branch").onclick = () => showBranch(p);
    act("share").onclick = e => share(p, e.currentTarget);
    act("relate").onclick = () => relate(p);
    if (act("correct")) act("correct").onclick = () => correct(p);
    if (!canEdit(t)) return;
    act("edit").onclick = () => form(p);
    act("child").onclick = () => form(null, p);
    if (act("order")) act("order").onclick = () => reorder(p);
  };

  // সংশোধন পাঠানোর ফর্ম
  const correct = p => {
    sheet(`
      <div class="who"><h2>${tr("সংশোধন পাঠান", "Send a correction")}</h2>
        <p>${esc(tr(`${label(p)} এর বিষয়ে`, `About ${label(p)}`))}</p></div>
      <form>
        <label>${tr("কী ভুল বা কী বাদ পড়েছে?", "What is wrong or missing?")}<textarea id="message" rows="4" maxlength="500" required></textarea></label>
        <label>${tr("আপনার নাম", "Your name")}<input id="sender" maxlength="60" autocomplete="name" required></label>
        <label>${tr("আপনার ফোন (ইচ্ছা হলে)", "Your phone (optional)")}<input id="senderPhone" type="tel" inputmode="tel" maxlength="20" autocomplete="tel"></label>
        <input id="website" class="trap" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="hint">${tr("আপনার নাম ও ফোন শুধু অ্যাডমিন দেখবেন।", "Only the admin sees your name and phone.")}</p>
        <p class="error" id="error" role="alert"></p>
        <div class="actions">
          <button class="btn primary">${tr("পাঠান", "Send")}</button>
          <button type="button" class="btn" data-act="cancel">${tr("বাতিল", "Cancel")}</button>
        </div>
      </form>`);
    act("cancel").onclick = () => panel(p);
    info.querySelector("form").onsubmit = async e => {
      e.preventDefault();
      const error = $("error"), button = e.target.querySelector(".primary");
      const message = $("message").value.trim(), name = $("sender").value.trim(), phone = $("senderPhone").value.trim();
      if (!message || !name) { error.textContent = tr("কী ভুল আর আপনার নাম লিখুন।", "Write what is wrong and your name."); return; }
      if (phone && !/^[\d০-৯+\-\s()]{6,20}$/.test(phone)) { error.textContent = tr("ফোন নম্বরটি ঠিক করে লিখুন।", "Enter a valid phone number."); return; }
      const sent = recentlySent();
      if (sent.length >= 5 || sent.some(at => Date.now() - at < 60000)) {
        error.textContent = tr("একটু পরে আবার পাঠান।", "Please wait a while before sending again.");
        return;
      }
      button.disabled = true;
      error.textContent = "";
      try {
        // লুকানো ঘরটি শুধু স্বয়ংক্রিয় প্রোগ্রাম পূরণ করে
        if (!$("website").value) {
          await store.sendCorrection({ tree: t.id, person: p.id, personName: p.unknown ? "?" : p.name, message, name, phone });
          try { localStorage.setItem("rowhadaha-sent", JSON.stringify([...sent, Date.now()])); } catch {}
        }
      } catch (err) {
        console.error(err);
        error.textContent = tr("পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Not sent. Check your internet and try again.");
        button.disabled = false;
        return;
      }
      sheet(`
        <div class="who"><h2>${tr("ধন্যবাদ", "Thank you")}</h2>
          <p role="status">${tr("আপনার সংশোধন পাঠানো হয়েছে। অ্যাডমিন দেখে ঠিক করবেন।", "Your correction was sent. The admin will check it.")}</p></div>
        <div class="actions"><button class="btn" data-act="back">${tr("ফিরে যান", "Back")}</button></div>`);
      act("back").onclick = () => panel(p);
    };
  };

  // a এর সাথে যার সম্পর্ক জানতে চাওয়া হচ্ছে তাকে বাছাই করা
  const relate = a => {
    sheet(`
      <div class="who"><h2>${tr("সম্পর্ক খুঁজুন", "How are we related?")}</h2>
        <p>${esc(tr(`${label(a)} এর সাথে কার সম্পর্ক জানতে চান?`, `Who do you want to compare with ${label(a)}?`))}</p></div>
      <input id="other" type="search" placeholder="${tr("নাম লিখে খুঁজুন…", "Search by name…")}" aria-label="${tr("নাম লিখে খুঁজুন…", "Search by name…")}" autocomplete="off">
      <div class="picks" id="picks"></div>
      <button class="link" data-act="back">${tr("ফিরে যান", "Back")}</button>`);
    const picks = $("picks");
    $("other").oninput = e => {
      const query = e.target.value;
      const found = t.people.filter(x => x !== a && matches(x, query));
      picks.innerHTML = found.slice(0, 20).map(x => `<button class="pick" data-other="${x.i}">
          <b>${esc(label(x))}</b>
          <small>${x.parent ? esc(tr(`${label(x.parent)} এর সন্তান`, `Child of ${label(x.parent)}`)) : ""}</small>
        </button>`).join("")
        || (query.trim() ? `<p class="hint">${tr("কাউকে পাওয়া যায়নি", "No one found")}</p>` : "");
    };
    picks.onclick = e => {
      const pick = e.target.closest("[data-other]");
      if (pick) related(a, t.people[pick.dataset.other]);
    };
    act("back").onclick = () => panel(a);
    $("other").focus();
  };

  const related = (a, b) => {
    const r = relation(a, b);
    const chip = x => `<button class="chip g${Math.min(x.gen, 9)}" data-go="${x.i}">${esc(label(x))}</button>`;
    const line = (from, to, rel) => `<p>${tr(`<b>${esc(label(to))}</b> হলেন ${esc(label(from))} এর`, `<b>${esc(label(to))}</b> is ${esc(label(from))}'s`)}
      <strong>${esc(tr(rel.bn, rel.en.toLowerCase()))}</strong></p>`;
    const path = (who, people) => people.length > 1 ? `<div class="rel"><h4>${esc(who)}</h4><div class="chips">${people.map(chip).join("<span>→</span>")}</div></div>` : "";
    sheet(`
      <div class="who"><h2>${tr("সম্পর্ক", "Relationship")}</h2></div>
      ${r ? `<div class="answer">${line(a, b, r)}${line(b, a, relation(b, a))}</div>
        ${path(tr(`${label(a)} থেকে উপরের দিকে`, `Up from ${label(a)}`), r.up)}
        ${path(tr(`সেখান থেকে ${label(b)} পর্যন্ত`, `Down to ${label(b)}`), r.down)}`
      : `<p class="answer">${tr("এই বংশতালিকায় দুজনের রক্তের সম্পর্ক পাওয়া যায়নি।", "No blood relation between them was found in this family tree.")}</p>`}
      <p class="hint">${tr("শুধু রক্তের সম্পর্ক ধরা হয়েছে, বিয়ের সূত্রে সম্পর্ক নয়।", "Only blood relations are counted, not relations by marriage.")}</p>
      <div class="actions">
        <button class="btn primary" data-act="again">${tr("অন্য কারও সাথে", "Compare with someone else")}</button>
        <button class="btn" data-act="back">${tr("ফিরে যান", "Back")}</button>
      </div>`);
    info.querySelectorAll("[data-go]").forEach(x => { x.onclick = () => show(t.people[x.dataset.go]); });
    act("again").onclick = () => relate(a);
    act("back").onclick = () => panel(a);
  };

  // ভাই-বোনদের বড় থেকে ছোট সাজানো
  const reorder = parent => {
    const list = [...parent.children];
    const byYear = list.every(c => c.born);
    sheet(`
      <div class="who"><h2>${tr("সন্তানদের ক্রম", "Order of children")}</h2>
        <p>${esc(tr(`${label(parent)} এর সন্তান। সবার বড় জন উপরে রাখুন।`, `Children of ${label(parent)}. Put the eldest at the top.`))}</p></div>
      <ol class="order" id="order"></ol>
      ${byYear ? `<button class="link" data-act="by-year">${tr("জন্ম সাল অনুযায়ী সাজান", "Sort by birth year")}</button>` : ""}
      <p class="error" id="error" role="alert"></p>
      <div class="actions">
        <button class="btn primary" data-act="save">${tr("সংরক্ষণ", "Save")}</button>
        <button class="btn" data-act="cancel">${tr("বাতিল", "Cancel")}</button>
      </div>`);
    const box = $("order");
    const draw = () => {
      box.innerHTML = list.map((c, i) => {
        const move = (by, icon, text) => `<button class="btn icon" data-at="${i}" data-by="${by}" aria-label="${esc(`${label(c)}: ${text}`)}" title="${text}"${list[i + by] ? "" : " disabled"}>${icon}</button>`;
        return `<li><span><b>${bn(i + 1)}. ${esc(label(c))}</b>${years(c) ? `<small>${years(c)}</small>` : ""}</span>
          ${move(-1, ICON.up, tr("উপরে নিন", "Move up"))}${move(1, ICON.down, tr("নিচে নিন", "Move down"))}</li>`;
      }).join("");
    };
    box.onclick = e => {
      const button = e.target.closest("[data-by]");
      if (!button) return;
      const at = +button.dataset.at, by = +button.dataset.by;
      [list[at], list[at + by]] = [list[at + by], list[at]];
      draw();
      // বারবার চাপা যায় যেন, একই মানুষের বোতামে ফোকাস থাকে
      const same = box.children[at + by].querySelector(`[data-by="${by}"]`);
      (same.disabled ? box.children[at + by].querySelector("button:not(:disabled)") : same).focus();
    };
    if (byYear) act("by-year").onclick = () => { list.sort((a, b) => a.born - b.born); draw(); };
    act("cancel").onclick = () => panel(parent);
    act("save").onclick = () => {
      const ids = list.map(c => c.id);
      // অন্য ডিভাইসে পরে যোগ হওয়া সন্তান শেষে থাকে
      const rank = r => { const i = ids.indexOf(r.id); return i < 0 ? ids.length : i; };
      save(() => change(d => {
        const sorted = d.people.filter(r => r.p === parent.id).sort((a, b) => rank(a) - rank(b));
        let next = 0;
        d.people = d.people.map(r => r.p === parent.id ? sorted[next++] : r);
      }), parent.id);
    };
    draw();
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
        <label class="check"><input id="late" type="checkbox"${p?.late ? " checked" : ""}> ${tr("মরহুম / প্রয়াত", "Late (has passed away)")}</label>
        <div class="pair years">
          <label>${tr("জন্ম সাল", "Birth year")}<input id="born" inputmode="numeric" maxlength="4" value="${esc(p?.born || "")}" autocomplete="off"></label>
          <label>${tr("মৃত্যু সাল", "Death year")}<input id="died" inputmode="numeric" maxlength="4" value="${esc(p?.died || "")}" autocomplete="off"></label>
        </div>
        <label>${tr("পেশা", "Occupation")}<input id="job" value="${esc(p?.job || "")}" maxlength="80" autocomplete="off"></label>
        <label>${tr("বর্তমান ঠিকানা (শুধু অ্যাডমিন দেখবেন)", "Current address (admin only)")}<input id="address" value="${esc(p?.address || "")}" maxlength="200" autocomplete="off"></label>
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
    if (p) act("delete").onclick = async () => {
      const ids = [];
      const collect = x => { ids.push(x.id); x.children.forEach(collect); };
      collect(p);
      if (ids.length === t.people.length) { error.textContent = tr("পুরো বংশ মুছতে উপরের বংশ সম্পাদনা বোতাম ব্যবহার করুন।", "To delete the whole family, use the edit family button above."); return; }
      const more = ids.length - 1;
      if (!await ask({
        title: tr("মুছে ফেলবেন?", "Delete?"), ok: tr("মুছে ফেলুন", "Delete"), danger: true,
        text: tr(`${label(p)}${more ? ` এবং বংশের আরও ${bn(more)} জন` : ""} মুছে যাবে। ফেরানো যাবে না।`,
          `${label(p)}${more ? ` and ${more} descendant(s)` : ""} will be deleted. This cannot be undone.`)
      })) return;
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
      const born = toYear($("born").value), died = toYear($("died").value), address = $("address").value.trim();
      const okYear = y => !y || (/^\d{4}$/.test(y) && y >= 1700 && y <= new Date().getFullYear());
      if (!okYear(born) || !okYear(died) || (born && died && +died < +born)) {
        error.textContent = tr("জন্ম ও মৃত্যু সাল ঠিক করে লিখুন (যেমন ১৯৫০)।", "Check the birth and death years (for example 1950).");
        return;
      }
      const id = p ? p.id : newId();
      const record = {
        b: born, d: died, l: $("late").checked || !!died, o: $("job").value.trim(),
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
        if (address !== (p?.address || "")) { await store.setExtra(t.id, "addresses", id, address); t.addresses[id] = address; }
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
    act("delete").onclick = async () => {
      if (!await ask({
        title: tr("পুরো বংশ মুছবেন?", "Delete the whole family?"), ok: tr("পুরো বংশ মুছুন", "Delete family"), danger: true,
        text: tr(`"${t.title}" এর ${bn(t.people.length)} জনের সব তথ্য মুছে যাবে। ফেরানো যাবে না।`,
          `All ${t.people.length} people in "${titleOf(t)}" will be deleted. This cannot be undone.`)
      })) return;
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
    const card = cardOf(p);
    card.classList.add("selected");
    chosen = p;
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
    if (!cardOf(p)) { branch = null; draw(); }
    const card = cardOf(p);
    for (let li = card.closest("li"); li; li = li.parentElement.closest("li")) setOpen(li, true);
    card.classList.add("selected");
    chosen = p;
    info.setAttribute("aria-label", label(p));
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
      refresh();
    } else if (card) show(t.people[card.dataset.i]);
  };
  canvas.onclick = e => { if (info.hidden && !moved && !e.target.closest("button")) close(); };
  $("chart").onclick = () => { list = false; close(); draw(); };
  $("list").onclick = () => { list = true; close(); draw(); };
  $("in").onclick = () => setZoom(zoom * 1.2);
  $("out").onclick = () => setZoom(zoom / 1.2);
  $("fit").onclick = () => {
    setZoom(1);
    const pad = getComputedStyle(canvas);
    const w = canvas.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    const h = canvas.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    // ছোট করলে লেখার মাপ হুবহু অনুপাতে কমে না, তাই কয়েকবার মিলিয়ে নেওয়া হয়
    for (let i = 0; i < 3; i++) {
      const r = stage.getBoundingClientRect();
      // তালিকা অনেক লম্বা, তাই সেখানে শুধু চওড়ায় মেলানো হয়
      const k = Math.min(w / r.width, list ? Infinity : h / r.height);
      if (k < 1) setZoom(zoom * k * 0.995);
    }
  };
  canvas.onscroll = moveMap;
  stage.addEventListener("animationend", refresh);
  new ResizeObserver(refresh).observe(canvas);
  // মানচিত্রে চাপ দিলে বা টানলে সেখানে যায়
  const jump = e => {
    const r = map.getBoundingClientRect();
    canvas.scrollLeft = (e.clientX - r.left) / r.width * canvas.scrollWidth - canvas.clientWidth / 2;
    canvas.scrollTop = (e.clientY - r.top) / r.height * canvas.scrollHeight - canvas.clientHeight / 2;
  };
  map.onpointerdown = e => { map.setPointerCapture(e.pointerId); jump(e); };
  map.onpointermove = e => { if (map.hasPointerCapture(e.pointerId)) jump(e); };
  $("print").onclick = () => print();
  wireSearch([t], id => show(t.people.find(p => p.id === id)));

  // মাউস দিয়ে টেনে সরানো
  let drag = null, moved = false;
  canvas.onpointerdown = e => {
    moved = false;
    if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("button")) return;
    drag = { x: e.clientX + canvas.scrollLeft, y: e.clientY + canvas.scrollTop };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    if (Math.abs(drag.x - e.clientX - canvas.scrollLeft) + Math.abs(drag.y - e.clientY - canvas.scrollTop) > 3) moved = true;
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
  onkeydown = e => { if (e.key === "Escape") dismiss(); };

  // প্রিন্টে পুরো চার্ট এক পাতায় (A4 আড়াআড়ি)
  onbeforeprint = () => {
    const before = zoom;
    const closed = branches().filter(li => li.classList.contains("closed"));
    closed.forEach(li => setOpen(li, true));
    stage.style.zoom = 1;
    stage.style.zoom = Math.min(1, 1020 / stage.offsetWidth, 580 / stage.offsetHeight);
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

// গত ২৪ ঘণ্টায় এই ফোন থেকে কখন কখন সংশোধন পাঠানো হয়েছে
function recentlySent() {
  try { return JSON.parse(localStorage.getItem("rowhadaha-sent") || "[]").filter(at => Date.now() - at < 86400000); }
  catch { return []; }
}

// অ্যাডমিন পাতায় সংশোধনের অনুরোধগুলো
async function loadInbox(box, onCount) {
  let items;
  try { items = await store.corrections(); }
  catch (err) {
    console.error(err);
    box.innerHTML = `<p class="error">${err.code === "permission-denied"
      ? tr("অনুরোধ পড়া যাচ্ছে না। Firebase এ নতুন নিয়ম (rules) প্রকাশ করুন।", "Cannot read corrections. Publish the new rules in Firebase.")
      : tr("অনুরোধ আনা যায়নি। ইন্টারনেট দেখে পাতাটি আবার খুলুন।", "Could not load corrections. Check your internet and reload.")}</p>`;
    return;
  }
  const draw = () => {
    onCount(items.length);
    box.innerHTML = items.map(c => {
      const t = trees.find(x => x.id === c.tree), p = t?.people.find(x => x.id === c.person);
      return `<article class="glass request">
        <h3>${esc(p ? label(p) : c.personName)}</h3>
        <small>${p ? esc(titleOf(t)) : tr("এই মানুষটি আর বংশে নেই", "This person is no longer in the tree")}</small>
        <p>${esc(c.message)}</p>
        <small>${tr("পাঠিয়েছেন", "From")}: ${esc(c.name)}${c.phone ? `, <a href="${esc(telHref(c.phone))}">${esc(c.phone)}</a>` : ""}${c.at ? `, ${c.at.toLocaleDateString(tr("bn-BD", "en-GB"), { dateStyle: "medium" })}` : ""}</small>
        <div class="pair">
          ${p ? `<a class="btn primary" href="${esc(`${url(t)}/${p.id}`)}">${tr("খুলে ঠিক করুন", "Open and fix")}</a>` : ""}
          <button class="btn" data-done="${esc(c.id)}">${tr("সরিয়ে ফেলুন", "Remove")}</button>
        </div>
      </article>`;
    }).join("") || `<p class="hint">${tr("কোনো নতুন অনুরোধ নেই।", "No corrections waiting.")}</p>`;
    box.querySelectorAll("[data-done]").forEach(button => {
      button.onclick = async () => {
        if (!await ask({ title: tr("অনুরোধটি সরাবেন?", "Remove this correction?"), ok: tr("সরিয়ে ফেলুন", "Remove"), danger: true,
          text: tr("এটি আর ফেরানো যাবে না।", "This cannot be undone.") })) return;
        button.disabled = true;
        try {
          await store.removeCorrection(button.dataset.done);
          items = items.filter(c => c.id !== button.dataset.done);
          draw();
        } catch (err) {
          console.error(err);
          button.disabled = false;
          ask({ title: tr("মোছা যায়নি", "Not deleted"), text: tr("আবার চেষ্টা করুন।", "Try again."), cancel: false });
        }
      };
    });
  };
  draw();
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
      && extras(t.photos, v => v.startsWith("data:image/")) && extras(t.phones, () => true)
      && (t.addresses === undefined || extras(t.addresses, () => true)))
    && (file.village === undefined || (Array.isArray(file.village) && file.village.every(x => isId(x?.id)
      && isObject(x.data) && ["history", "person", "photo"].includes(x.data.type)
      && [x.full, x.data.thumb, x.data.photo].every(s => !s || (typeof s === "string" && s.startsWith("data:image/"))))))
    && (file.donors === undefined || (Array.isArray(file.donors) && file.donors.every(x => isId(x?.id) && isObject(x.data)
      && typeof x.phone === "string" && (x.id === "contact" || (typeof x.data.name === "string" && typeof x.data.group === "string")))));
  if (!good) throw new Error("bad-backup");
  return file;
}

async function downloadBackup() {
  const trees = await store.backup();
  if (!trees.length) throw new Error("empty");
  const village = await store.backupVillage();
  const donors = await store.backupDonors();
  const json = JSON.stringify({ app: "rowhadaha", version: 1, saved: new Date().toISOString(), trees, village, donors });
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
  const picker = $("restore-button");
  const busy = on => { download.disabled = picker.disabled = on; };
  picker.onclick = () => input.click();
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
    const list = file.trees.map(t => `• ${t.data.title} (${bn(t.data.people.length)})`)
      .concat(file.village?.length ? [tr(`• গ্রামের পাতা (${bn(file.village.length)})`, `• Village page (${file.village.length} items)`)] : [])
      .concat(file.donors?.length ? [tr("• রক্তদাতার তালিকা (সরানো দাতাও ফিরে আসবেন)", "• Blood donor list (removed donors will return too)")] : []).join("\n");
    if (!await ask({
      title: tr("ব্যাকআপ থেকে ফেরাবেন?", "Restore this backup?"), ok: tr("ফেরান", "Restore"), icon: ICON.upload, danger: true,
      text: tr(
        `${date} এর ব্যাকআপ:\n${list}\n\nএই বংশগুলো ব্যাকআপের অবস্থায় ফিরে যাবে। এরপরে করা পরিবর্তন মুছে যাবে।`,
        `Backup from ${date}:\n${list}\n\nThese family trees will go back to how they were then. Later changes to them will be lost.`)
    })) return;
    busy(true);
    note.textContent = tr("ফেরানো হচ্ছে… পাতাটি বন্ধ করবেন না।", "Restoring… keep this page open.");
    try {
      await store.restore(file.trees);
      if (file.village) await store.restoreVillage(file.village);
      if (file.donors) await store.restoreDonors(file.donors);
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

// অপেক্ষমাণ কাজ: রক্তদাতার নাম ও সংশোধনের অনুরোধ
function pendingSection(panel, state, approved) {
  panel.innerHTML = `<h3>${tr("রক্তদাতার অনুমোদন", "Donor sign-ups")}</h3><div id="sign-ups">${loadingHtml()}</div>
    <h3>${tr("সংশোধনের অনুরোধ", "Corrections")}</h3><div class="tiles" id="inbox"><p class="hint">${tr("আনা হচ্ছে…", "Loading…")}</p></div>`;
  const signUps = panel.querySelector("#sign-ups"), inbox = panel.querySelector("#inbox");
  const counts = { donors: 0, corrections: 0 };
  const count = (key, n) => {
    counts[key] = n;
    const total = counts.donors + counts.corrections, badge = document.getElementById("pending-count");
    if (badge && panel.isConnected) { badge.textContent = bn(total); badge.hidden = !total; }
  };
  loadInbox(inbox, n => count("corrections", n));

  const draw = () => {
    count("donors", state.requests.length);
    signUps.innerHTML = state.failed ? `<p class="error">${tr("আনা যায়নি। ইন্টারনেট ও Firebase নিয়ম দেখে পাতাটি আবার খুলুন।", "Could not load. Check your internet and Firebase rules, then reload.")}</p>`
      : state.requests.length ? requestCards(state) : `<p class="hint">${tr("কেউ অনুমোদনের অপেক্ষায় নেই।", "No one is waiting for approval.")}</p>`;
  };
  signUps.onclick = async e => {
    const button = e.target.closest("[data-approve], [data-reject]");
    if (!button) return;
    const { approve, reject } = button.dataset;
    try {
      if (approve) { button.disabled = true; await approveDonor(state, approve); approved(); }
      else {
        if (!await confirmRemove()) return;
        await store.rejectDonor(reject);
        state.requests = state.requests.filter(r => r.id !== reject);
      }
      draw();
    } catch (err) { button.disabled = false; failed(err); }
  };
  draw();
}

// বংশ: খোলা, নাম বদলানো, মোছা
function familiesSection(panel) {
  const waiting = seeds.filter(x => !trees.some(t => t.id === x.id && !t.seed));
  panel.innerHTML = `
    <p class="hint">${tr("কাউকে যোগ বা সম্পাদনা করতে বংশ খুলে তাঁর উপর চাপ দিন।", "To add or edit a person, open a tree and tap them.")}</p>
    <div class="tiles">
      <a class="glass tile" href="#/add">${tile(ICON.plus, tr("নতুন বংশ যোগ করুন", "Add a new family"), tr("তালিকা লিখে নতুন গাছ বানান", "Type a list to make a new tree"))}</a>
      ${trees.map(t => `<article class="glass family">
        <h3>${esc(titleOf(t))}</h3>
        <small>${bn(named(t))} ${tr("জন", "people")}, ${bn(generations(t))} ${tr("প্রজন্ম", "generations")}</small>
        <div class="pair">
          <a class="btn primary" href="${url(t)}">${tr("খুলুন", "Open")}</a>
          ${canEdit(t) ? `<button class="btn" data-rename="${esc(t.id)}">${tr("নাম বদলান", "Rename")}</button>
          <button class="btn danger" data-drop="${esc(t.id)}">${tr("মুছুন", "Delete")}</button>` : ""}
        </div>
      </article>`).join("")}
      ${waiting.length && !offline ? waiting.map(x => `<button class="glass tile" data-seed="${esc(x.id)}">${tile(ICON.upload, tr("ডাটাবেসে তুলুন", "Copy to the database"), esc(titleOf(x)))}</button>`).join("") : ""}
    </div>`;

  panel.onclick = async e => {
    const button = e.target.closest("[data-seed], [data-rename], [data-drop]");
    if (!button) return;
    const { seed, rename, drop } = button.dataset;
    const t = trees.find(x => x.id === (rename || drop));
    try {
      if (seed) {
        const x = seeds.find(y => y.id === seed);
        button.disabled = true;
        await store.createTree(x.id, { title: x.title, updated: x.updated || "", people: x.people });
        await loadTrees();
        location.hash = `#/tree/${x.id}`;
      } else if (rename) {
        editDialog(tr("বংশের নাম", "Family name"), `
          ${field("title", tr("বাংলা", "Bangla"), t.title, "required")}
          ${field("titleEn", tr("ইংরেজি", "English"), t.titleEn)}`,
          async f => {
            const title = f.title.value.trim(), titleEn = f.titleEn.value.trim();
            if (!title) return;
            await store.updateTree(t.id, d => { d.title = title; d.titleEn = titleEn; });
            Object.assign(t, { title, titleEn });
            familiesSection(panel);
          });
      } else {
        if (!await ask({
          title: tr("পুরো বংশ মুছবেন?", "Delete the whole family?"), ok: tr("পুরো বংশ মুছুন", "Delete family"), danger: true,
          text: tr(`"${t.title}" এর ${bn(t.people.length)} জনের সব তথ্য মুছে যাবে। ফেরানো যাবে না।`,
            `All ${t.people.length} people in "${titleOf(t)}" will be deleted. This cannot be undone.`)
        })) return;
        button.disabled = true;
        await store.removeTree(t.id);
        await loadTrees();
        adminPage();
      }
    } catch (err) {
      button.disabled = false;
      failed(err);
    }
  };
}

function backupSection(panel) {
  panel.innerHTML = `
    <p class="hint">${tr("ফাইলে ফোন নম্বর ও ঠিকানাও থাকে। নিজের কাছে নিরাপদে রাখুন, কাউকে পাঠাবেন না।", "The file includes phone numbers and addresses. Keep it somewhere safe and do not share it.")}</p>
    <div class="tiles">
      <button class="glass tile" id="backup">${tile(ICON.download, tr("ব্যাকআপ ডাউনলোড", "Download backup"), tr("সব তথ্য একটি ফাইলে রাখুন", "Save everything to one file"))}</button>
      <button class="glass tile" id="restore-button">${tile(ICON.upload, tr("ব্যাকআপ থেকে ফেরান", "Restore from backup"), tr("আগের ফাইল থেকে তথ্য ফিরিয়ে আনুন", "Bring data back from a saved file"))}</button>
      <input id="restore" type="file" accept=".json,application/json" hidden>
    </div>
    <p class="hint" id="backup-note" role="status"></p>
    <p class="error" id="backup-error" role="alert"></p>`;
  wireBackup();
}

// বাম পাশে আইকন, উপরে শিরোনাম, নিচে ছোট বর্ণনা
const tile = (icon, title, text) => `<span class="badge">${icon}</span><span><b>${title}</b><small>${text}</small></span>`;

const ADMIN_SECTIONS = [
  ["pending", "অপেক্ষমাণ", "Pending"],
  ["families", "বংশ", "Families"],
  ["donors", "রক্তদাতা", "Blood donors"],
  ["village", "গ্রাম", "Village page"],
  ["backup", "ব্যাকআপ", "Backup"]
];

// প্রতিটি অংশ নিজের ঘরে আঁকে
async function fillSections() {
  const box = id => document.getElementById(`admin-${id}`);
  const pending = box("pending"), families = box("families"), donors = box("donors"), village = box("village");
  familiesSection(families);
  if (offline) return;
  backupSection(box("backup"));
  donors.innerHTML = village.innerHTML = pending.innerHTML = loadingHtml();
  loadVillage().then(({ items, failed }) => { if (village.isConnected) drawVillage(items, failed, village); });
  const state = await loadBlood();
  if (!donors.isConnected) return;
  state.hideRequests = true;
  const drawDonors = () => drawBlood(state, donors);
  drawDonors();
  pendingSection(pending, state, drawDonors);
}

function adminPage() {
  const stat = (label, n) => `<div class="glass"><dt>${label}</dt><dd>${bn(n)}</dd></div>`;

  const loginView = () => `
    <section class="auth">
      <div class="glass auth-card">
        <span class="mark">${ICON.lock}</span>
        <h1>${tr("অ্যাডমিন লগইন", "Admin login")}</h1>
        <p class="sub">${tr("বংশতালিকা সম্পাদনা করতে লগইন করুন।", "Log in to edit the family trees.")}</p>
        <form>
          <label for="email">${tr("ইমেইল", "Email")}</label>
          <div class="field">${ICON.mail}<input id="email" type="email" autocomplete="username" required></div>
          <label for="password">${tr("পাসওয়ার্ড", "Password")}</label>
          <div class="field">${ICON.lock}<input id="password" type="password" autocomplete="current-password" required>
            <button type="button" id="eye" aria-pressed="false" aria-label="${tr("পাসওয়ার্ড দেখান", "Show password")}" title="${tr("পাসওয়ার্ড দেখান", "Show password")}">${ICON.eye}</button>
          </div>
          <p class="error" id="error" role="alert"></p>
          <button class="btn primary wide">${tr("লগইন", "Log in")}</button>
          <button type="button" class="link" id="forgot">${tr("পাসওয়ার্ড ভুলে গেছেন?", "Forgot password?")}</button>
          <p class="hint" id="reset-note" role="status"></p>
        </form>
      </div>
    </section>`;

  const panelView = () => `
    <section class="page admin-page">
      <header class="admin-head">
        <div>
          <h1>${tr("অ্যাডমিন প্যানেল", "Admin panel")}</h1>
          <p>${tr("অপেক্ষমাণ কাজ ও সব সম্পাদনা এক জায়গায়।", "Everything pending and every edit in one place.")}</p>
        </div>
        <button class="btn" id="logout">${ICON.logout} ${tr("লগআউট", "Log out")}</button>
      </header>
      ${offline ? `<p class="glass alert error">${tr("ডাটাবেস পড়া যাচ্ছে না। Firestore এর নিয়ম (rules) প্রকাশ করা হয়েছে কিনা দেখুন।", "Cannot read the database. Check that the Firestore rules are published.")}</p>` : ""}
      <dl class="admin-stats">
        ${stat(tr("বংশ", "Families"), trees.length)}
        ${stat(tr("মানুষ", "People"), trees.reduce((n, t) => n + named(t), 0))}
        ${stat(tr("প্রজন্ম", "Generations"), Math.max(0, ...trees.map(generations)))}
      </dl>
      ${ADMIN_SECTIONS.filter(([id]) => !offline || id === "families").map(([id, bangla, english]) => `
        <section class="admin-section">
          <h2>${tr(bangla, english)}${id === "pending" ? ` <span class="count" id="pending-count" hidden></span>` : ""}</h2>
          <div class="embed" id="admin-${id}"></div>
        </section>`).join("")}
    </section>`;

  app.innerHTML = store.isAdmin ? panelView() : loginView();
  const $ = id => document.getElementById(id);
  if (!store.isAdmin) {
    const eye = $("eye");
    eye.onclick = () => {
      const show = $("password").type === "password";
      $("password").type = show ? "text" : "password";
      eye.setAttribute("aria-pressed", show);
      eye.innerHTML = show ? ICON.eyeOff : ICON.eye;
    };
    $("forgot").onclick = async () => {
      const email = $("email"), note = $("reset-note"), button = $("forgot");
      $("error").textContent = note.textContent = "";
      if (!email.value.trim() || !email.checkValidity()) {
        $("error").textContent = tr("আগে উপরে আপনার ইমেইল লিখুন।", "Enter your email above first.");
        email.focus();
        return;
      }
      button.disabled = true;
      try {
        await store.resetPassword(email.value.trim(), lang);
      } catch (err) {
        // অ্যাকাউন্ট আছে কিনা তা জানানো হয় না
        if (err.code !== "auth/user-not-found") {
          console.error(err);
          $("error").textContent = err.code === "auth/too-many-requests"
            ? tr("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", "Too many tries. Wait a while and try again.")
            : tr("পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Not sent. Check your internet and try again.");
          button.disabled = false;
          return;
        }
      }
      note.textContent = tr("এই ইমেইলে অ্যাকাউন্ট থাকলে পাসওয়ার্ড বদলানোর লিংক পাঠানো হয়েছে। স্প্যাম ফোল্ডারও দেখুন।",
        "If this email has an account, a link to reset the password has been sent. Check your spam folder too.");
      // বারবার চাপা ঠেকাতে
      setTimeout(() => { button.disabled = false; }, 60000);
    };
    app.querySelector("form").onsubmit = async e => {
      e.preventDefault();
      $("error").textContent = $("reset-note").textContent = "";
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
  fillSections();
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
  document.querySelectorAll("dialog.ask").forEach(d => d.close());
  onbeforeprint = onafterprint = onkeydown = null;
  const at = { tree: "families", families: "families", add: "add", admin: "admin", village: "village", blood: "blood" }[page] || "";
  document.querySelectorAll("nav a, .foot a").forEach(a => {
    if (a.hash === "#/add") a.hidden = !store.isAdmin;
    if (a.hash === `#/${at}`) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (page === "tree" && tree) {
    try { await loadExtras(tree); } catch (err) { console.error(err); }
    // লোড হতে হতে অন্য পাতায় চলে গেলে আর আঁকবে না
    if (location.hash.split("/")[2] === id) treePage(tree, person);
  }
  else if (page === "village") villagePage();
  else if (page === "blood") bloodPage(decodeURIComponent(id || ""));
  else if (page === "families") familiesPage();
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
