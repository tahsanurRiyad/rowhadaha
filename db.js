/*
  ডাটাবেস (Firebase)। নিচের তথ্যগুলো গোপন নয়; নিরাপত্তা আসে firestore.rules থেকে।

  গঠন:
    trees/{বংশ}                 { title, updated, people: [{id, p, n, f, w, notes}] }
    trees/{বংশ}/photos/{ব্যক্তি}   { src }     সবাই দেখে
    trees/{বংশ}/phones/{ব্যক্তি}   { phone }   শুধু অ্যাডমিন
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

  const limit = promise => Promise.race([promise,
    new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 10000))]);

  const treeRef = id => fs.doc(db, "trees", id);
  const subRef = (id, kind, pid) => fs.doc(db, "trees", id, kind, pid);

  async function readSub(id, kind, field) {
    const snap = await limit(fs.getDocs(fs.collection(db, "trees", id, kind)));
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
      return value ? fs.setDoc(ref, { [kind === "photos" ? "src" : "phone"]: value }) : fs.deleteDoc(ref);
    },

    removePeople: (id, pids) =>
      removeAll(pids.flatMap(p => [subRef(id, "photos", p), subRef(id, "phones", p)])),

    async removeTree(id) {
      const subs = await Promise.all(["photos", "phones"].map(k => fs.getDocs(fs.collection(db, "trees", id, k))));
      await removeAll(subs.flatMap(s => s.docs.map(d => d.ref)));
      await fs.deleteDoc(treeRef(id));
    }
  };
})();
