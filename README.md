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

### Video Eval · v2

v1 transcribes scores that a human wrote down. **v2 runs an actual eval** — an offline Gemini-judge
pipeline over a real video dataset — and the site renders its committed output.

| Screen | Route | Shows |
|---|---|---|
| **Eval Leaderboard** | `#/eval/leaderboard?usecase=C` | Model ranking + use-case dashboard in one page, scoped by a use-case dropdown. Leads with an **aggregate card** — headline pass rate, clips judged, coverage, latency, and the model-comparison table — then the coverage explainer, general video criteria, pass rate by rubric category, prompt set |
| **Prompt Set** | `#/promptset/{A,B,C}` | One customer dataset: business-metric packs (predefined + free-text), per-prompt results, run history |
| **Request detail** | `#/promptset/{A,B,C}?prompt=N` | One request: the clip, its full generated rubric with judge verdicts and evidence, general criteria, per-clip business scores |

The leaderboard rows are always **models**; the dropdown switches which use case they are ranked on,
mirroring the v1 benchmark selector. The surviving v1/v2 split is image leaderboard versus video
leaderboard, not dashboard versus leaderboard. `#/usecase/video-restyle` from the earlier
single-use-case build redirects to `#/eval/leaderboard?usecase=C`.

| Use case | Cluster | Unique prompts | Clips judged | IF pass rate | Coverage |
|---|---|---|---|---|---|
| Video restyle | C | 9 | **9** | 93.8 % | 78.5 % |
| Product replacement (video) | B | 7 | **2** | 100 % | 100 % |
| Text to video | A | 104 | **1** | 100 % | 100 % |
| Image-conditioned video | E | 17 | **0** | — | — |

Only cluster C has enough clips to rank. A and B render an amber *"not a rank"* chip, lose their
medal, and drop the pass/fail colour scale; E renders an explicit empty state with no stat cards,
no charts and no zeroed metrics. The A/B rows exist for the **coverage contrast**: their prompts are
text-only, so no rubric item can be blocked and coverage comes back at 100 % against C's 78.5 % —
evidence that coverage tracks what the request actually carried rather than sitting at a constant.

## The v2 eval pipeline

`eval/` is a standalone Python pipeline, run by hand. It is **not** part of the Pages build.

Scripts `00`–`04` take a cluster id (default `C`) and read/write under `out/<CLUSTER>/`, so runs
over different use cases do not overwrite each other. `05` takes no argument: it globs every
complete `out/<CLUSTER>/` and emits one `use_cases[]` entry per cluster.

```bash
cd eval
uv sync
for c in C B A; do
  uv run python 00_extract_dataset.py  $c   # results.csv -> out/$c/dataset.json + MP4s
  uv run python 01_generate_rubrics.py $c   # -> out/$c/rubrics.json
  uv run python 02_judge_rubrics.py    $c   # -> out/$c/verdicts.json  (2 passes, temperature 0)
  uv run python 03_judge_general.py    $c   # -> out/$c/general.json
  uv run python 04_business_metrics.py $c   # -> out/$c/business.json
done
uv run python 05_aggregate.py               # -> ../assets/data/eval_v2.json
```

Judge model: **`gemini-3.6-flash`**, via Vertex AI application-default credentials (set
`GEMINI_API_KEY` to use the Developer API instead). Roughly 145 calls for all three clusters.

The three free-text metric sets are generated once and cached in `out/generated_packs.json`, then
reused by every cluster. The same input regenerates to slightly different metric lists each run, so
without the cache `generated_2` would mean a different thing per use case and the merged pack table
would compare scores that were never on the same scale. Cluster E never enters this loop — it has no
retrievable output, so `05` appends it from playbook §1.1 as an explicitly unmeasurable use case.

**How the eval works.** For each request, a generator turns the prompt into atomic, independently
checkable rubric items — each tagged with the evidence it needs (`video`, `audio`,
`requires_reference_image`, `requires_source_media`) and a weight. An evaluator then watches the
generated clip and returns a verdict per item with timestamped evidence, twice at temperature 0, so
disagreement is reported rather than hidden. A separate pass scores three general criteria on the
clip alone. Business-metric packs are scored the same way.

