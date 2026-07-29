#!/usr/bin/env python3
"""
Combine every pipeline output into the single JSON the static site reads.

  out/<CLUSTER>/{dataset,rubrics,verdicts,general,business}.json  (for each cluster)
    -> ../assets/data/eval_v2.json

    uv run python eval/05_aggregate.py

Takes no cluster argument: it globs every out/<CLUSTER>/ directory that has a
complete set of intermediates and emits one `use_cases[]` entry per cluster, then
appends the clusters that produced no retrievable output at all as explicitly
unmeasurable entries. A use case that cannot be scored is a finding, not an
omission, so it must reach the UI rather than being filtered out here.

Aggregation rules that matter (see the PRD):
  * Instruction-following pass rate = sum(weight of pass) / sum(weight of pass+fail).
    Items the judge could not check are NOT in the denominator -- they are reported
    separately as rubric coverage. Collapsing the two would hide playbook 1.3b.
  * `unclear` verdicts count against the model, in the fail side of the denominator.
    The evaluator prompt tells the judge to prefer `fail` over `pass` when unsure, so
    an `unclear` is a genuine non-demonstration of the requirement, not a data gap.
  * Only the Omni Flash row carries measurements. The Veo rows are structural
    placeholders and must stay null all the way to the UI.
  * Pass rates are aggregated per use case and never pooled across clusters. A
    9-clip cluster and a 1-clip cluster averaged together would read as one number
    standing on ten clips, which is not a claim this data supports.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config  # noqa: E402

BLOCKED = 'requires_'
PARTS = ('dataset', 'rubrics', 'verdicts', 'general', 'business')

# The comparison axis. Only the first row is measured; see the PRD attribution rule.
MODELS = [
    {'id': 'omni-flash', 'label': 'Omni Flash', 'measured': True,
     'note': 'Playbook §1.4: clusters A/B/C/E are 100% omni envelope, but the exact '
             'omni model id is unresolved for 164 of 165 rows. Labelled at family level.'},
    {'id': 'veo-31', 'label': 'Veo 3.1', 'measured': False, 'note': None},
    {'id': 'veo-31-lite', 'label': 'Veo 3.1 Lite', 'measured': False, 'note': None},
    {'id': 'veo-31-fast', 'label': 'Veo 3.1 Fast', 'measured': False, 'note': None},
]

# Clusters with zero retrievable output. Nothing downstream can compute these, so
# the dataset facts are transcribed from RERUN_PLAYBOOK.md 1.1 and marked as such.
UNMEASURABLE = [
    {
        'id': 'image-conditioned-video', 'cluster': 'E',
        'label': 'Image-conditioned video',
        'description': 'Animate or extend a supplied still. Every output is a gs:// '
                       'URI, so nothing in this cluster can be judged from the archive.',
        'source': 'RERUN_PLAYBOOK.md §1.1 (counts transcribed, not recomputed)',
        'dataset': {'uniq_prompts': 17, 'clips_judged': 0, 'unretrievable': 31,
                    'jobs': 4, 'median_latency_ms': 41500},
        'blocked_reason': 'All 31 outputs are gs:// URIs on a bucket this account '
                          'cannot read. No clip could be downloaded, so no rubric was '
                          'generated and nothing was judged.',
    },
]


def is_checkable(item):
    """An item is in the pass-rate denominator only if the judge could see the
    evidence it needs. Grounding is decided by the generator (`verifiable_from`);
    `unverifiable` is the judge agreeing it could not check it."""
    return (not item['verifiable_from'].startswith(BLOCKED)
            and item.get('verdict') != 'unverifiable')


def mean(xs):
    xs = [x for x in xs if x is not None]
    return round(sum(xs) / len(xs), 2) if xs else None


def rate(items):
    """Weighted pass rate over checkable items only. None when nothing is checkable."""
    num = sum(i['weight'] for i in items if i['verdict'] == 'pass')
    den = sum(i['weight'] for i in items)
    return round(100 * num / den, 1) if den else None


def discover():
    """Cluster ids that have a full set of intermediates, in a stable order.

    C first so it stays the default use case in the UI; the rest alphabetically.
    A directory missing any part is skipped with a note rather than crashing the
    build -- a half-run cluster should not block the other three.
    """
    found = []
    for d in sorted(p for p in config.OUT.iterdir() if p.is_dir()):
        missing = [n for n in PARTS if not (d / f'{n}.json').exists()]
        if missing:
            print(f'  skip {d.name}: missing {", ".join(missing)}.json', file=sys.stderr)
            continue
        found.append(d.name)
    return sorted(found, key=lambda c: (c != 'C', c))


def build_prompts(dataset, rubrics, verdicts, general, use_case_id):
    rub_by = {r['prompt_id']: r for r in rubrics['rubrics']}
    ver_by = {v['prompt_id']: v for v in verdicts['results']}
    gen_by = {g['prompt_id']: g for g in general['results']}

    prompts = []
    for p in dataset['prompts']:
        rubric = rub_by.get(p['id'])
        if not rubric:
            continue
        judged = {i['id']: i for i in ver_by.get(p['id'], {}).get('items', [])}

        # Merge verdicts back onto the full rubric so blocked items stay visible in
        # the UI rather than vanishing between generation and judging.
        items, checkable = [], []
        for src in rubric['items']:
            item = dict(src)
            v = judged.get(src['id'])
            if v:
                item.update(verdict=v['verdict'], confidence=v.get('confidence'),
                            evidence_ts=v.get('evidence_ts'),
                            rationale=v.get('rationale'),
                            agreement=v.get('agreement'),
                            all_verdicts=v.get('all_verdicts'))
            else:
                item['verdict'] = 'unverifiable'
            # Checkable is decided by grounding, not by whether a verdict exists.
            # 02_judge_rubrics emits blocked items with verdict `unverifiable`, so
            # testing for a verdict would put them back in the denominator.
            if is_checkable(item):
                checkable.append(item)
            items.append(item)

        g = gen_by.get(p['id'], {})
        crit = {c['key']: c for c in g.get('criteria', [])}
        disagreements = [i['id'] for i in checkable if i.get('agreement') is False]

        prompts.append({
            'use_case': use_case_id,
            'id': p['id'],
            'request_index': p['request_index'],
            'prompt': p['prompt'],
            'prompt_hash': p['prompt_hash'],
            'clip': p.get('clip'),
            'judged_job': p.get('judged_job'),
            'grounded_job': p.get('grounded_job'),
            'judged_media': p.get('judged_media'),
            'unresolved_media': p.get('unresolved_media', []),
            'runs': p.get('runs', []),
            'items': items,
            'if_pass_rate': rate(checkable),
            'items_total': len(items),
            'items_checkable': len(checkable),
            'items_blocked': len(items) - len(checkable),
            'coverage': round(100 * len(checkable) / len(items), 1) if items else None,
            'disagreements': disagreements,
            'criteria': g.get('criteria', []),
            'notable_defects': g.get('notable_defects', []),
            'scores': {k: crit[k].get('score') for k in crit},
        })
    return prompts


def build_use_case(cluster):
    """One use-case block plus its prompts, from one out/<CLUSTER>/ directory."""
    out = config.out_dir(cluster)
    dataset = config.load_json(out / 'dataset.json')
    rubrics = config.load_json(out / 'rubrics.json')
    verdicts = config.load_json(out / 'verdicts.json')
    general = config.load_json(out / 'general.json')
    business = config.load_json(out / 'business.json')

    prompts = build_prompts(dataset, rubrics, verdicts, general, dataset['use_case'])

    all_items = [i for p in prompts for i in p['items']]
    all_checkable = [i for i in all_items if is_checkable(i)]

    # Categories carry their blocked count too. `preservation` in cluster C is the
    # case that matters: every item in it is blocked, so a checkable-only table
    # would drop the category entirely and read as "no preservation requirements".
    by_category = {}
    for i in all_items:
        c = by_category.setdefault(i['category'], {'category': i['category'], 'pass': 0,
                                                   'fail': 0, 'blocked': 0, 'total': 0})
        c['total'] += 1
        if not is_checkable(i):
            c['blocked'] += 1
        else:
            c['pass' if i['verdict'] == 'pass' else 'fail'] += 1
    for c in by_category.values():
        c['n'] = c['pass'] + c['fail']
        c['rate'] = round(100 * c['pass'] / c['n'], 1) if c['n'] else None
    categories = sorted(by_category.values(), key=lambda c: (-c['total'], c['category']))

    crit_keys = [c['key'] for c in general['criteria']]
    crit_means = {k: mean([p['scores'].get(k) for p in prompts]) for k in crit_keys}
    agreed = sum(1 for i in all_checkable if i.get('agreement'))

    summary = {
        'if_pass_rate': rate(all_checkable),
        'clips': len(prompts),
        'items_total': len(all_items),
        'items_checkable': len(all_checkable),
        'items_blocked': len(all_items) - len(all_checkable),
        'coverage': round(100 * len(all_checkable) / len(all_items), 1) if all_items else None,
        'agreement': round(100 * agreed / len(all_checkable), 1) if all_checkable else None,
        'judge_passes': verdicts['passes'],
        # Cluster-wide median over every successful non-empty run, not just the
        # judged prompts. For A that is 210 rows behind 1 clip; scoping it to the
        # judged prompt would report one request's latency as the use case's.
        'median_latency_ms': dataset['median_latency_ms'],
        'criteria_means': crit_means,
        'prompts_with_unresolved_media': sum(1 for p in prompts if p['unresolved_media']),
    }

    rows = []
    for m in MODELS:
        row = dict(m)
        if m['measured']:
            row.update(n=len(prompts), if_pass_rate=summary['if_pass_rate'],
                       coverage=summary['coverage'], scores=crit_means)
        else:
            row.update(n=None, if_pass_rate=None, coverage=None,
                       scores={k: None for k in crit_keys})
        rows.append(row)

    use_case = {
        'id': dataset['use_case'],
        'cluster': cluster,
        'label': dataset['use_case_label'],
        'description': dataset['use_case_description'],
        'measurable': True,
        'source': dataset['source'],
        'dataset': {
            'uniq_prompts': dataset['uniq_prompts'],
            'clips_judged': dataset['clips_judged'],
            'unretrievable': dataset['unretrievable'],
            'jobs': len(dataset['jobs']),
            'median_latency_ms': dataset['median_latency_ms'],
        },
        'summary': summary,
        'models': rows,
        'categories': categories,
        'jobs': dataset['jobs'],
        'prompt_sets': [{
            'id': cluster,
            'label': f'Cluster {cluster} — {dataset["use_case_label"].lower()} '
                     f'({dataset["uniq_prompts"]} prompts)',
            'prompts': len(prompts),
            'uniq_prompts': dataset['uniq_prompts'],
            'runs': len(dataset['jobs']),
            'if_pass_rate': summary['if_pass_rate'],
            'coverage': summary['coverage'],
        }],
    }
    return use_case, prompts, general['criteria'], business


def blank_use_case(spec):
    """An unmeasurable use case: real dataset facts, null aggregates everywhere.

    Zeros are deliberately absent -- a 0% pass rate would read as "the model failed"
    when the truth is that nothing was ever scored.
    """
    uc = dict(spec)
    uc.update(measurable=False, summary=None, models=[], categories=[], jobs=[],
              prompt_sets=[])
    return uc


def main():
    clusters = discover()
    if not clusters:
        raise SystemExit(f'no complete cluster directories under {config.OUT}')

    use_cases, prompts, criteria = [], [], None
    packs, scores, judge_models = None, {}, set()

    for cluster in clusters:
        uc, ps, crit, business = build_use_case(cluster)
        use_cases.append(uc)
        prompts.extend(ps)
        judge_models.add(business['judge_model'])

        if criteria is None:
            criteria, packs = crit, business['packs']
        else:
            # The criteria list and the pack definitions are shared across use
            # cases, so a mismatch means one cluster was scored against a different
            # rubric than another and the merged tables would be comparing
            # incomparable numbers. 04 caches the generated packs to prevent this.
            if [c['key'] for c in crit] != [c['key'] for c in criteria]:
                raise SystemExit(f'{cluster}: general criteria differ from '
                                 f'{clusters[0]} -- re-run 03 for both')
            if [p['id'] for p in business['packs']] != [p['id'] for p in packs]:
                raise SystemExit(f'{cluster}: business pack ids differ from '
                                 f'{clusters[0]} -- delete eval/out/generated_packs.json '
                                 f'and re-run 04 for every cluster')
        # Prompt ids are cluster-prefixed, so pack scores merge without collision.
        for pack_id, per_prompt in business['scores'].items():
            scores.setdefault(pack_id, {}).update(per_prompt)

    measured_ids = {uc['cluster'] for uc in use_cases}
    for spec in UNMEASURABLE:
        if spec['cluster'] not in measured_ids:
            use_cases.append(blank_use_case(spec))

    out = {
        'generated_from': 'eval/ pipeline over results.csv clusters '
                          + ', '.join(clusters),
        'judge_model': sorted(judge_models)[0] if len(judge_models) == 1
                       else ', '.join(sorted(judge_models)),
        'criteria': criteria,
        'use_cases': use_cases,
        'prompts': prompts,
        'business': {
            'judge_model': sorted(judge_models)[0],
            'packs': packs,
            'scores': scores,
        },
    }

    dest = config.ROOT / 'assets' / 'data' / 'eval_v2.json'
    dest.parent.mkdir(parents=True, exist_ok=True)
    config.dump_json(dest, out)

    kb = dest.stat().st_size / 1024
    for uc in use_cases:
        if not uc['measurable']:
            print(f'{uc["cluster"]}  {uc["label"]:28} not measurable  '
                  f'({uc["dataset"]["unretrievable"]} outputs, all gs://)')
            continue
        s = uc['summary']
        print(f'{uc["cluster"]}  {uc["label"]:28} '
              f'IF {s["if_pass_rate"]}%  on {s["items_checkable"]}/{s["items_total"]} '
              f'items (coverage {s["coverage"]}%)  n={s["clips"]}  '
              f'agreement {s["agreement"]}%')
        print('     criteria   ' + '  '.join(f'{k}={v}' for k, v in
                                             s['criteria_means'].items()))
        print('     categories ' + '  '.join(
            f'{c["category"]}={c["rate"]}% ({c["n"]}/{c["total"]})'
            for c in uc['categories']))
    print(f'\n{len(prompts)} prompts  {len(packs)} business packs')
    print(f'-> {dest.relative_to(config.ROOT)}  ({kb:.0f} KB)')


if __name__ == '__main__':
    main()
