# Rowhadaha village family trees

A static website: no server, no database, nothing to pay for.

| File | Purpose |
|---|---|
| `index.html` | The page; lists which tree files to load |
| `app.js`, `style.css` | How it works and looks |
| `data/*.js` | One file per family tree |

## Host it free on GitHub Pages

1. Create a free account at github.com.
2. Click **+ → New repository**. Name it `rowhadaha`, choose **Public**, and create it.
3. Click **uploading an existing file**, then drag in `index.html`, `app.js`, `style.css`, `README.md` and the whole `data` folder. Click **Commit changes**.
4. Open **Settings → Pages**. Under **Branch**, pick `main` and `/ (root)`, then **Save**.
5. After a minute or two the site is at `https://YOUR-USERNAME.github.io/rowhadaha/`.

A custom domain such as `.com` costs money. The `github.io` address is free.

## Fix or add a name

On GitHub, open the file in `data`, click the pencil icon, edit, and **Commit changes**.

- One person per line.
- A child is indented 2 spaces more than the parent.
- `*` after a name means daughter.
- `|` adds a note (wife, address and so on).
- `?` means the name is not known.
- `>` after a name shows that person's children side by side in the chart.

## Add a photo or phone number

1. Open a tree, tap a person, then **ছবি / ফোন যোগ করুন**. Choose a photo or type a number and save.
2. This is saved **only on that device**. A yellow bar appears at the top.
3. Press **ডাউনলোড** in that bar. You get the updated tree file, for example `mohammad-kha.js`.
4. Upload it to the `data` folder on GitHub, replacing the old one. Now everyone sees it.

Keep the file name exactly the same (your browser may add `(1)` to a second download).
Upload one person's changes before someone else edits, or one file will overwrite the other.
Visitors can try the edit button, but it cannot change the public site.

## Add another family

1. On the site, open **নতুন বংশ যোগ**, type the tree, and download the file.
2. Upload it into the `data` folder.
3. In `index.html`, add one line next to the existing one:

```html
<script src="data/new-family.js"></script>
```

The add page does not save anything by itself, so download the file before leaving it.

## Privacy

The site is public to anyone who has the link, and a public repository shows the data too.
It includes names of living people and children, so ask families before adding details,
and get each person's permission before adding their photo or phone number.
Anyone can copy a published number or photo, and GitHub keeps old versions even after you delete them.
The page asks search engines not to list it (the `noindex` line in `index.html`).
