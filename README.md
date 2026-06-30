# Model Eval Hub — Web Prototype

A clickable, **zero-build mock** of the *Model Eval Hub* (per `PRD_ Model Eval Hub.pdf`), built to
showcase the product vision and major capabilities for **feature review**. The
`genmedia_benchmark_product_replacement_image_generation` benchmark is wired in as the live example,
so reviewers see real reference frames, target products, generated images, and per-attribute
verification scores flowing through the UI.

## Run it

The prototype loads the real benchmark images over relative paths, so serve it from the project root:

```bash
cd model-eval-hub-demo
python3 -m http.server 8000
# open http://localhost:8000/
```

(Opening `index.html` via `file://` mostly works too, but a local server is recommended so all
image formats and routes resolve cleanly.)

No npm install, no build step. Dependencies (Tailwind, Chart.js, fonts) load from CDNs.

## Deploy (GitHub Pages)

The repo includes `.github/workflows/deploy.yml`, which publishes the site on every push to `main`
(it assembles a `_site/` folder and **excludes the internal PRD PDF**). One-time setup:

```bash
git init -b main
git add .
git commit -m "Model Eval Hub demo"
gh repo create model-eval-hub-demo --public --source=. --push   # or create the repo on github.com and `git remote add origin … && git push -u origin main`
```

Then in the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow
runs and your site goes live at `https://<your-username>.github.io/model-eval-hub-demo/`.

The site uses only relative paths, so it works correctly under that `/model-eval-hub-demo/` subpath.
The draft PRD is gitignored, so it is neither committed nor published.

## What each screen demonstrates

| Screen | PRD capability | Highlights |
|---|---|---|
| **Dashboard** | Vision / personas | Capability tiles, AI CE & AI Sales Specialist quick-starts |
| **Leaderboard** | Dynamic Leaderboard (P1) | Ranked internal vs SOTA models, real aggregate scores, charts |
| **Benchmarks** | Managed Repository (P0) | Benchmark detail, task framing, dataset gallery, attribute list |
| **LLM Comparator** | Interactive LLM Comparator (P0) | **Deepest screen** — pick a scene + two models + frame; real side-by-side images, product/pose scores, 12+8 attribute pass/fail grid, LLM-judge discrepancy summary, editing prompt |
| **Version Progression** | Version Progression Tracking (P0) | Nano Banana 2 → Nano Banana Pro deltas, line + radar charts |
| **SKILLS Framework** | SKILLS Abstraction (P0) | Standard SKILLS cards + agent-ready code sample |
| **Metrics Engine** | Deterministic / AI-driven / LLM-judge (P0/P1) | Three metric tiers with live numbers + score distribution |
| **Feedback Hub** | Model Feedback Hub (P1/P2) | Auto-tagged community posts; "report issue" mock that generates a `go/model-quality-issue` description |
| **Contribute** | Community Contributions (P2) | Ingestion → sandbox → publish stepper |

## Data provenance & caveats

> **Read this before reviewing the numbers.** The benchmark data has no model-version metadata —
> output folders differ only by case + timestamp. The roster is therefore partly illustrative.

**Real** (straight from the benchmark):
- All reference frames, target products, and generated images.
- Every `product_score` / `pose_score`, acceptance flag, per-attribute pass/fail, and natural-language
  discrepancy summary (from `verification.csv`).
- **All generated output was produced by `Nano Banana Pro`** — the actual model used.

**Illustrative** (added so the multi-model screens can be demonstrated):
- The **run → model mapping** within the Nano Banana version line (`Nano Banana Pro`, `Nano Banana 2`,
  `Nano Banana`). All real images are Nano Banana Pro; its timestamped runs are split across the three
  versions — quality-ordered so Pro > 2 > 1 — so the Comparator and Version-Progression screens have
  real images to compare. Each Comparator panel shows its true `Source run · <timestamp>`.
- The **competitor rows** (`GPT-5.4 Image 2`, `Seedream 4.5`) are **leaderboard-only placeholders**
  with no real samples (marked `placeholder`, samples `—`); they do not appear in the Comparator.
- Latency / TTFT figures.

These illustrative areas carry an amber **"Illustrative data"** banner in the UI (Comparator,
Leaderboard, Version Progression) so nothing is mistaken for a real competitive measurement.

## Files

```
index.html              # app shell: top bar + left nav + view container
assets/css/app.css       # custom layer over Tailwind (brand tokens, components)
assets/js/data.js        # single source of truth (roster, catalog, verification rows, helpers)
assets/js/charts.js      # Chart.js wrappers
assets/js/app.js         # hash router, shared UI helpers, all views
```

> Prototype only — not production code. Numbers labeled as placeholders are illustrative.
