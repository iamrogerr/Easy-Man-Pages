# man+tldr — Command Manual Web App

A clean, static web application for fast command manual lookup combining **tldr-pages** (practical examples) and **Linux man-pages 6.19** (syntax synopsis and full manual pages).

## Features

- **Instant search with suggestions**: Keyboard-accessible combobox (`↑` / `↓` / `Enter` / `Esc`, plus `/` shortcut) across **10,534** combined commands and manual entries.
- **3-section command view**:
  1. **TLDR — Quick Examples** (with platform tabs and one-click copy buttons)
  2. **Synopsis (Syntax)** (official man-page `SYNOPSIS` or tldr-derived syntax patterns)
  3. **Full Description (Man Page)** (all manual sections with clickable `SEE ALSO` cross-references)
- **Bilingual UI**: Defaults to **English (`en`)** with an interactive **PT-BR** language switcher in the header.
- **Light & Dark theme**: Follows system preference by default with a persistent manual override toggle.
- **Installable PWA & Offline Mode**: Includes a Web App Manifest, app icons, and a Service Worker (`sw.js`) that caches the app shell + visited commands automatically, with an optional **Save offline** button to cache all 64 shards (~22 MB) for 100% offline use.

## Project Structure

```text
.
├── .github/workflows/pages.yml  # GitHub Actions workflow for GitHub Pages
├── docs/                        # Publishable static web app (GitHub Pages root)
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── data/
│       ├── index.json           # Compact search index (~901 KB)
│       ├── stats.json
│       └── chunks/              # 64 on-demand JSON shards (~21.3 MB total)
├── scripts/
│   └── build_data.py            # Extracts & shards tldr-pages + man-pages PDF
└── sources/                     # Raw upstream datasets (not published)
    ├── man-pages-6.19.pdf
    └── tldr-pages/
```

## Run Locally

```bash
python -m http.server 8080 --directory docs
```

Then open `http://localhost:8080`.

## Rebuild the Database

```bash
pip install pymupdf
python scripts/build_data.py
```

## Deploy to GitHub Pages (Free Tier)

The published site lives entirely inside `docs/` (~22.2 MB total, well under the **1 GB** storage limit) and loads only `index.json` on startup plus a single shard on demand (~300 KB per typical visit, well within the **100 GB/month** bandwidth limit).

You can deploy in either of two ways:

1. **From a branch**: In _Settings → Pages → Build and deployment_, choose **Deploy from a branch**, select `main`, and set the folder to `/docs`.
2. **GitHub Actions**: In _Settings → Pages_, select **GitHub Actions** to use `.github/workflows/pages.yml`.

## AI Disclosure

This project was developed with assistance from Google Antigravity, an AI-powered development environment.

AI assistance was used during the development process, including code generation, implementation suggestions, debugging, and code refinement.

---

## License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)**. See the [LICENSE](LICENSE) file for details.
