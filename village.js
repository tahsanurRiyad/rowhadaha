/*
  গ্রামের পাতা: ইতিহাস, কৃতি মানুষ ও ছবিঘর। সবাই দেখে, শুধু অ্যাডমিন বদলান।
*/

const isImage = s => typeof s === "string" && s.startsWith("data:image/");
// ইংরেজি না থাকলে বাংলাটিই দেখানো হয়
const either = (bangla, english) => tr(bangla || english || "", english || bangla || "");

// লম্বা দিক side পিক্সেলে ছোট করে; max অক্ষরের বেশি হলে মান আরও কমায়
async function resizePhoto(file, side, quality, max = Infinity) {
  const img = new Image(), src = URL.createObjectURL(file);
  img.src = src;
  try { await img.decode(); } finally { URL.revokeObjectURL(src); }
  const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  let out = c.toDataURL("image/jpeg", quality);
  while (out.length > max && quality > 0.3) out = c.toDataURL("image/jpeg", quality -= 0.1);
  return out;
}

// ফর্মসহ জানালা। save ব্যর্থ হলে জানালা খোলা থাকে, লেখা হারায় না।
function editDialog(title, fields, save, label) {
  const box = document.createElement("dialog");
  box.className = "ask edit";
  box.setAttribute("aria-label", title);
  box.innerHTML = `
    <form>
      <h2>${esc(title)}</h2>
      ${fields}
      <p class="error" role="alert"></p>
      <div class="pair">
        <button type="button" class="btn" data-cancel>${tr("বাতিল", "Cancel")}</button>
        <button class="btn primary">${esc(label || tr("সংরক্ষণ", "Save"))}</button>
      </div>
    </form>`;
  document.body.append(box);
  box.showModal();
  const form = box.querySelector("form"), error = box.querySelector(".error"), submit = form.querySelector(".primary");
  box.onkeydown = e => e.stopPropagation();
  box.onclose = () => box.remove();
  box.querySelector("[data-cancel]").onclick = () => box.close();
  form.onsubmit = async e => {
    e.preventDefault();
    submit.disabled = true;
    error.textContent = "";
    try {
      await save(form.elements);
      box.close();
    } catch (err) {
      console.error(err);
      error.textContent = err.ui ? err.ui : err.code === "permission-denied"
        ? tr("সংরক্ষণ হয়নি। Firebase এ নতুন নিয়ম (rules) প্রকাশ করুন।", "Not saved. Publish the new rules in Firebase.")
        : err.message === "bad-photo" ? tr("ছবিটি খোলা যায়নি। JPG বা PNG ছবি দিন।", "Could not open the photo. Use a JPG or PNG.")
        : tr("সংরক্ষণ হয়নি। ইন্টারনেট ও অ্যাডমিন লগইন দেখে আবার চেষ্টা করুন।", "Not saved. Check your internet and admin login, then try again.");
      submit.disabled = false;
    }
  };
}

const field = (name, label, value = "", attrs = "") =>
  `<label>${label}<input name="${name}" value="${esc(value)}" autocomplete="off" ${attrs}></label>`;
