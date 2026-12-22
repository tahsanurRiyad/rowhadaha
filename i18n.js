/* বাংলা / English */

let lang = "bn";
try { if (localStorage.getItem("rowhadaha-lang") === "en") lang = "en"; } catch {}

// একই লেখার দুই ভাষা
const tr = (bangla, english) => lang === "en" ? english : bangla;

// ইংরেজি বানান। অ্যাডমিন কারও "ইংরেজি নাম" লিখলে সেটিই আগে দেখানো হয়।
const EN = Object.fromEntries(Object.entries({
  "মোহাম্মদ খাঁ এর বংশতালিকা": "Family Tree of Mohammad Khan",
  "মোহাম্মদ খাঁ": "Mohammad Khan", "নেদু খাঁ": "Nedu Khan", "তিনকুড়ি খাঁ": "Tinkuri Khan", "আছর খাঁ": "Asar Khan",
  "কলি খাঁ": "Koli Khan", "অলি খাঁ": "Oli Khan", "নাম ?": "Name ?", "কাজেম খাঁ": "Kazem Khan", "আজম খাঁ": "Azam Khan",
  "সাহামত আলী": "Sahamat Ali", "তমস উদ্দিন": "Tomos Uddin", "সামসুদ্দিন": "Shamsuddin", "মাহমুদা": "Mahmuda",
  "পিপরার মা": "Pipra's Mother", "হামিদের মা": "Hamid's Mother", "আবুল কাজীর মা": "Abul Kazi's Mother", "মংলা": "Mongla",
  "সামসুর রহমান খান": "Shamsur Rahman Khan", "তোফাজ্জল হোসেন খান": "Tofazzal Hossain Khan",
  "মাহফুজুল আলম খান": "Mahfuzul Alam Khan", "মোহাম্মদ আলী খান": "Mohammad Ali Khan",
  "সামসুন নাহার খান": "Shamsun Nahar Khan", "বাদশা": "Badsha", "গোলাপ": "Golap",
  "রতন": "Ratan", "রাহি": "Rahi", "নিলিমা": "Nilima", "জারা": "Zara", "জেইন": "Zain", "প্রভা": "Prova",
  "রেজু": "Reju", "রেজা": "Reza", "বাবু": "Babu", "রোমান": "Roman", "রকিব": "Rakib", "রিগান": "Rigan", "রিতা": "Rita", "রিমন": "Rimon",
  "রাজা": "Raja", "ফয়সাল": "Faisal", "ফুয়াদ": "Fuad", "রত্না": "Ratna", "রুশো": "Rusho", "রুকসানা": "Ruksana",
  "রিয়াদ": "Riyad", "রৌদ্র": "Roudro", "রুবেল": "Rubel", "রিদিতা": "Ridita", "রাউফ": "Rauf", "রুবা": "Ruba",
  "রাফিউ": "Rafiu", "রূপকথা": "Rupkotha", "নিহাদ": "Nihad", "রসি": "Rosi", "রিচা": "Richa", "ইনসিয়া": "Insiya",
  "ঋতু": "Ritu", "রিন্টু": "Rintu", "রাদ": "Raad", "রুওয়াইফি": "Ruwaifi",
  "রশিদ": "Rashid", "লাইজু": "Laiju", "মনির": "Monir", "হেলাল": "Helal", "সুমন": "Sumon", "রিপন": "Ripon", "রাজন": "Rajon",
  "শান্তি": "Shanti", "জবা": "Joba", "হিরু": "Hiru", "মুক্তা": "Mukta", "লিটন": "Liton", "মিতু": "Mitu", "মলি": "Moli",
  "সরোয়ার": "Sarwar", "নিকেল": "Nikel", "সেলিনা": "Selina", "মনি": "Moni", "সোহাগ": "Sohag", "সোহানা": "Sohana", "পান্না": "Panna",
  "সেতারা": "Setara", "জুবায়ের": "Zubayer", "হেলেনা": "Helena", "সূচনা": "Suchona", "সুমী": "Sumi", "হীরা": "Hira",
  "সেলিম": "Selim", "চায়না": "Chayna", "সামু": "Samu",
  "মজনু": "Majnu", "শাহিন": "Shahin", "তুহিন": "Tuhin", "রুহিন": "Ruhin", "ফাহিম": "Fahim", "মিহিন": "Mihin",
  "শাফিন": "Shafin", "মেয়ে": "Daughter", "উষা": "Usha", "লেলিন": "Lelin", "স্টেলিন": "Stalin", "পলিন": "Polin", "বুলু": "Bulu",
  "গিয়াস": "Gias", "হামিদ": "Hamid", "আবুল কাজী": "Abul Kazi",
  "মালেক": "Malek", "খালেক": "Khalek", "কল্পনা": "Kalpona", "বর্ণা": "Borna", "স্বর্ণা": "Sworna", "সোনাভান": "Sonavan", "লিচু": "Lichu",
  "কুলকান্দি": "Kulkandi", "আমেনা খাতুন": "Amena Khatun", "১. ময়না, ২. রাবু": "1. Moyna, 2. Rabu", "রাবেয়া": "Rabeya",
  "খোশবু": "Khoshbu", "১. সুফিয়া (?), ২. ফিরোজা (?)": "1. Sufia (?), 2. Firoza (?)",
  "ফটিক গ্রুপ": "Fatik group", "অন্য গ্রুপ (?)": "Another group (?)", "বিন্দু চেয়ারম্যান এর দাদী": "Grandmother of Bindu Chairman",
  "স্ত্রী: কুলকান্দি": "Wife: Kulkandi", "৩ ভাই ও ৪ বোন": "3 brothers and 4 sisters",
  "স্ত্রী: আমেনা খাতুন": "Wife: Amena Khatun", "৫ ছেলে ও ২ মেয়ে": "5 sons and 2 daughters",
  "স্ত্রী: ১. ময়না, ২. রাবু": "Wives: 1. Moyna, 2. Rabu", "স্ত্রী: রাবেয়া": "Wife: Rabeya", "স্ত্রী: খোশবু": "Wife: Khoshbu",
  "নিঃসন্তান": "No children", "থাকেন: ময়মনসিংহ": "Lives in Mymensingh", "থাকেন: জামালপুর": "Lives in Jamalpur",
  "স্ত্রী: ১. সুফিয়া (?)": "Wife 1: Sufia (?)", "২. ফিরোজা (?)": "2: Firoza (?)"
}).map(([k, v]) => [k.normalize("NFC"), v]));

const english = text => EN[text.normalize("NFC")];
