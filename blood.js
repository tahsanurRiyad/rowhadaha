/*
  রক্তদাতার তালিকা। নিজে রাজি হলে তবেই নাম ওঠে। ফোন নম্বর শুধু অ্যাডমিন দেখেন।
*/

const GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const PHONE_OK = /^[\d০-৯+\-\s()]{6,20}$/;
const today10 = () => new Date().toLocaleDateString("en-CA");
// শেষ রক্তদানের পর চার মাস না হলে
const gaveRecently = last => !!last && Date.now() - new Date(last) < 120 * 86400000;
const lastText = last => last
  ? `${tr("শেষ রক্তদান", "Last donated")}: ${new Date(last).toLocaleDateString(tr("bn-BD", "en-GB"), { month: "long", year: "numeric" })}` : "";
const uiError = text => Object.assign(new Error(text), { ui: text });

const donorFields = (d = {}) => `
  ${field("name", tr("নাম", "Name"), d.name, 'required maxlength="60"')}
  <label>${tr("রক্তের গ্রুপ", "Blood group")}<select name="group" required>
    <option value="">${tr("বাছাই করুন", "Choose")}</option>
    ${GROUPS.map(g => `<option${d.group === g ? " selected" : ""}>${g}</option>`).join("")}
  </select></label>
  ${field("phone", tr("ফোন নম্বর (শুধু অ্যাডমিন দেখবেন)", "Phone number (only the admin sees it)"), d.phone, 'type="tel" required maxlength="20"')}
  ${field("area", tr("এখন কোথায় থাকেন (ইচ্ছা হলে, সবাই দেখবে)", "Where you are now (optional, public)"), d.area, 'maxlength="100"')}
  ${field("last", tr("শেষ কবে রক্ত দিয়েছেন (ইচ্ছা হলে)", "Last donation date (optional)"), d.last, `type="date" max="${today10()}"`)}`;

const consent = text => `<label class="check"><input name="agree" type="checkbox" required> ${text}</label>`;

function readDonor(f) {
  const data = { name: f.name.value.trim(), group: f.group.value, area: f.area.value.trim(), last: f.last.value };
  const phone = f.phone.value.trim();
  if (!data.name || !GROUPS.includes(data.group)) throw uiError(tr("নাম ও রক্তের গ্রুপ দিন।", "Enter the name and blood group."));
  if (!PHONE_OK.test(phone)) throw uiError(tr("ফোন নম্বরটি ঠিক করে লিখুন।", "Enter a valid phone number."));
  return { data, phone };
}

// যে কেউ নিজের নাম পাঠায়, অ্যাডমিন অনুমোদন করলে তালিকায় ওঠে
function joinDonors() {
  editDialog(tr("রক্তদাতা হিসেবে নাম দিন", "Sign up as a donor"), `
    ${donorFields()}
    <input name="website" class="trap" tabindex="-1" autocomplete="off" aria-hidden="true">
    ${consent(tr("আমার বয়স ১৮ বা বেশি। আমার নাম ও রক্তের গ্রুপ সবার জন্য দেখাতে রাজি।", "I am 18 or older and agree to show my name and blood group to everyone."))}`,
    async f => {
      const { data, phone } = readDonor(f);
      const sent = recentlySent();
      if (sent.length >= 5 || sent.some(at => Date.now() - at < 60000)) throw uiError(tr("একটু পরে আবার পাঠান।", "Please wait a while before sending again."));
      // লুকানো ঘরটি শুধু স্বয়ংক্রিয় প্রোগ্রাম পূরণ করে
      if (!f.website.value) {
        try { await store.sendDonor({ ...data, phone }); }
        catch (err) {
          console.error(err);
          throw uiError(tr("পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Not sent. Check your internet and try again."));
        }
        try { localStorage.setItem("rowhadaha-sent", JSON.stringify([...sent, Date.now()])); } catch {}
      }
      ask({ title: tr("ধন্যবাদ", "Thank you"), text: tr("অ্যাডমিন দেখে আপনার নাম তালিকায় তুলবেন।", "The admin will check and add your name."), icon: ICON.drop, cancel: false });
    }, tr("পাঠান", "Send"));
}

// যাঁরা এখন রক্ত দিতে পারবেন তাঁরা আগে
const sortDonors = donors => [...donors].sort((a, b) => gaveRecently(a.last) - gaveRecently(b.last) || a.name.localeCompare(b.name, "bn"));
const donorInfo = (d, extra = "") => `<span class="group">${esc(d.group)}</span>
  <div><h3>${esc(d.name)}</h3>
    ${d.area ? `<small>${esc(d.area)}</small>` : ""}
    ${d.last ? `<small>${esc(lastText(d.last))}</small>` : ""}
    ${gaveRecently(d.last) ? `<small class="recent">${tr("সম্প্রতি দিয়েছেন", "Donated recently")}</small>` : ""}
    ${extra}</div>`;

