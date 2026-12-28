# Agent Guide - Orr & Nguyen Family Tree (`zorr-cmd/orr-family-tree`)

Welcome! This repository backs the live static site at **https://zorr-cmd.github.io/orr-family-tree/**, deployed directly from the root (`/`) of the `main` branch via GitHub Pages.

Always pull latest changes (`git pull --rebase origin main`) before editing, and **always run `python3 scripts/validate_tree.py` before committing or pushing**.

---

## 1. Architecture & Two Edit Workflows

### Workflow A - Data, Biographies, Chronicle Chapters, & Archival Scans (No JS Build Required)
The deployed browser app fetches `/orr-family-tree/data/tree.json` at runtime and renders images from `/orr-family-tree/artifacts/<filename>`.
- Edit **`data/tree.json`** directly (formatted with 2-space indentation; keep `indent=2` when writing JSON programmatically).
- Place any new archival scans or family photos inside **`artifacts/`** (WebP at `<= 1800px` max dimension, quality `80`, RGB mode is preferred so the repo stays fast and compact; `.jpg` and `.png` are also supported).
- Set `imageUrl` (and optional `thumbnailUrl`) on new artifact entries to `"/orr-family-tree/artifacts/<filename>"`, with exact pixel `width` and `height`.
- Run:
  ```bash
  python3 scripts/validate_tree.py
  ```
- Commit and push directly to `main`. GitHub Pages publishes automatically in ~60 seconds.

### Workflow B - Frontend / UI Changes (`src/`)
Because GitHub Pages serves from the root of `main`, root `index.html` and `assets/` hold the compiled production bundle, while **`ui-template.html`** and **`src/`** hold the editable React 18 + TypeScript source.
- Edit components under `src/` (types live in `src/types.ts`).
- Preview locally with `npm run dev` (`http://127.0.0.1:5173/orr-family-tree/`).
- Rebuild the production bundle before committing:
  ```bash
  npm install
  npm run build
  python3 scripts/validate_tree.py
  ```
  (`npm run build` runs `scripts/build_pages.mjs`, which runs `tsc -b`, builds `ui-template.html` via Vite without copying the 475 MB `artifacts/` directory, updates `assets/` and root `index.html`, and preserves `<meta name="robots" content="noindex, nofollow, noarchive" />`.)

---

## 2. Dataset Schema & Rendering Rules (`data/tree.json`)

See `src/types.ts` for exact TypeScript interfaces:

1. **`people[]` (`Person`)**:
   - Required fields: `id` (kebab-case slug, e.g. `"samuel-webster-1785"`), `givenName`, `surname`, `displayName`, `gender` (`"M" | "F" | "U"`), `generation` (`0` = root generation, `1` = parents, `2` = grandparents, ...), `ahnenNumbers` (array of Ahnentafel integers for direct ancestors, `[]` for collateral relatives), `branch` (`"paternal-orr" | "paternal-alice" | "maternal-nguyen" | "collateral"`), `quadrant` (`0 | 1 | 2 | 3`), `living` (`true | false | null`), `confidence` (`"verified" | "probable" | "hypothesized"`), `spouseIds`, `childrenIds`, `summary`, `bio`, `sourceIds`, `artifactIds`.
   - Keep parent/child and spouse links symmetric: if `A` sets `fatherId: "B"`, include `"A"` in `B.childrenIds`; if `A` lists `"C"` in `spouseIds`, include `"A"` in `C.spouseIds`.
   - **Important rendering rule:** `PersonDrawer` renders `summary`, `bio`, and `notes` as plain text/paragraphs and does **NOT** parse `[[person:id|Label]]` tokens. Never put `[[person:...]]` tokens inside `people[]` fields (use them only inside `chapters[].paragraphs[].text`).

2. **`artifacts[]` (`Artifact`)**:
   - Required fields: `id`, `number` (sequential integer), `title`, `type` (`"census" | "vital" | "newspaper" | "obituary" | "county-history" | "directory" | "military" | "map" | "photo" | "parish" | "archive-extract"`), `dateLabel`, `imageUrl` (`"/orr-family-tree/artifacts/<file>"`), `width`, `height`, `citation`, `language`, `parsedTextEnglish`, `personIds`, `eventIds`, `pinpoints`.
   - Optional `pinpoints[]`: `{ id, label, description, bbox: [x, y, w, h], zoomLevel?, personId? }` where `bbox` uses normalized `0..1` coordinates relative to full image width and height.

3. **`events[]` (`LifeEvent`)**:
   - Required fields: `id`, `personId`, `type` (`"birth" | "baptism" | "marriage" | "residence" | "census" | "migration" | "military" | "occupation" | "education" | "accident" | "death" | "burial" | "milestone"`), `title`, `dateLabel`, `sortDate` (`"YYYY-MM-DD"` or `"YYYY-00-00"`), `description`, `sourceIds`.

4. **`places[]` (`Place`)**:
   - Required fields: `id`, `name`, `region`, `country`, `fullLabel`, `lat`, `lng`.

5. **`stories[]` (`TimelineStory`)**:
   - Curated milestone cards in the Timeline Stories view (`id`, `year`, `yearLabel`, `headline`, `deck`, `personIds`, `placeId?`, `artifactId?`, `sourceIds`).

6. **`chapters[]` (`Chapter`)**:
   - Illustrated long-form chronicle in the Summary view.
   - Inline clickable person links (`[[person:person-id|Display Name]]`) and footnotes (`[^source-id]`) are supported inside `chapters[].paragraphs[].text`.
   - Formatting note: `SummaryView` supports `**[[person:id|Name]]**`, `*italic*`, and `**bold**`, but do **not** nest `*italic*` inside `**bold**` and do **not** use inline markdown backticks in chapter prose.

7. **`sources[]` (`Source`)**:
   - Required fields: `id`, `shortTitle`, `fullCitation`, `repository`, `recordType`, `accessDate`, `verified`.

---

## 3. Hard Privacy & Safety Rules

1. **Zero Living-Person PII:**
   - For any living relative (`living: true` or `living: null`), **never** commit exact month/day birthdates (year `YYYY` only), residential street addresses or house numbers, phone numbers, email addresses, Social Security numbers, military service numbers, license numbers, or 5-digit ZIP codes.
   - When adding 20th-century census pages or draft cards that show potentially living neighbors or post-1914 birth cohorts, mask private residential house numbers / living neighbors with solid `#000000` black rectangles before saving the image.
2. **Keep Search Engines Opted Out:**
   - Never remove `<meta name="robots" content="noindex, nofollow, noarchive" />` from `index.html` / `ui-template.html` or `Disallow: /` from `robots.txt`.
3. **Copyright Hygiene:**
   - Only embed public-domain works (pre-1931 publications, pure U.S. federal government records under `17 U.S.C. 105`, or family-owned photographs/records you have permission to share). Cite post-1930 copyrighted newspaper articles in text/sources rather than embedding full clippings.
