# adeelahmad.net

Source for [adeelahmad.net](https://adeelahmad.net/): the journey, technology timeline, skills, projects and Medium writing as plain static pages (the "Atlas" look: white with one ultramarine accent, Spectral headings over Inter, wide pages that show the data densely).

## What goes in here

Only publication copy. The private working record (transcripts, exports, CV drafts, client detail) stays outside this repository and must never be committed: this repo is public, including its history.

- `data/journey.json`: the story chapters on the opening view
- `data/public-timeline.json`: milestones, projects and the skills inventory
- `data/medium.json`: saved Medium posts, refreshed daily; safe index entries link to Medium when their full text cannot pass the privacy checks
- `data/writing-links.json`: which Medium post belongs to which milestone
- `data/publications.json`: talks and reports for `/publications/`; an item with a `page` also gets its own page (the talk recording plays from YouTube only when the reader presses play)
- `data/walkthrough.json`: the scroll walkthrough at `/projects/<slug>/` (real screens, one at a time, with the part to zoom in on); its images are in `static/projects/<slug>/`
- `data/private-terms.sha256`: hashed terms the build refuses to publish

## Build

```sh
node build.mjs
```

No install step. The build validates the data, renders the pages with `src/render.mjs`, refuses any hashed private term in the data or the rendered pages, and writes `dist/` (gitignored): the home page, `blog/` with a page per saved post, `skills/<skill>/` (one page per skill, so skill links work without JavaScript), plus `timeline.md`, `llms.txt`, `sitemap.xml` and `robots.txt`.

- `src/render.mjs`: page templates. `SITE`, `CHAPTER_FIGURES` and `PROJECT_AREAS` at the top hold the intro line, the chapter photo and the project groups.
- `src/styles.css`: all styling, light and dark.
- `src/site.js`: optional enhancements (theme toggle, timeline search and filters, skill filtering, old `#event=` links).
- `static/projects/logos/<slug>.webp|svg`: each project's own icon, copied from its public repository (app icon, favicon or brand mark). Projects without one show a plain grey initial. SVGs are refused if they hold a script or an outside link.
- `static/projects/cards/<slug>.webp`: the picture on each project card: the banner or social preview from the project's own repository where it has one, otherwise the repository's card from GitHub (`https://opengraph.githubassets.com/1/<owner>/<repo>`, resized to 800px wide). A project without one gets a title card.
- `static/`: copied as is (images, fonts, favicons and web manifest, share image, CNAME). `static/cv.pdf`, when present, becomes `/cv/`: the header, a download button and the PDF, full width.

To block a new term without writing it into the repo:

```sh
echo "Term to block" | node scripts/hash-terms.mjs >> data/private-terms.sha256
```

Browser checks: `python tests/smoke_test.py` (needs Playwright; set `CHROMIUM_PATH` if Chromium is not on PATH).

Feed regression checks: `node --test tests/fetch-medium.test.mjs` (offline fixtures, no install step).

## Publishing

`.github/workflows/site.yml` builds on every push to `master` that touches `site/`, and daily to pick up new Medium posts. Medium's feed only lists the latest 10 posts, so `scripts/fetch-medium.mjs` merges new ones into `data/medium.json` and the workflow commits it. The workflow then deploys `dist/` to GitHub Pages.

The refresh checks index metadata and sanitized post HTML before saving either. If a body fails a privacy check, its safe title, date, excerpt and original link still appear in the writing list, without a local copy of the body. Unsafe metadata is skipped, retaining any previously saved safe entry. The full build privacy checks are unchanged and still run before saving or deploying an update.

One-time setup in the repository settings: **Pages → Source: GitHub Actions**, then **Custom domain: adeelahmad.net** with HTTPS enforced. DNS: apex `A` records `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, and `www` as `CNAME adeelahmad.github.io`. `blog.adeelahmad.net` stays on Medium.

## Runtime

Pages load Google Analytics (tag G-RKFB16BPXJ, in `scripts/analytics.mjs`) and nothing else from third parties; post pages and the home page writing cards may also show images from Medium's image hosts, and the talk page loads YouTube's player only after the reader presses play. Fonts are self-hosted (Inter, Spectral and JetBrains Mono, OFL, see `static/fonts/LICENSE.txt`). A Content Security Policy with a hashed inline script allows only these, and every page is complete with JavaScript disabled.