const area = (name, label, value = "", attrs = "") =>
  `<label>${label}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const readPhoto = work => work().catch(() => { throw new Error("bad-photo"); });

// বড় করে ছবি দেখা
function viewPhoto(photos, start) {
  const box = document.createElement("dialog");
  box.className = "ask viewer";
  box.setAttribute("aria-label", tr("ছবি", "Photo"));
  box.innerHTML = `
    <img alt="">
    <p></p>
    <div class="pair">
      <button class="btn" data-step="-1">${tr("আগের", "Previous")}</button>
      <button class="btn" data-close>${tr("বন্ধ", "Close")}</button>
      <button class="btn" data-step="1">${tr("পরের", "Next")}</button>
    </div>`;
  document.body.append(box);
  const img = box.querySelector("img"), caption = box.querySelector("p");
  let at = start;
  const show = async () => {
    const photo = photos[at];
    // বড় ছবি আসার আগে ছোটটি দেখানো হয়
    img.src = isImage(photo.thumb) ? photo.thumb : "";
    img.alt = caption.textContent = either(photo.caption, photo.captionEn);
    box.querySelectorAll("[data-step]").forEach(b => { b.disabled = !photos[at + +b.dataset.step]; });
    try {
      photo.full ||= await store.villageFull(photo.id);
      if (photos[at] === photo && isImage(photo.full)) img.src = photo.full;
    } catch (err) { console.error(err); }
  };
  const step = by => { if (photos[at + by]) { at += by; show(); } };
  box.onclick = e => {
    const button = e.target.closest("button");
    if (e.target === box || button?.matches("[data-close]")) box.close();
    else if (button) step(+button.dataset.step);
  };
  box.onkeydown = e => {
    e.stopPropagation();
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  };
  box.onclose = () => box.remove();
  box.showModal();
  show();
}

async function loadVillage() {
  let items = [], failed = false;
  try { items = await store.village(); }
  catch (err) { console.error(err); failed = true; }
  return { items, failed };
}

async function villagePage() {
  app.innerHTML = loadingHtml();
  const { items, failed } = await loadVillage();
  // আনতে আনতে অন্য পাতায় চলে গেলে আর আঁকবে না
  if (location.hash.split("/")[1] === "village") drawVillage(items, failed);
}

const villagePeople = items => items.filter(x => x.type === "person").sort((a, b) => a.at - b.at);
const villagePhotos = items => items.filter(x => x.type === "photo").sort((a, b) => b.at - a.at);
// প্রথম পাতা ও গ্রামের পাতা দুটোতেই ব্যবহার হয়
const notableCard = (p, tools = "") => `<article class="glass notable">
        ${isImage(p.photo) ? `<img class="avatar big" src="${esc(p.photo)}" alt="">` : `<span class="avatar big">${esc([...new Intl.Segmenter("bn").segment(either(p.name, p.nameEn))][0]?.segment || "")}</span>`}
        <h3>${esc(either(p.name, p.nameEn))}</h3>
        <p>${esc(either(p.about, p.aboutEn))}</p>
        ${tools}
      </article>`;
const photoCard = (p, i, tools = "") => `<figure class="glass">
        <button class="shot" data-view="${i}" aria-label="${esc(either(p.caption, p.captionEn) || tr("ছবি বড় করে দেখুন", "View photo"))}">
          ${isImage(p.thumb) ? `<img src="${esc(p.thumb)}" alt="" loading="lazy">` : ""}</button>
        ${either(p.caption, p.captionEn) ? `<figcaption>${esc(either(p.caption, p.captionEn))}</figcaption>` : ""}
        ${tools}
      </figure>`;

function drawVillage(items, failed, host = app) {
  const admin = store.isAdmin && !failed;
  const history = items.find(x => x.id === "history");
  const people = villagePeople(items);
  const photos = villagePhotos(items);
  const text = history ? either(history.text, history.textEn) : "";

  const head = (title, id, button) => `<div class="section-head"><h2>${title}</h2>
    ${admin ? `<button class="btn" id="${id}">${button}</button>` : ""}</div>`;
  const tools = (id, edit) => admin ? `<div class="pair">
    ${edit ? `<button class="btn" data-edit="${esc(id)}">${ICON.edit} ${tr("সম্পাদনা", "Edit")}</button>` : ""}
    <button class="btn danger" data-remove="${esc(id)}">${tr("মুছুন", "Remove")}</button></div>` : "";
  // খালি অংশ শুধু অ্যাডমিন দেখেন, যাতে তথ্য যোগ করতে পারেন
  const empty = `<p class="hint">${tr("এখনও কিছু যোগ করা হয়নি।", "Nothing added yet.")}</p>`;
  const part = (has, html) => has || admin ? html : "";
  const nothing = !admin && !failed && !text && !people.length && !photos.length;

  host.innerHTML = `
    <section class="page village">
      <h1>${tr("আমাদের রৌহাদহ", "Our Rowhadaha")}</h1>
      ${failed ? `<p class="glass alert error">${tr("তথ্য আনা যায়নি। ইন্টারনেট দেখে পাতাটি আবার খুলুন।", "Could not load. Check your internet and reload.")}</p>` : ""}

      ${host === app ? aboutVillage() : ""}
      ${nothing ? `<p class="hint">${tr("গ্রামের ইতিহাস, কৃতি মানুষ ও ছবি সংগ্রহ করা হচ্ছে।", "We are collecting the village's history, notable people and photos.")}</p>` : ""}

      ${part(text, `${head(tr("গ্রামের ইতিহাস", "Village history"), "edit-history", `${ICON.edit} ${tr("ইতিহাস লিখুন", "Write history")}`)}
      ${text ? `<div class="glass history">${text.split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join("")}</div>` : empty}`)}

      ${part(people.length, `${head(tr("কৃতি মানুষ", "Notable people"), "add-person", `${ICON.plus} ${tr("মানুষ যোগ করুন", "Add person")}`)}
      ${people.length ? `<div class="notables">${people.map(p => notableCard(p, tools(p.id, true))).join("")}</div>` : empty}`)}

      ${part(photos.length, `${head(tr("ছবিঘর", "Photo gallery"), "add-photo", `${ICON.upload} ${tr("ছবি যোগ করুন", "Add photos")}`)}
      ${photos.length ? `<div class="gallery">${photos.map((p, i) => photoCard(p, i, tools(p.id, false))).join("")}</div>` : empty}`)}
    </section>`;

  const redraw = () => drawVillage(items, failed, host);
  const put = item => {
    const at = items.findIndex(x => x.id === item.id);
    if (at >= 0) items[at] = item; else items.push(item);
    redraw();
  };

  const editHistory = () => editDialog(tr("গ্রামের ইতিহাস", "Village history"), `
    ${area("text", tr("বাংলায় (অনুচ্ছেদের মাঝে একটি ফাঁকা লাইন)", "In Bangla (blank line between paragraphs)"), history?.text, 'rows="10" maxlength="20000"')}
    ${area("textEn", tr("ইংরেজিতে (ইচ্ছা হলে)", "In English (optional)"), history?.textEn, 'rows="5" maxlength="20000"')}`,
    async f => {
      const data = { type: "history", text: f.text.value.trim(), textEn: f.textEn.value.trim() };
      await store.saveVillage("history", data);
      put({ ...data, id: "history" });
    });

  const editPerson = p => editDialog(p ? tr("সম্পাদনা", "Edit") : tr("কৃতি মানুষ যোগ করুন", "Add a notable person"), `
    ${field("name", tr("নাম (বাংলা)", "Name (Bangla)"), p?.name, 'required maxlength="100"')}
    ${field("nameEn", tr("ইংরেজি নাম", "Name (English)"), p?.nameEn, 'maxlength="100"')}
    ${area("about", tr("পরিচয় ও অবদান", "Who they are and what they did"), p?.about, 'rows="4" maxlength="1000"')}
    ${area("aboutEn", tr("ইংরেজিতে (ইচ্ছা হলে)", "In English (optional)"), p?.aboutEn, 'rows="3" maxlength="1000"')}
    <label>${p?.photo ? tr("নতুন ছবি (ইচ্ছা হলে)", "New photo (optional)") : tr("ছবি (ইচ্ছা হলে)", "Photo (optional)")}<input name="file" type="file" accept="image/*"></label>`,
    async f => {
      const chosen = f.file.files[0];
      const data = {
        type: "person", at: p?.at || Date.now(),
        name: f.name.value.trim(), nameEn: f.nameEn.value.trim(), about: f.about.value.trim(), aboutEn: f.aboutEn.value.trim(),
        photo: chosen ? await readPhoto(() => shrinkPhoto(chosen)) : p?.photo || ""
      };
      const id = p?.id || store.newVillageId();
      await store.saveVillage(id, data);
      put({ ...data, id });
    });

  const addPhotos = () => editDialog(tr("ছবি যোগ করুন", "Add photos"), `
    <label>${tr("ছবি (একসাথে কয়েকটি বাছাই করা যায়)", "Photos (you can choose several)")}<input name="files" type="file" accept="image/*" multiple required></label>
    ${field("caption", tr("ক্যাপশন (ইচ্ছা হলে)", "Caption (optional)"), "", 'maxlength="200"')}
    ${field("captionEn", tr("ইংরেজি ক্যাপশন", "Caption in English"), "", 'maxlength="200"')}
    <p class="hint">${tr("ছবি সবাই দেখতে পাবে। যাঁদের ছবি, তাঁদের অনুমতি নিন।", "Everyone can see these. Ask the people in them first.")}</p>`,
    async f => {
      const caption = f.caption.value.trim(), captionEn = f.captionEn.value.trim();
      // একটি ব্যর্থ হলে আবার চাপলে আগেরগুলো দ্বিতীয়বার ওঠে না
      f.files.done ||= new Set();
      for (const file of f.files.files) {
        if (f.files.done.has(file)) continue;
        const full = await readPhoto(() => resizePhoto(file, 1400, 0.82, 700000));
        const thumb = await readPhoto(() => resizePhoto(file, 420, 0.72));
        const data = { type: "photo", at: Date.now(), caption, captionEn, thumb };
        const id = store.newVillageId();
        await store.saveVillage(id, data, full);
        f.files.done.add(file);
        put({ ...data, id, full });
      }
    });

  if (admin) {
    host.querySelector("#edit-history").onclick = editHistory;
    host.querySelector("#add-person").onclick = () => editPerson();
    host.querySelector("#add-photo").onclick = addPhotos;
  }

  host.querySelector(".village").onclick = async e => {
    const view = e.target.closest("[data-view]"), edit = e.target.closest("[data-edit]"), remove = e.target.closest("[data-remove]");
    if (view) viewPhoto(photos, +view.dataset.view);
    else if (edit) editPerson(items.find(x => x.id === edit.dataset.edit));
    else if (remove) {
      if (!await ask({ title: tr("মুছে ফেলবেন?", "Remove this?"), ok: tr("মুছে ফেলুন", "Remove"), danger: true, text: tr("এটি আর ফেরানো যাবে না।", "This cannot be undone.") })) return;
      try {
        await store.removeVillage(remove.dataset.remove);
        items = items.filter(x => x.id !== remove.dataset.remove);
        redraw();
      } catch (err) {
        console.error(err);
        ask({ title: tr("মোছা যায়নি", "Not removed"), text: tr("আবার চেষ্টা করুন।", "Try again."), cancel: false });
      }
    }
  };
}
