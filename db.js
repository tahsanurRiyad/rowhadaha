/*
  ডাটাবেস (Firebase)। নিচের তথ্যগুলো গোপন নয়; নিরাপত্তা আসে firestore.rules থেকে।

  গঠন:
    trees/{বংশ}                 { title, updated, people: [{id, p, n, f, w, notes, b, d, l, o}] }
    trees/{বংশ}/photos/{ব্যক্তি}   { src }     সবাই দেখে
    trees/{বংশ}/phones/{ব্যক্তি}   { phone }   শুধু অ্যাডমিন
    trees/{বংশ}/addresses/{ব্যক্তি} { address } শুধু অ্যাডমিন
    village/{id}              { type: history|person|photo, ... }   সবাই দেখে
    village/{id}/full/image   { src }   ছবিঘরের বড় ছবি, চাপ দিলে আনা হয়
    donors/{id}               { name, group, area, last }  সবাই দেখে (donors/contact = যোগাযোগ নম্বর)
    donorPhones/{id}          { phone }                    শুধু অ্যাডমিন
    donorRequests/{id}        যে কেউ পাঠায়, শুধু অ্যাডমিন দেখে
    corrections/{id}  { tree, person, personName, message, name, phone, at }   যে কেউ পাঠায়, শুধু অ্যাডমিন দেখে
*/
const store = (() => {
  const config = {
    apiKey: "AIzaSyC23rX0E2JJkOigqw1R4VNo8m5EXMsoEWA",
    authDomain: "rowhadaha-f925b.firebaseapp.com",
    projectId: "rowhadaha-f925b",
    storageBucket: "rowhadaha-f925b.firebasestorage.app",
    messagingSenderId: "466306583348",
    appId: "1:466306583348:web:584285ee68d9db38eab361"
  };
  const ADMIN = "0geW2MDY1IStFOGezCkTy5kREAH2";
  const SDK = "https://www.gstatic.com/firebasejs/13.5.1/firebase-";
  let fs, au, db, auth;

  const limit = (promise, ms = 10000) => Promise.race([promise,
    new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

  const treeRef = id => fs.doc(db, "trees", id);
  const subRef = (id, kind, pid) => fs.doc(db, "trees", id, kind, pid);

  async function readSub(id, kind, field) {
    const snap = await limit(fs.getDocsFromServer(fs.collection(db, "trees", id, kind)));
    return Object.fromEntries(snap.docs.map(d => [d.id, d.data()[field]]));
  }

  // একসাথে সর্বোচ্চ ৫০০টি পরিবর্তন করা যায়
  async function removeAll(refs) {
    for (let i = 0; i < refs.length; i += 450) {
      const batch = fs.writeBatch(db);
      refs.slice(i, i + 450).forEach(r => batch.delete(r));
      await batch.commit();
    }
  }

  // [ref, data] এর তালিকা লেখে, data না থাকলে মুছে ফেলে। ছবি ভারী, তাই অল্প অল্প করে।
  async function writeAll(writes) {
    for (let i = 0; i < writes.length; i += 100) {
      const batch = fs.writeBatch(db);
      for (const [ref, data] of writes.slice(i, i + 100)) data ? batch.set(ref, data) : batch.delete(ref);
      // সংযোগ না থাকলে commit অনন্তকাল অপেক্ষা করে
      await limit(batch.commit(), 60000);
    }
  }

  const KINDS = [["photos", "src"], ["phones", "phone"], ["addresses", "address"]];

  const villageRef = id => fs.doc(db, "village", id);
  const fullRef = id => fs.doc(db, "village", id, "full", "image");

  return {
    isAdmin: false,

    async init(onUser) {
      const [app, a, f] = await limit(Promise.all(["app", "auth", "firestore"].map(m => import(`${SDK}${m}.js`))));
      au = a; fs = f;
      const fire = app.initializeApp(config);
      db = fs.getFirestore(fire);
      auth = au.getAuth(fire);
      await limit(auth.authStateReady());
      this.isAdmin = auth.currentUser?.uid === ADMIN;
      au.onAuthStateChanged(auth, user => {
        const admin = user?.uid === ADMIN;
        if (admin !== this.isAdmin) { this.isAdmin = admin; onUser(); }
      });
    },

    async login(email, password) {
      const { user } = await au.signInWithEmailAndPassword(auth, email, password);
      if (user.uid !== ADMIN) {
        await au.signOut(auth);
        throw new Error("not-admin");
      }
      this.isAdmin = true;
    },

    // ইমেইলে পাসওয়ার্ড বদলানোর লিংক পাঠায়
    resetPassword(email, language) {
      auth.languageCode = language;
      return limit(au.sendPasswordResetEmail(auth, email), 20000);
    },

    async logout() {
      this.isAdmin = false;
      await au.signOut(auth);
    },

    async listTrees() {
      // সার্ভার থেকেই আনা হয়, যাতে সংযোগ না থাকলে ফাঁকা তালিকা না দেখায়
      const snap = await limit(fs.getDocsFromServer(fs.collection(db, "trees")));
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    },

    photos: id => readSub(id, "photos", "src"),
    phones: id => readSub(id, "phones", "phone"),
    addresses: id => readSub(id, "addresses", "address"),

    async createTree(id, data) {
      await fs.runTransaction(db, async tx => {
        if ((await tx.get(treeRef(id))).exists()) throw new Error("exists");
        tx.set(treeRef(id), data);
      });
    },

    // সবচেয়ে নতুন তথ্যের উপর পরিবর্তন করে, তাই দুই ডিভাইস থেকে করলেও হারায় না
    updateTree(id, change) {
      return fs.runTransaction(db, async tx => {
        const snap = await tx.get(treeRef(id));
        if (!snap.exists()) throw new Error("missing");
        const data = snap.data();
        change(data);
        tx.set(treeRef(id), data);
        return data;
      });
    },

    setExtra(id, kind, pid, value) {
      const ref = subRef(id, kind, pid);
      return value ? fs.setDoc(ref, { [Object.fromEntries(KINDS)[kind]]: value }) : fs.deleteDoc(ref);
    },

    removePeople: (id, pids) =>
      removeAll(pids.flatMap(p => KINDS.map(([kind]) => subRef(id, kind, p)))),

    // সব বংশ, ছবি ও ফোন নম্বর (শুধু অ্যাডমিন)
    async backup() {
      const out = [];
      for (const { id, ...data } of await this.listTrees()) {
        const [photos, phones, addresses] = await Promise.all(KINDS.map(([kind, field]) => readSub(id, kind, field)));
        out.push({ id, data, photos, phones, addresses });
      }
      return out;
    },

    // ফাইলের প্রতিটি বংশ হুবহু আগের মতো করে। ফাইলে নেই এমন বংশে হাত দেয় না।
    async restore(trees) {
      for (const t of trees) {
        // পুরোনো ফাইলে যে ধরনের তথ্য নেই, তাতে হাত দেয় না
        const kinds = KINDS.filter(([kind]) => t[kind]);
        const old = await Promise.all(kinds.map(([kind, field]) => readSub(t.id, kind, field)));
        // আগে সব লেখে, তারপর বাড়তিগুলো মোছে; মাঝপথে থামলে কিছু হারায় না
        await writeAll(kinds.flatMap(([kind, field]) =>
          Object.entries(t[kind]).map(([pid, v]) => [subRef(t.id, kind, pid), { [field]: v }])));
        await limit(fs.setDoc(treeRef(t.id), t.data), 60000);
        await writeAll(kinds.flatMap(([kind], i) =>
          Object.keys(old[i]).filter(pid => !(pid in t[kind])).map(pid => [subRef(t.id, kind, pid)])));
      }
    },

    // গ্রামের পাতা
    async village() {
      const snap = await limit(fs.getDocsFromServer(fs.collection(db, "village")), 20000);
      return snap.docs.map(d => ({ ...d.data(), id: d.id }));
    },
    newVillageId: () => fs.doc(fs.collection(db, "village")).id,
    async villageFull(id) {
      const snap = await limit(fs.getDoc(fullRef(id)), 30000);
      return snap.data()?.src || "";
    },
    saveVillage(id, data, full) {
      const batch = fs.writeBatch(db);
      batch.set(villageRef(id), data);
      if (full) batch.set(fullRef(id), { src: full });
      return limit(batch.commit(), 60000);
    },
    removeVillage(id) {
      const batch = fs.writeBatch(db);
      batch.delete(villageRef(id));
      batch.delete(fullRef(id));
      return limit(batch.commit());
    },
    async backupVillage() {
      const out = [];
      for (const { id, ...data } of await this.village())
        out.push({ id, data, full: data.type === "photo" ? await this.villageFull(id) : "" });
      return out;
    },
    // ফাইলের জিনিসগুলো ফিরিয়ে আনে; পরে যোগ করা কিছু মোছে না
    async restoreVillage(items) {
      for (const x of items) await this.saveVillage(x.id, x.data, x.full);
    },

    // রক্তদাতা
    async donors() {
      const snap = await limit(fs.getDocsFromServer(fs.collection(db, "donors")));
      return snap.docs.map(d => ({ ...d.data(), id: d.id }));
    },
    async donorPhones() {
      const snap = await limit(fs.getDocsFromServer(fs.collection(db, "donorPhones")));
      return Object.fromEntries(snap.docs.map(d => [d.id, d.data().phone]));
    },
    async donorRequests() {
      const snap = await limit(fs.getDocsFromServer(
        fs.query(fs.collection(db, "donorRequests"), fs.orderBy("at", "desc"), fs.limit(100))));
      return snap.docs.map(d => ({ ...d.data(), id: d.id }));
    },
    sendDonor: data =>
      limit(fs.addDoc(fs.collection(db, "donorRequests"), { ...data, at: fs.serverTimestamp() }), 15000),
    newDonorId: () => fs.doc(fs.collection(db, "donors")).id,
    // অনুমোদন হলে অনুরোধটি একই সাথে মুছে যায়
    saveDonor(id, data, phone, approved) {
      const batch = fs.writeBatch(db);
      batch.set(fs.doc(db, "donors", id), data);
      batch.set(fs.doc(db, "donorPhones", id), { phone });
      if (approved) batch.delete(fs.doc(db, "donorRequests", id));
      return limit(batch.commit());
    },
    removeDonor(id) {
      const batch = fs.writeBatch(db);
      batch.delete(fs.doc(db, "donors", id));
      batch.delete(fs.doc(db, "donorPhones", id));
      return limit(batch.commit());
    },
    rejectDonor: id => limit(fs.deleteDoc(fs.doc(db, "donorRequests", id))),
    saveContact: contact => limit(fs.setDoc(fs.doc(db, "donors", "contact"), { contact })),
    async backupDonors() {
      const [all, phones] = await Promise.all([this.donors(), this.donorPhones()]);
      return all.map(({ id, ...data }) => ({ id, data, phone: phones[id] || "" }));
    },
    async restoreDonors(items) {
      for (const x of items) {
        if (x.id === "contact") await this.saveContact(x.data.contact || "");
        else await this.saveDonor(x.id, x.data, x.phone);
      }
    },

    // আত্মীয়দের পাঠানো সংশোধন
    sendCorrection: data =>
      limit(fs.addDoc(fs.collection(db, "corrections"), { ...data, at: fs.serverTimestamp() }), 15000),

    async corrections() {
      const snap = await limit(fs.getDocsFromServer(
        fs.query(fs.collection(db, "corrections"), fs.orderBy("at", "desc"), fs.limit(100))));
      return snap.docs.map(d => ({ ...d.data(), id: d.id, at: d.data().at?.toDate() }));
    },

    removeCorrection: id => limit(fs.deleteDoc(fs.doc(db, "corrections", id))),

    async removeTree(id) {
      const subs = await Promise.all(KINDS.map(([k]) => fs.getDocs(fs.collection(db, "trees", id, k))));
      await removeAll(subs.flatMap(s => s.docs.map(d => d.ref)));
      await fs.deleteDoc(treeRef(id));
    }
  };
})();