const loadingHtml = () => `<div class="loading" role="status" aria-label="${tr("লোড হচ্ছে…", "Loading…")}"><i></i><i></i></div>`;

async function loadBlood() {
  const state = { donors: [], contact: "", phones: {}, requests: [], group: "", failed: false };
  try {
    const all = await store.donors();
    state.contact = all.find(d => d.id === "contact")?.contact || "";
    state.donors = all.filter(d => d.id !== "contact");
    if (store.isAdmin) [state.phones, state.requests] = await Promise.all([store.donorPhones(), store.donorRequests()]);
  } catch (err) { console.error(err); state.failed = true; }
  return state;
}

// group থাকলে (#/blood/O%2B) সেই গ্রুপ বাছাই করা অবস্থায় খোলে
async function bloodPage(group) {
  app.innerHTML = loadingHtml();
  const state = await loadBlood();
  if (GROUPS.includes(group)) state.group = group;
  if (location.hash.split("/")[1] === "blood") drawBlood(state);
}

const callLink = number => `<a href="${esc(telHref(number))}">${esc(number)}</a>`;

// অনুমোদনের অপেক্ষায় থাকা নামগুলো
const requestCards = ({ requests, phones }) => `<div class="donors">${requests.map(r => `<article class="glass donor">
  <span class="group">${esc(r.group)}</span>
  <div><h3>${esc(r.name)}</h3>
    <small>${callLink(r.phone)}</small>
    ${r.area ? `<small>${esc(r.area)}</small>` : ""}
    ${Object.values(phones).includes(r.phone) ? `<small class="error">${tr("এই নম্বরে আগেই একজন আছেন", "This number is already listed")}</small>` : ""}</div>
  <div class="pair">
    <button class="btn primary" data-approve="${esc(r.id)}">${tr("অনুমোদন", "Approve")}</button>
    <button class="btn" data-reject="${esc(r.id)}">${tr("বাতিল", "Reject")}</button>
  </div>
</article>`).join("")}</div>`;

async function approveDonor(state, requestId) {
  const { id, phone, at, ...data } = state.requests.find(r => r.id === requestId);
  await store.saveDonor(id, data, phone, true);
  state.requests = state.requests.filter(r => r.id !== id);
  state.donors = [...state.donors.filter(d => d.id !== id), { ...data, id }];
  state.phones[id] = phone;
}

const confirmRemove = () => ask({ title: tr("সরিয়ে ফেলবেন?", "Remove this?"), ok: tr("সরান", "Remove"), danger: true, text: tr("এটি আর ফেরানো যাবে না।", "This cannot be undone.") });
const failed = err => {
  console.error(err);
  ask({ title: tr("হয়নি", "That did not work"), text: tr("আবার চেষ্টা করুন।", "Try again."), cancel: false });
};