**The one number to understand:** the pass rate's denominator contains only items the judge could
actually check. Items needing media the request never carried are reported separately as *rubric
coverage*, never counted as failures. A model cannot fail an instruction whose input it never
received — and folding the two together would turn a data-integrity defect into a quality score.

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

### v2 (video eval)

**Real** — produced by the `eval/` pipeline, nothing hand-entered:
- The **12 MP4 clips** in `assets/media/clips/`, decoded from inline base64 in `results.csv`:
  9 from cluster C job `2e6df543`, 2 from cluster B job `7087c46e`, 1 from cluster A job
  `d008e730`. All were generated by the **omni model family**, labelled **Omni Flash**.
- Every **rubric item, verdict, rationale, evidence timestamp and agreement flag**.
- Every **general-criteria score** and **business-metric score**.
- The **run history** and wire-payload manifests, joined from `results.csv`.
- Cluster **E's dataset counts** are transcribed from `RERUN_PLAYBOOK.md` §1.1, not recomputed —
  the page says so, and shows no score of any kind for it.

**Illustrative:**
- The **Veo 3.1 / Veo 3.1 Lite / Veo 3.1 Fast** rows in the model-comparison table are structural
  placeholders with `n = —`. **Nothing in this demo evaluates Veo.** They sit under the amber
  banner. The 12 clips are real Omni Flash output; relabelling them as a Veo variant to fill the
  table would be a false attribution.
- **Free-text metric generation** runs offline, so three example inputs were generated for real and
  committed. Typing something else matches the nearest committed preset and the UI says so —
  including when the match is poor.
- The **product-replacement pack** assumes *input image #1 is the product*. Disambiguating that
  properly needs a second prompt-screen round-trip, which is out of scope; the assumption is shown
  as a chip. No measured clip actually satisfies it: cluster C carries no e-commerce imagery, so
  the pack scores the object being replaced (e.g. the screaming chicken) as an analogue, and the
  two judged cluster-B clips — the one cluster nominally *about* product replacement — are
  text-only, so the assumption is vacuous there rather than merely approximate.

**Known limitations, stated plainly:**
- `Omni Flash` is a **family-level** label: playbook §1.4 shows clusters A/B/C/E are 100 % omni
  envelope, but the exact model id is unrecorded for 164 of 165 rows.
- The 9 measured cluster-C clips are the **ungrounded** ones — job `2e6df543` returned `success` on
  all nine while attaching no media (playbook §1.3b). Physics / realism / quality scores are
  unaffected, since those are intrinsic to the clip. Instruction-following is **pessimistic** by
  construction, which is exactly why 21.5 % of C's rubric items are excluded rather than failed, and
  why the leaderboard leads with a coverage panel.
- **Only 12 of 165 rows are measurable at all.** Everything else returned a `gs://` URI this account
  cannot read. That leaves cluster E entirely unjudged (0 of 17 prompts), A at 1 of 104 and B at 2
  of 7 — so A and B are anecdotes, not rankings, and the UI refuses to medal them. The site reports
  these as coverage, never as failures.
- The three judged A/B clips are **text-only prompts**, which is why their coverage is 100 %. That
  makes them a clean control for the coverage metric, but unrepresentative of their clusters: B's
  other rows carry 22 input images that could not be retrieved.

## Files

```
index.html               # app shell: top bar + left nav + view container
assets/css/app.css       # custom layer over Tailwind (brand tokens, components)
assets/js/data.js        # v1 source of truth (roster, catalog, verification rows, helpers)
assets/js/charts.js      # Chart.js wrappers
assets/js/data_v2.js     # loads assets/data/eval_v2.json -> window.HUB2; lookups, pack matching
assets/js/views_v2.js    # the v2 screens + per-cluster routes (registered on window.VIEWS_V2)
assets/js/app.js         # hash router (path + query params), shared UI helpers, all v1 views
assets/data/eval_v2.json # committed judge output — the only source for the v2 screens
assets/media/clips/      # the 12 real MP4s under evaluation (C-p0…C-p8, B-p5, B-p6, A-p0)
eval/                    # offline judge pipeline (see above); eval/out/ is gitignored
```

`data_v2.js` fetches JSON, which the browser blocks under `file://`. Opened that way, the v2
screens show a readable error telling you to serve the folder; the v1 screens are unaffected.

> Prototype only — not production code. Numbers labeled as placeholders are illustrative.
