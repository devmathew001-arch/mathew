# سهلها لي — sahlahaly site

A static site: real 3D background (three.js / WebGL), Arabic-first RTL with an English
switch, liquid-glass surfaces, a device that morphs phone → tablet → laptop, and a
purchase page that prepares an order by email.

## Files

| File | What it is |
| --- | --- |
| `index.html` | the site: hero, the device section, modules, trades, the live system, the honest block |
| `buy.html` | the order page (name, business, phone, email, chosen system) |
| `styles.css` | all styling: glass surfaces, RTL/LTR, the device morph |
| `content.js` | **the offer list.** Every card, trade, ticker item and buy-page option is generated from it |
| `main.js` | language switch, the device cycle, reveals, card tilt, sticky nav |
| `buy.js` | the order form, order reference, mailto hand-off |
| `scene.js` | the WebGL scene: chrome knot on the logo, particles, orbit rings |
| `assets/` | the logo cut out of the original file, favicons |

## Editing what we offer

Open `content.js`. Each entry has `ar` and `en` copy and a `status` of `live` or `soon`.
Add, remove or reword an entry and the homepage cards, the trade grid, the ticker and the
buy page all follow. Nothing else needs touching.

Only Miaadi is `live`. Everything else stays `soon` until it is actually finished.

## Running it locally

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

There is no build step. three.js loads from a CDN, so the page needs a connection for the
3D background; without it the site falls back to its gradient background and still works.

## Notes

- The logo is never redrawn: `assets/logo.png` is cut out of the original image file.
- No prices, no customer counts and no reviews are published anywhere on the site.
- The order page charges nothing. It builds the order and opens the customer's mail app;
  no licence key is issued before a real payment flow exists.

## The four offerings and the expanded view

`content.js` holds four entries: bookings, menu, teacher sites, invitations. Each one
carries a `visual` key (`book`, `menu`, `site`, `invite`) that picks the picture drawn in
the card tile, and the copy in Arabic and English.

Clicking a card opens the expanded system view (`#system-view` in `index.html`). The panel
grows out of the card and holds `#system-mount`. That element is the mount point: put the
real system there (an iframe pointing at the app, or the app bundle) and delete
`.system-soon`, which is the placeholder that says the system is still being built.
`data-system` on the mount tells you which offering was opened.
