# Risee website

The product page at https://risee.gochris.work, served by GitHub Pages from this `website` branch (root folder). Plain HTML, no build step to deploy: push and it is live.

- `index.html`, `style.css`, `page.js`: the page and its demos.
- `qp.js`: the quick panel geometry for the browser. Generated, do not edit.
- `tools/`: draws the quick panel, eye panel and window mockups from the app's own geometry (`Sources/Risee/QuickInput/RingGeometry.swift` etc.). Run `node tools/build.mjs` after changing them; it fills the marked parts of `index.html` and rewrites `qp.js`.
- `CNAME`: the custom domain. Keep it, or Pages forgets the domain.
