# assetra365.com

Static site on Cloudflare Pages (a push to `main` deploys). One source document, real pages.

- `src/site.html` — the whole site: styles, header, one `<main data-page="…">` per page,
  footer, the assistant. **Edit this file.**
- `python3 build.py` — writes `/index.html`, `/services/index.html`, … plus `404.html`,
  `sitemap.xml` and `robots.txt`, each page with its own title, description, canonical and
  structured data (the FAQ page's schema is read from its own questions). Titles and
  descriptions live in `PAGES` at the top of `build.py`.
- Commit the source **and** the generated files; Cloudflare Pages publishes the repo as-is.
- `inkplop/`, `look-closer/`, `tapri-tycoon/` are the app privacy/support pages; untouched.

Old `#/services`-style links still work: the page sends them on to `/services`.

## The 3D night on the home page

One continuous shot driven by scroll, drawn live in the browser: Manhattan at 5:30 PM, orbit, a
hall in Ahmedabad, Manhattan at 6:42 AM. Plain ES modules, no bundler.

- `assets/home.js` — chooses film or stills, runs the words, the clocks and the file drawer.
- `assets/journey/journey.js` — the shot: which place is on, lens, glow, haze, resolution that follows
  the machine. `city.js`, `earth.js`, `hall.js` are the three places; `common.js` is shared.
- Visitors with reduced motion get the stills in `assets/stills/` and a button that plays the film.
  `?motion` forces the film, `?still` forces the stills.
- The hall is modelled and lit offline: `src/hall/build_hall.py <work> [px] [samples]` (needs `pip install bpy`),
  then `src/hall/pack_hall.py <work> assets/journey`. The stone screen is `src/hall/jali-pattern.html`.

Credits: three.js (MIT, `assets/vendor/three/LICENSE`); Anek Latin and Anek Gujarati by Ek Type (OFL,
`assets/fonts/OFL.txt`); wall, floor and wood textures from Poly Haven (CC0); Earth from NASA Blue Marble
and Black Marble (public domain).
