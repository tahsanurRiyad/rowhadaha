# Rowhadaha village family trees

A free website: pages on GitHub Pages, data in Firebase (Spark plan).

Live site: https://tahsanurriyad.github.io/rowhadaha/

| File | Purpose |
|---|---|
| `index.html`, `style.css` | The page and its look |
| `app.js` | Trees, search and admin editing |
| `relation.js` | Works out how two people in a tree are related |
| `village.js` | Village page: history, notable people and photo gallery |
| `blood.js` | Blood donor list and sign-up |
| `db.js` | Firebase connection and admin user ID |
| `firestore.rules` | Who may read and write (paste into Firebase) |
| `data/mohammad-kha.js` | First tree; shown only if the database is empty or unreachable |

## Firebase setup (once)

1. Firebase console → **Firestore Database → Rules**. Replace everything with the contents of `firestore.rules`, then **Publish**.
2. **Authentication → Settings → User actions**: turn off **Enable create (sign-up)**.
3. Open the site's **অ্যাডমিন** page, log in, and press **ডাটাবেসে তুলুন** to copy the first tree into the database.

## Editing (admin only)

- Tap a person → **সম্পাদনা** to change name, notes, photo or phone, or to delete.
- **+ সন্তান যোগ** adds a child.
- **সন্তানদের ক্রম সাজান** (on the parent) puts siblings in order, eldest first.
- The pencil button above a tree renames or deletes the whole tree.
- **নতুন বংশ** adds a family from a typed list.

Deleting cannot be undone, and the free plan has no automatic backups, so download a backup after making changes.

## Backup and restore

On the **অ্যাডমিন** page:

- **ব্যাকআপ ডাউনলোড** saves every tree, photo and phone number to one file.
- **ব্যাকআপ থেকে ফেরান** puts the trees in that file back as they were. Trees that are not in the file are left alone.

The file contains phone numbers. Keep it private and never add it to this repository.

## Admin dashboard

The **অ্যাডমিন** page has sections: **অপেক্ষমাণ** (donor sign-ups and corrections), **বংশ**, **রক্তদাতা**, **গ্রাম** and **ব্যাকআপ**. People inside a tree are still edited by opening the tree and tapping them.

## Village page

Log in, open **গ্রাম**, and use the buttons to write the history, add notable people and upload photos. Publish the current `firestore.rules` first. Photos are stored in Firestore, so the free plan's 1 GB limit applies. Restoring a backup brings village items back but does not remove ones added later.

## Blood donors

On the **রক্ত** page anyone can sign up; the name appears only after the admin approves it. Names, blood groups, area and last donation date are public. Phone numbers are admin only, so set a public **যোগাযোগ নম্বর** for people to call. Publish the current `firestore.rules` first. Restoring a backup also brings back donors removed since.

## Corrections from relatives

Anyone can tap a person → **ভুল বা বাদ পড়া তথ্য জানান** and send a correction. Nothing in the tree changes by itself: read it on the **অ্যাডমিন** page, fix the tree, then remove the request.

Publish the current `firestore.rules` in the Firebase console first, or sending fails. The form limits repeat sends, but a determined spammer can get around that; turn on Firebase App Check if it happens.

## Forgot password

On the login page, type the admin email and press **পাসওয়ার্ড ভুলে গেছেন?**. Firebase emails a reset link; check the spam folder. The admin email must be a mailbox you can open.

## Who sees what

- Names, notes and photos: everyone.
- Birth and death years, late marking and occupation: everyone.
- Phone numbers and current addresses: admin only. Publish the current `firestore.rules` before saving addresses.
- Corrections, with the sender's name and phone: admin only.

Get a person's permission before adding their photo or number.
`data/mohammad-kha.js` stays public on GitHub and does not change when you edit on the site.
