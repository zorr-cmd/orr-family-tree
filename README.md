# Orr & Nguyen Family Tree

Live site: **https://zorr-cmd.github.io/orr-family-tree/**

Primary-source archival family tree, forensic document viewer, geographic migration atlas, chronological timeline, and nine-chapter illustrated chronicle covering the Orr, Kotek / Bohemian, Ponape / Micronesia, and Nguyen / Vietnamese lines.

Search-engine indexing is intentionally disabled via `robots.txt` and `<meta name="robots" content="noindex, nofollow, noarchive" />`.

---

## Quick Start for Collaborators & Coding Agents

GitHub Pages serves this repository directly from the root of the `main` branch. Any commit pushed to `main` deploys live to `https://zorr-cmd.github.io/orr-family-tree/` in roughly 60 seconds.

If you are using an AI coding agent (`Claude Code`, `Cursor`, `Codex`, `Gemini CLI`, `OpenCode`), point it at a local clone of this repository - [`CLAUDE.md`](CLAUDE.md) and [`AGENTS.md`](AGENTS.md) contain the complete data schema, privacy rules, and validation commands.

### 1. Editing Family Data, Stories, Chronicles, or Document Scans (No Node Build Needed)

All genealogical data lives in **`data/tree.json`** (pretty-printed with 2-space indentation for clean diffs and merges), and all document scans / photographs live in **`artifacts/`**.

1. Pull the latest `main`:
   ```bash
   git pull --rebase origin main
   ```
2. Edit **`data/tree.json`** (add or update entries in `people`, `events`, `places`, `stories`, `chapters`, `sources`, or `artifacts`) and/or place new `.webp` (recommended, `<= 1800px` long edge) or `.jpg`/`.png` files in **`artifacts/`**.
3. Update `stats` counts in `data/tree.json` if you added records, then run the zero-dependency validator:
   ```bash
   python3 scripts/validate_tree.py
   ```
4. Commit and push to `main`:
   ```bash
   git add data/tree.json artifacts/
   git commit -m "Add family records / corrections"
   git push origin main
   ```

### 2. Editing the React / TypeScript Web App UI

The full React 18 + TypeScript + Vite + D3 frontend source lives in **`src/`** with HTML template **`ui-template.html`**.

```bash
npm install
npm run dev          # Local preview at http://127.0.0.1:5173/orr-family-tree/
npm run build        # Typechecks src/ and updates root index.html + assets/
python3 scripts/validate_tree.py
```

Commit `src/`, `index.html`, and `assets/` together when pushing UI changes to `main`.

---

## Repository Layout

- `data/tree.json` - Complete family tree dataset (`people`, `artifacts`, `events`, `places`, `stories`, `chapters`, `sources`, `researchLog`)
- `artifacts/` - Curated archival scans, maps, census schedules, newspapers, and photographs
- `src/` - React + TypeScript source for all 5 views (`Tree`, `Artifacts`, `Timeline`, `Places`, `Summary`), drawers, search, and forensic lightbox
- `ui-template.html` - Source HTML template compiled by `npm run build` into root `index.html`
- `index.html` & `assets/` - Production bundle served directly by GitHub Pages
- `scripts/validate_tree.py` - Referential integrity, file existence, and privacy validator
- `scripts/build_pages.mjs` - Rebuilds `assets/` and `index.html` from `src/` while preserving `noindex`
- `AGENTS.md` / `CLAUDE.md` - Detailed schema and guardrails for AI coding agents
