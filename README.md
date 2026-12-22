# Rowhadaha village family trees

A free website: pages on GitHub Pages, data in Firebase (Spark plan).

Live site: https://tahsanurriyad.github.io/rowhadaha/

| File | Purpose |
|---|---|
| `index.html`, `style.css` | The page and its look |
| `app.js` | Trees, search and admin editing |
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
- The pencil button above a tree renames or deletes the whole tree.
- **নতুন বংশ** adds a family from a typed list.

Deleting cannot be undone, and the free plan has no automatic backups.

## Who sees what

- Names, notes and photos: everyone.
- Phone numbers: admin only.

Get a person's permission before adding their photo or number.
`data/mohammad-kha.js` stays public on GitHub and does not change when you edit on the site.