function drawBlood(state, host = app) {
  const admin = store.isAdmin && !state.failed;
  const { donors, contact, phones, requests, group } = state;
  const shown = sortDonors(donors.filter(d => !group || d.group === group));
  const count = g => donors.filter(d => d.group === g).length;
  // যে গ্রুপে দাতা আছেন শুধু সেগুলোই বোতাম
  const filled = GROUPS.filter(g => count(g) || g === group), missing = GROUPS.filter(g => !count(g));
  const chip = (value, text) => `<button class="btn" data-group="${value}" aria-pressed="${group === value}">${text}</button>`;

  host.innerHTML = `
    <section class="page blood">
      <h1>${tr("রক্তদাতা", "Blood donors")}</h1>
      <p class="lead">${tr("জরুরি প্রয়োজনে রক্তের গ্রুপ বেছে দাতা খুঁজুন।", "In an emergency, pick a blood group to find a donor.")}</p>
      ${state.failed ? `<p class="glass alert error">${tr("তথ্য আনা যায়নি। ইন্টারনেট দেখে পাতাটি আবার খুলুন।", "Could not load. Check your internet and reload.")}</p>` : ""}
      ${contact ? `<p class="glass contact">${tr("দাতার সাথে যোগাযোগ করতে ফোন করুন", "To reach a donor, call")}: <b>${callLink(contact)}</b></p>`
        : `<p class="hint">${admin ? tr("যোগাযোগ নম্বর দেওয়া হয়নি। দর্শকরা যাতে ফোন করতে পারেন, নম্বরটি যোগ করুন।", "No contact number set. Add one so visitors can call.")
          : tr("দাতার সাথে যোগাযোগ করতে গ্রামের অ্যাডমিনকে জানান।", "To reach a donor, contact the village admin.")}</p>`}
      <div class="blood-actions">
        <button class="btn primary" id="join">${ICON.drop} ${tr("রক্তদাতা হিসেবে নাম দিন", "Sign up as a donor")}</button>
        ${admin ? `<button class="btn" id="add-donor">${ICON.plus} ${tr("দাতা যোগ করুন", "Add donor")}</button>
          <button class="btn" id="contact">${ICON.phone} ${tr("যোগাযোগ নম্বর", "Contact number")}</button>` : ""}
      </div>

      ${admin && requests.length && !state.hideRequests ? `<h2>${tr("অনুমোদনের অপেক্ষায়", "Waiting for approval")} (${bn(requests.length)})</h2>
        ${requestCards(state)}` : ""}

      ${donors.length ? `<div class="groups" role="group" aria-label="${tr("রক্তের গ্রুপ", "Blood group")}">
        ${chip("", `${tr("সব", "All")} (${bn(donors.length)})`)}${filled.map(g => chip(g, `${g} (${bn(count(g))})`)).join("")}
      </div>` : ""}
      ${shown.length ? `<div class="donors">${shown.map(d => `<article class="glass donor">
        ${donorInfo(d, admin && phones[d.id] ? `<small>${callLink(phones[d.id])}</small>` : "")}
        ${admin ? `<div class="pair">
          <button class="btn" data-edit="${esc(d.id)}">${ICON.edit} ${tr("সম্পাদনা", "Edit")}</button>
          <button class="btn danger" data-remove="${esc(d.id)}">${tr("সরান", "Remove")}</button>
        </div>` : ""}
      </article>`).join("")}</div>`
      : `<p class="hint">${tr("এই তালিকায় এখনও কোনো দাতা নেই।", "No donors listed yet.")}</p>`}
      ${donors.length && missing.length ? `<p class="hint">${tr("এখনও দাতা নেই", "No donors yet for")}: ${missing.join(", ")}</p>` : ""}
      <p class="hint">${tr("তালিকা থেকে নাম সরাতে অ্যাডমিনকে জানান।", "To remove your name, tell the admin.")}</p>
    </section>`;

  const redraw = () => drawBlood(state, host);
  const put = (id, data, phone) => {
    state.donors = [...state.donors.filter(d => d.id !== id), { ...data, id }];
    state.phones[id] = phone;
    redraw();
  };
  const editDonor = d => editDialog(d ? tr("সম্পাদনা", "Edit") : tr("দাতা যোগ করুন", "Add donor"), `
    ${donorFields(d ? { ...d, phone: phones[d.id] } : {})}
    ${d ? "" : consent(tr("এই ব্যক্তি তালিকায় নাম দিতে রাজি হয়েছেন।", "This person has agreed to be listed."))}`,
    async f => {
      const { data, phone } = readDonor(f);
      const id = d?.id || store.newDonorId();
      await store.saveDonor(id, data, phone);
      put(id, data, phone);
    });

  host.querySelector("#join").onclick = joinDonors;
  if (admin) {
    host.querySelector("#add-donor").onclick = () => editDonor();
    host.querySelector("#contact").onclick = () => editDialog(tr("যোগাযোগ নম্বর", "Contact number"), `
      ${field("contact", tr("এই নম্বরটি সবাই দেখবে", "Everyone will see this number"), contact, 'type="tel" maxlength="20"')}`,
      async f => {
        const value = f.contact.value.trim();
        if (value && !PHONE_OK.test(value)) throw uiError(tr("ফোন নম্বরটি ঠিক করে লিখুন।", "Enter a valid phone number."));
        await store.saveContact(value);
        state.contact = value;
        redraw();
      });
  }

  host.querySelector(".blood").onclick = async e => {
    const button = e.target.closest("[data-group], [data-approve], [data-reject], [data-edit], [data-remove]");
    if (!button) return;
    const { group: chosen, approve, reject, edit, remove } = button.dataset;
    try {
      if (chosen !== undefined) { state.group = chosen; redraw(); }
      else if (edit) editDonor(donors.find(d => d.id === edit));
      else if (approve) {
        button.disabled = true;
        await approveDonor(state, approve);
        redraw();
      } else {
        if (!await confirmRemove()) return;
        if (reject) { await store.rejectDonor(reject); state.requests = requests.filter(r => r.id !== reject); }
        else { await store.removeDonor(remove); state.donors = donors.filter(d => d.id !== remove); delete phones[remove]; }
        redraw();
      }
    } catch (err) { button.disabled = false; failed(err); }
  };
}
