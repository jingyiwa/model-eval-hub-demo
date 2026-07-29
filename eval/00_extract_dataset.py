#!/usr/bin/env python3
"""
Extract one cluster's dataset from results.csv.

    uv run python eval/00_extract_dataset.py [CLUSTER]      # default: C

Joins results.csv to the two analysis CSVs on result_id, keeps the requested
cluster, decodes whatever inline base64 MP4s it carries to assets/media/clips/,
and writes eval/out/<CLUSTER>/dataset.json.

Only a small fraction of output is retrievable at all -- everything else is a
gs:// URI under omni-outputs/ that returns 403 for us (playbook RERUN_PLAYBOOK.md).
Per cluster, the judgeable clip count is: C 9, B 2, A 1, E 0. Prompts with no
retrievable clip are counted but not emitted; there is nothing to judge.

No API calls. Run this before anything else in the pipeline.
"""

import base64
import csv
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / 'results.csv'
SUCCESS = ROOT / 'analysis' / 'success_clusters.csv'
FAILURES = ROOT / 'analysis' / 'failures_rerun.csv'
CLIPS = ROOT / 'assets' / 'media' / 'clips'
OUT = Path(__file__).resolve().parent / 'out'

# Use-case identity per cluster, from playbook 1.1. E is listed for completeness
# even though it has no retrievable output -- 05_aggregate.py carries it through
# to the UI as an explicitly unmeasurable use case.
USE_CASES = {
    'C': ('video-restyle', 'Video restyle',
          'Prompt-driven restyle, object replacement and multi-shot editing of '
          'existing footage. One 9-prompt customer set, run four times.'),
    'B': ('product-replacement-video', 'Product replacement (video)',
          'Swap a target product into generated footage. The slowest cluster, and '
          'the only one taking video and image input together.'),
    'A': ('text-to-video', 'Text to video',
          'Generation from a text prompt alone, no conditioning media. The largest '
          'cluster by rows, and the only one whose exact model id is recorded.'),
    'E': ('image-conditioned-video', 'Image-conditioned video',
          'Animate or extend a supplied still. Every output is a gs:// URI, so '
          'nothing in this cluster can be judged from the archive.'),
}

# results.csv rows carry multi-MB base64 payloads in a single field.
csv.field_size_limit(10 ** 9)


def norm_prompt(text):
    """NFKC + whitespace collapse + trailing punctuation strip.

    Playbook 1.0: joining on raw prompt text produces spurious clusters --
    '场景从沙漠变成街景' and '场景从沙漠变成街景。' are the same prompt.
    """
    t = unicodedata.normalize('NFKC', text or '')
    t = re.sub(r'\s+', ' ', t).strip()
    return t.rstrip('。.!！?？、,， ')


# A text item that is nothing but a media filename is the 1.3(b) defect: the
# video exists in intent but was never shipped as a resolvable item.
FILENAME_ONLY = re.compile(r'^[\w\-./]+\.(mp4|mov|png|jpe?g|webp|avif)$', re.I)


def classify_inputs(payload):
    """Split a request payload's input items into a media manifest."""
    items = (payload or {}).get('input') or []
    manifest = {'text': [], 'image': [], 'video': [], 'file': [], 'video_ref': []}
    for it in items:
        kind = it.get('type')
        if kind == 'text':
            txt = it.get('text', '')
            if FILENAME_ONLY.match(txt.strip()):
                # Bare filename in a text part -- unresolvable media reference.
                manifest['video_ref'].append(txt.strip())
            else:
                manifest['text'].append(txt)
        elif kind in ('image', 'video', 'file'):
            manifest[kind].append({'uri': it.get('uri'), 'mime_type': it.get('mime_type')})
    return manifest


def output_of(payload):
    """Describe a response payload's output: inline bytes, gcs uri, or nothing."""
    payload = payload or {}
    items = payload.get('content_items') or []
    for it in items:
        if it.get('type') == 'video':
            if it.get('data'):
                return {'kind': 'video_inline', 'data': it['data'], 'uri': None}
            if it.get('gcs_uri'):
                return {'kind': 'video_gcs', 'data': None, 'uri': it['gcs_uri']}

    # Legacy envelope: content_items is empty and the video hangs off
    # raw_response.output_video instead. Exactly one row in results.csv does this
    # (cluster A, job d008e730 index 0) and it is the only judgeable clip cluster A
    # has, so it is worth the special case. Without this the row reads as a
    # success-with-no-payload (playbook 1.5) when the bytes are right there.
    legacy = (payload.get('raw_response') or {}).get('output_video') or {}
    if legacy.get('data'):
        return {'kind': 'video_inline', 'data': legacy['data'], 'uri': None}

    if not items:
        return {'kind': 'empty', 'data': None, 'uri': None}
    return {'kind': items[0].get('type', 'unknown'), 'data': None, 'uri': None}


