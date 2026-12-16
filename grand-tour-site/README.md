# Grand Tour: an editable portfolio site (plain HTML, GitHub Pages ready)

Retro space-travel look (flat translucent planets, streaks, ships, condensed type) with a colorful "boxes and tickets" layout.
No build step, no frameworks: just static files.

## Pages
| File | What it is |
|---|---|
| `index.html` | Home page, with links to Art and About me |
| `art.html` | Grid of art cards (image + short description). Click one to open its series |
| `piece.html?p=<id>` | One template file that shows any series: long description + slideshow (22 plates each) |
| `about.html` | About me with five editable paragraphs |
| `data/site-data.js` | **All content and layout** (every box position, size, font, color, text, slide list) |
| `images/` | Placeholder art (generated SVGs). Replace with your own |

## Put it on GitHub Pages
1. Create a repository and upload everything in this folder (keep `.nojekyll`).
2. Settings > Pages > Deploy from a branch > `main` / root.
3. Visit `https://<you>.github.io/<repo>/`. All links are relative, so a project sub-path works.

## Editing
Click **EDIT** (bottom right). A panel opens on the right.
* Click = select. Drag = move. Square handles = resize (Shift keeps ratio on corners). Yellow dot = rotate (Shift snaps 15 deg).
* Double-click text to type. Double-click a card to work on the pieces inside it. Esc steps back out.
* Panel: font (24 built in + **any Google Font by name**), size, weight, italic, caps, alignment, color, spacing, fill, outline, corners, hard shadow, stripes, multiply blend, opacity, links, layers, lock, duplicate, delete, order.
* Add: text, box, circle, streak, image, button, slideshow. On the Art page, **+ Art piece** adds a card and a new detail page.
* Slideshow: select it, then add many pictures at once, reorder, caption, replace, remove, autoplay.
* Keys: arrows nudge (Shift = 10px), Delete removes, Ctrl+D duplicates, Ctrl+Z / Ctrl+Shift+Z undo / redo.

## Publishing your edits (important)
GitHub Pages is static, so the page **cannot save to your repo by itself**. Edits are stored in *your browser*
(localStorage; uploaded pictures in IndexedDB). To make them public:
1. Panel > File > **Export bundle (.zip)**.
2. Unzip into the repo root (it contains `data/site-data.js` and any `images/uploads/...`), overwrite, commit, push.
3. Optional: panel > File > "Discard ALL local edits" so your browser shows the published version again.

To hide the Edit button from visitors set `config.showEditButton` to `false` in `data/site-data.js`; you can still edit by opening any page with `?edit` on the end.
(Anyone can open the editor, but their changes only ever live in their own browser.)

## Known limits
* Layouts are free-positioned on a 1200px canvas that scales to the window. Phones (< 700px) get an automatic stacked view with decoration hidden; **editing needs a desktop-size screen**.
* Text is drawn by JavaScript, so search engines and link previews see little content.
* Google Fonts need an internet connection; offline you get fallback fonts.
* Browser storage can be cleared by the browser/you: export now and then.
* No multi-select, grouping UI or alignment guides (optional 10px snap grid only).
* Inline formatting is limited to bold / italic / underline / links.
