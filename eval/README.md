# `eval/` — the v2 video eval pipeline

Offline. Run by hand. Not part of the GitHub Pages build.

Turns `results.csv` into `assets/data/eval_v2.json`, which is the only thing the v2 screens read.
Everything the site displays under **Video Eval** comes from here.

## Run

Scripts `00`–`04` are **scoped to one cluster**, given as `argv[1]` and defaulting to `C`. Each
cluster's intermediates live in their own `out/<CLUSTER>/`, so a run over one use case cannot
overwrite another's. `05_aggregate.py` takes no argument: it globs every complete `out/<CLUSTER>/`
and emits one `use_cases[]` entry per cluster it finds.

```bash
cd eval
uv sync
for c in C B A; do
  uv run python 00_extract_dataset.py  $c
  uv run python 01_generate_rubrics.py $c
  uv run python 02_judge_rubrics.py    $c
  uv run python 03_judge_general.py    $c
  uv run python 04_business_metrics.py $c
done
uv run python 05_aggregate.py
```

Steps 01–04 each depend only on `out/<CLUSTER>/dataset.json`, so they can be re-run independently.
`05_aggregate.py` needs all four, and skips (with a note on stderr) any cluster directory missing a
part rather than failing the whole build.

Cluster **E** never enters the loop. All 31 of its outputs are `gs://` URIs this account cannot
read, so there is nothing to download and nothing to judge; `05_aggregate.py` appends it as a
hardcoded `measurable: false` use case with counts transcribed from `RERUN_PLAYBOOK.md` §1.1.

## Auth

Vertex AI by default, using application-default credentials:

```bash
gcloud auth application-default login
```

Project and location live in `config.py`. Setting `GEMINI_API_KEY` switches the client to the
Gemini Developer API instead.

`config.resolve_model()` probes the live model list on every run rather than trusting the
hardcoded id, so a renamed or retired judge fails loudly at startup instead of silently
falling back.

## Cost

~145 calls for all three clusters — 12 judgeable clips (9 in C, 2 in B, 1 in A) × (1 rubric
generation + 2 rubric evaluations + 1 general-criteria pass), plus 7 packs × 12 clips of
business-metric scoring, plus 3 one-off metric-set generations. Each video call ships ~2.5 MB
inline. Cluster C alone is ~110 of those.

## What each script does

`<C>` below stands for the cluster argument.

| Script | Output | Notes |
|---|---|---|
| `00_extract_dataset.py` | `out/<C>/dataset.json`, `../assets/media/clips/*.mp4` | The only script that touches `results.csv`. Joins to `analysis/{success_clusters,failures_rerun}.csv` on `result_id`, filters to the given cluster, decodes its inline base64 clips (9 for C, 2 for B, 1 for A). Also records `uniq_prompts` and the unretrievable count, so the UI can state what is *missing* rather than only what was judged. |
| `01_generate_rubrics.py` | `out/<C>/rubrics.json` | Prompt text → atomic checkable items. |
| `02_judge_rubrics.py` | `out/<C>/verdicts.json` | Watches each clip, verdict per item, **2 passes at temperature 0**. |
| `03_judge_general.py` | `out/<C>/general.json` | Physical plausibility / human realism / video quality, 1–10, plus notable defects. |
| `04_business_metrics.py` | `out/<C>/business.json` | Scores every pack in `packs/` and three generated-from-free-text sets against that cluster's clips. |
| `05_aggregate.py` | `../assets/data/eval_v2.json` | Globs `out/*/`, merges every cluster, computes rates, builds the per-use-case model-comparison rows. |

**The generated metric sets are cached cluster-independently in `out/generated_packs.json`.** The
same free text regenerates to slightly different metric lists each run — different names, sometimes
a different count — so without the cache `generated_2` would mean a different thing in each use
case and the merged pack table would be comparing scores that were never on the same scale.
`05_aggregate.py` hard-fails if it sees divergent pack ids across clusters. Delete the cache to
regenerate; every cluster must then be re-scored.

## Three decisions worth knowing before you trust a number

**1. Rubrics are generated against the manifest of the run being judged — not a better-grounded
sibling run.** Cluster C's prompts were submitted four times. Job `78f05c74` attached 13 reference
images; job `2e6df543` attached none, and `2e6df543` is the one whose video we can actually
retrieve. Generating rubrics against `78f05c74`'s manifest would produce items about images the
judge cannot see, and the judge would guess. `00_extract_dataset.py` emits both `grounded_job` and
`judged_job`; `01_generate_rubrics.py` uses `judged_job`. Making this correct moved the
unverifiable rate from 10 % to 22 % — the earlier, flattering number was wrong.

**2. Blocked items never reach the judge, and never reach the denominator.** Items tagged
`requires_reference_image` or `requires_source_media` are filtered out in `02_judge_rubrics.py`
before the call. `05_aggregate.py` excludes them from the pass rate and reports them as *rubric
coverage*. Fold them in as failures and you are scoring the model for a pipeline defect; drop them
silently and you hide the defect. Both are wrong, so they are carried through to the UI intact.

**3. Disagreement between the two passes resolves conservatively.** `min(pass > unclear > fail)` —
if either pass said fail, the item fails. The evaluator prompt likewise instructs the judge to
prefer `fail` over `pass` when uncertain. This biases the headline number down, which is the right
direction for an eval whose job is to find problems.

## Layout

```
config.py               judge model id, client construction, model resolution, JSON io
prompts/                system prompts, one per pass — plain markdown, edit freely
packs/                  predefined business-metric packs (JSON)
00_..05_*.py            the pipeline
out/<CLUSTER>/          per-cluster intermediates (gitignored)
out/generated_packs.json  free-text metric sets, generated once, shared by every cluster
```

Prompts are markdown files rather than string literals so they can be reviewed and diffed as
prose. Packs are JSON so the site could load them directly if generation ever moves client-side.