def load_cluster_index():
    """result_id -> cluster metadata, from both analysis CSVs."""
    index = {}
    for path in (SUCCESS, FAILURES):
        if not path.exists():
            sys.exit(f'missing {path} -- cluster metadata is required')
        with path.open(encoding='utf-8') as fh:
            for row in csv.DictReader(fh):
                index[row['result_id']] = row
    return index


def main():
    cluster = (sys.argv[1] if len(sys.argv) > 1 else 'C').upper()
    if cluster not in USE_CASES:
        sys.exit(f'unknown cluster {cluster!r} -- expected one of {sorted(USE_CASES)}')
    use_case_id, use_case_label, use_case_desc = USE_CASES[cluster]
    out_dir = OUT / cluster

    if not RESULTS.exists():
        sys.exit(f'missing {RESULTS}')

    index = load_cluster_index()
    rows = []

    with RESULTS.open(encoding='utf-8') as fh:
        for raw in csv.DictReader(fh):
            meta = index.get(raw['result_id'])
            if not meta or meta.get('cluster_id') != cluster:
                continue

            try:
                req = json.loads(raw['request_payload'] or '{}')
            except json.JSONDecodeError:
                req = {}
            try:
                resp = json.loads(raw['response_payload'] or '{}')
            except json.JSONDecodeError:
                resp = {}

            manifest = classify_inputs(req)
            out = output_of(resp)
            prompt = ' '.join(manifest['text']).strip()

            rows.append({
                'result_id': raw['result_id'],
                'job_id': raw['job_id'],
                'job_short': raw['job_id'][:8],
                'request_index': int(raw['request_index']),
                'prompt': prompt,
                'prompt_norm': norm_prompt(prompt),
                'prompt_hash': meta.get('prompt_hash'),
                'media': {
                    'image': manifest['image'],
                    'video': manifest['video'],
                    'file': manifest['file'],
                    'video_ref': manifest['video_ref'],
                },
                'status': raw['status'],
                'error_class': meta.get('error_class') or None,
                'error_message': (raw['error_message'] or '')[:300] or None,
                'latency_ms': int(raw['latency_ms']) if raw['latency_ms'] else None,
                'created_at': raw['created_at'],
                'output_kind': out['kind'],
                'output_uri': out['uri'],
                '_data': out['data'],
            })

    if not rows:
        sys.exit(f'no cluster-{cluster} rows found -- check the analysis CSVs')

    rows.sort(key=lambda r: (r['job_short'], r['request_index']))

    # ---- decode the inline clips -------------------------------------------
    CLIPS.mkdir(parents=True, exist_ok=True)
    clips = {}
    for row in rows:
        if not row['_data']:
            continue
        idx = row['request_index']
        name = f'{cluster}-p{idx}.mp4'
        blob = base64.b64decode(row['_data'])
        (CLIPS / name).write_bytes(blob)
        clips[idx] = {
            'file': f'assets/media/clips/{name}',
            'bytes': len(blob),
            'source_job': row['job_short'],
            'result_id': row['result_id'],
        }

    # ---- build the prompt set ----------------------------------------------
    # Prompt text is keyed on request_index; take the richest variant seen (the
    # grounded job carries the same prompts as the ungrounded one). Verified
    # across A, B and C: grouping by request_index yields exactly the same
    # partition as grouping by normalized prompt text, so the index is a safe key.
    by_index = defaultdict(list)
    for row in rows:
        by_index[row['request_index']].append(row)

    # Only prompts with a retrievable clip can be judged. For C that is all 9;
    # for B it is 2 of 7 and for A 1 of 104. The rest are counted, not emitted --
    # a prompt with no output would otherwise land in the UI as an empty row that
    # looks like a failure rather than an absence.
    prompts = []
    for idx in sorted(k for k in by_index if k in clips):
        variants = by_index[idx]
        canonical = max(variants, key=lambda r: len(r['prompt']))
        grounded = max(variants, key=lambda r: len(r['media']['image']))
        # The run that produced the clip under test. Rubrics must be generated
        # against THIS manifest, not the grounded run's -- we judge this video,
        # and neither we nor the judge can see media it never received.
        judged = next((v for v in variants if v['output_kind'] == 'video_inline'), None)
        prompts.append({
            'id': f'{cluster}-p{idx}',
            'request_index': idx,
            'prompt': canonical['prompt'],
            'prompt_norm': canonical['prompt_norm'],
            'prompt_hash': canonical['prompt_hash'],
            # What the best-grounded archived run attached. Context for the UI
            # only -- these gs:// assets are not reachable from here.
            'reference_images': grounded['media']['image'],
            'grounded_job': grounded['job_short'],
            # What the run under test actually shipped. This drives rubric
            # generation and judging.
            'judged_job': judged['job_short'] if judged else None,
            'judged_media': {
                'image': judged['media']['image'] if judged else [],
                'video': judged['media']['video'] if judged else [],
                'video_ref': judged['media']['video_ref'] if judged else [],
            },
            'unresolved_media': sorted({
                ref for v in variants for ref in v['media']['video_ref']
            }),
            'clip': clips.get(idx),
            'runs': [
                {
                    'job': v['job_short'],
                    'status': v['status'],
                    'error_class': v['error_class'],
                    'output_kind': v['output_kind'],
                    'images_attached': len(v['media']['image']),
                    'latency_ms': v['latency_ms'],
                }
                for v in sorted(variants, key=lambda r: r['job_short'])
            ],
        })

    for row in rows:
        del row['_data']

    jobs = {}
    for row in rows:
        j = jobs.setdefault(row['job_short'], {
            'job_short': row['job_short'], 'job_id': row['job_id'],
            'rows': 0, 'success': 0, 'error': 0,
            'images_attached': 0, 'inline_clips': 0, 'error_classes': set(),
        })
        j['rows'] += 1
        j['success'] += row['status'] == 'success'
        j['error'] += row['status'] == 'error'
        j['images_attached'] += len(row['media']['image'])
        j['inline_clips'] += row['output_kind'] == 'video_inline'
        if row['error_class']:
            j['error_classes'].add(row['error_class'])
    for j in jobs.values():
        j['error_classes'] = sorted(j['error_classes'])

    # Same filter 05_aggregate.py uses: a call that errored or returned an empty
    # payload took no time to generate video, so folding it in would understate
    # the use case badly (cluster A's 104 E1 rows fail in ~3 s each). Computed
    # over the whole cluster, not just the judged prompts -- this is a property of
    # the use case, and for A the judged set is one prompt out of 104.
    latencies = sorted(r['latency_ms'] for r in rows
                       if r['latency_ms'] and r['status'] == 'success'
                       and r['output_kind'] != 'empty')

    dataset = {
        'cluster': cluster,
        'use_case': use_case_id,
        'use_case_label': use_case_label,
        'use_case_description': use_case_desc,
        'source': 'results.csv + analysis/{success_clusters,failures_rerun}.csv',
        # Prompt counts the UI needs to say what is missing, not just what is here.
        'uniq_prompts': len(by_index),
        'clips_judged': len(prompts),
        'unretrievable': sum(1 for r in rows if r['output_kind'] == 'video_gcs'),
        'median_latency_ms': latencies[len(latencies) // 2] if latencies else None,
        'jobs': [jobs[k] for k in sorted(jobs)],
        'prompts': prompts,
        'rows': rows,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / 'dataset.json').write_text(
        json.dumps(dataset, ensure_ascii=False, indent=2), encoding='utf-8')

    # ---- report -------------------------------------------------------------
    print(f'cluster {cluster} ({use_case_id}): {len(rows)} rows across {len(jobs)} jobs, '
          f'{len(by_index)} unique prompts')
    for k in sorted(jobs):
        j = jobs[k]
        print(f'  {k}  rows {j["rows"]:3}  ok {j["success"]:3}  err {j["error"]:3}  '
              f'imgs {j["images_attached"]:2}  inline {j["inline_clips"]}  '
              f'{",".join(j["error_classes"]) or "-"}')
    print(f'\nclips written: {len(clips)} -> {CLIPS.relative_to(ROOT)}')
    for idx in sorted(clips):
        c = clips[idx]
        print(f'  {cluster}-p{idx}.mp4  {c["bytes"]/1024/1024:5.2f} MB  from {c["source_job"]}')
    print(f'judgeable: {len(prompts)} of {len(by_index)} prompts '
          f'({dataset["unretrievable"]} outputs are gs:// only)')
    blocked = [p['id'] for p in prompts if p['unresolved_media']]
    print(f'prompts naming unresolvable media: {blocked or "none"}')
    print(f'dataset -> {(out_dir / "dataset.json").relative_to(ROOT)}')


if __name__ == '__main__':
    main()
