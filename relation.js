/*
  দুজনের রক্তের সম্পর্ক (একই বংশের ভেতরে)। বিয়ের সূত্রে সম্পর্ক ধরা হয় না।
  relation(a, b) বলে b, a এর কে হন। সম্পর্ক না থাকলে null।
*/

// p নিজে থেকে শুরু করে উপরের দিকে সবাই
const lineOf = p => p ? [p, ...lineOf(p.parent)] : [];

function relation(a, b) {
  const mine = lineOf(a), theirs = lineOf(b);
  const up = mine.findIndex(p => theirs.includes(p)); // a থেকে সাধারণ পূর্বপুরুষ
  if (up < 0 || a === b) return null;
  const common = mine[up], down = theirs.indexOf(common);
  const [bn, en] = kinship(a, b, up, down);
  return { bn, en, up: mine.slice(0, up + 1), down: theirs.slice(0, down + 1).reverse() };
}

function kinship(a, b, up, down) {
  const f = b.female;
  const pick = (male, female) => f ? female : male;
  const great = n => "Great-".repeat(n);
  const cap = s => s[0].toUpperCase() + s.slice(1).toLowerCase();

  // সরাসরি বংশধর
  if (!up) {
    const bn = [pick("ছেলে", "মেয়ে"), pick("নাতি", "নাতনি"), pick("পুতি", "পুতনি")][down - 1];
    const en = down === 1 ? pick("Son", "Daughter") : cap(great(down - 2) + pick("grandson", "granddaughter"));
    return [bn || `${digits(down)} প্রজন্ম নিচের বংশধর`, en];
  }

  // বাবা/মায়ের দিক: দাদা-দাদি না নানা-নানি
  const mother = !!a.parent?.female;
  const elder = mother ? pick("নানা", "নানি") : pick("দাদা", "দাদি");

  // সরাসরি পূর্বপুরুষ
  if (!down) {
    if (up === 1) return [pick("বাবা", "মা"), pick("Father", "Mother")];
    const bn = [elder, "পর" + elder][up - 2];
    const en = cap(great(up - 2) + pick("grandfather", "grandmother"));
    return [bn || `${digits(up)} প্রজন্ম উপরের পূর্বপুরুষ`, `${en} (${mother ? "maternal" : "paternal"})`];
  }

  const gap = up - down; // b কত প্রজন্ম উপরে
  const near = Math.min(up, down); // ১ হলে আপন ভাই-বোনের ধারা
  const far = near > 1 ? "দূর সম্পর্কের " : "";

  // ইংরেজি
  let en;
  if (near === 1) {
    if (!gap) en = pick("Brother", "Sister");
    else {
      const base = gap > 0 ? pick("uncle", "aunt") : pick("nephew", "niece");
      const n = Math.abs(gap);
      // great-uncle, কিন্তু grandnephew
      en = cap(n === 1 ? base : gap > 0 ? great(n - 1) + base : great(n - 2) + "grand" + base);
    }
  } else {
    const degree = ["First", "Second", "Third"][near - 2] || `${near - 1}th`;
    const removed = Math.abs(gap);
    en = `${degree} cousin` + (removed ? `, ${["once", "twice"][removed - 1] || `${removed} times`} removed` : "");
  }

  // বাংলা
  let bn;
  if (!gap) {
    const sibling = pick("ভাই", "বোন");
    if (near === 1) bn = sibling;
    else {
      // দুজনের বাবা/মা কে কার কী, সেই অনুযায়ী
      const side = mother
        ? (b.parent.female ? "খালাতো" : "মামাতো")
        : (b.parent.female ? "ফুফাতো" : "চাচাতো");
      bn = `${near > 2 ? far : ""}${side} ${sibling}`;
    }
  } else if (gap === 1) {
    bn = far + (mother ? pick("মামা", "খালা") : pick("চাচা", "ফুফু"));
  } else if (gap === -1) {
    bn = far + (b.parent.female ? pick("ভাগ্নে", "ভাগ্নি") : pick("ভাতিজা", "ভাতিজি"));
  } else if (gap > 1) {
    bn = [far + elder, far + "পর" + elder][gap - 2] || `${digits(gap)} প্রজন্ম উপরের আত্মীয়`;
  } else {
    const young = [pick("নাতি", "নাতনি"), pick("পুতি", "পুতনি")][-gap - 2];
    bn = young ? far + young : `${digits(-gap)} প্রজন্ম নিচের আত্মীয়`;
  }
  return [bn, en];
}

const digits = n => String(n).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);
