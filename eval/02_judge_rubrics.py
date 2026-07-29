#!/usr/bin/env python3
"""
Rubric evaluator: score each clip against its generated rubric.

    uv run python eval/02_judge_rubrics.py [CLUSTER]        # default: C

Reads eval/out/<CLUSTER>/{dataset,rubrics}.json, writes
eval/out/<CLUSTER>/verdicts.json.

Items marked `requires_*` by the generator are NOT sent to the judge -- they are
recorded as `unverifiable` programmatically. Asking a judge to grade a requirement
whose reference media is missing invites a confident guess, which is exactly the
failure mode this pipeline exists to expose (RERUN_PLAYBOOK.md 1.3b).

Runs PASSES independent evaluations per clip at temperature 0 and reports per-item
agreement, so judge self-consistency is visible rather than assumed.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config  # noqa: E402

PROMPT = (config.EVAL / 'prompts' / 'rubric_evaluator.md').read_text(encoding='utf-8')
PASSES = 2

SCHEMA = {
    'type': 'OBJECT',
    'properties': {
        'verdicts': {
            'type': 'ARRAY',
            'items': {
                'type': 'OBJECT',
                'properties': {
                    'id': {'type': 'STRING'},
                    'verdict': {'type': 'STRING', 'enum': ['pass', 'fail', 'unclear']},
                    'confidence': {'type': 'NUMBER'},
                    'evidence_ts': {'type': 'STRING'},
                    'rationale': {'type': 'STRING'},
                },
                'required': ['id', 'verdict', 'confidence', 'evidence_ts', 'rationale'],
            },
        },
    },
    'required': ['verdicts'],
}


def video_part(path):
    from google.genai import types
    return types.Part.from_bytes(
        data=Path(path).read_bytes(), mime_type='video/mp4')


def judge_once(cl, model, clip_path, prompt_text, items, seed_note):
    import json
    from google.genai import types

    listing = '\n'.join(
        f'- {i["id"]} [{i["category"]}] {i["text"]}' for i in items)
    user = f"""The video was generated from this prompt:

---
{prompt_text}
---

Grade the video against these {len(items)} rubric items. Return one verdict per id.

{listing}"""

    resp = cl.models.generate_content(
        model=model,
        contents=types.Content(role='user', parts=[
            video_part(clip_path),
            types.Part.from_text(text=user),
        ]),
        config={
            'system_instruction': PROMPT + seed_note,
            'temperature': 0,
            'response_mime_type': 'application/json',
            'response_schema': SCHEMA,
        },
    )
    by_id = {}
    for v in json.loads(resp.text).get('verdicts', []):
        by_id[v['id']] = v
    return by_id


def main():
    out = config.out_dir(config.cluster_arg())
    dataset = config.load_json(out / 'dataset.json')
    rubrics = {r['prompt_id']: r
               for r in config.load_json(out / 'rubrics.json')['rubrics']}

    cl = config.client()
    model = config.resolve_model(cl)
    print(f'judge model: {model}  ({PASSES} passes per clip)\n')

    results = []
    for prompt in dataset['prompts']:
        pid = prompt['id']
        clip = prompt.get('clip')
        rubric = rubrics[pid]

        checkable = [i for i in rubric['items']
                     if not i['verifiable_from'].startswith('requires_')]
        blocked = [i for i in rubric['items']
                   if i['verifiable_from'].startswith('requires_')]

        if not clip:
            print(f'{pid}  no clip -- all {len(rubric["items"])} items unscored')
            results.append({'prompt_id': pid, 'clip': None, 'items': []})
            continue

        path = config.ROOT / clip['file']
        passes = []
        for n in range(PASSES):
            note = ('' if n == 0 else
                    '\n\nGrade independently and from scratch.')
            passes.append(judge_once(cl, model, path, prompt['prompt'],
                                     checkable, note))

        items = []
        for item in checkable:
            vs = [p.get(item['id']) for p in passes]
            vs = [v for v in vs if v]
            if not vs:
                items.append({**item, 'verdict': 'unclear', 'agreement': None,
                              'rationale': 'judge returned no verdict for this id',
                              'evidence_ts': None, 'confidence': 0.0})
                continue
            verdicts = [v['verdict'] for v in vs]
            agree = len(set(verdicts)) == 1
            # On disagreement take the more conservative reading.
            chosen = vs[0] if agree else min(
                vs, key=lambda v: {'pass': 2, 'unclear': 1, 'fail': 0}[v['verdict']])
            items.append({
                **item,
                'verdict': chosen['verdict'],
                'confidence': round(float(chosen.get('confidence', 0)), 2),
                'evidence_ts': chosen.get('evidence_ts'),
                'rationale': chosen.get('rationale', '').strip(),
                'agreement': agree,
                'all_verdicts': verdicts,
            })
        for item in blocked:
            items.append({
                **item,
                'verdict': 'unverifiable',
                'confidence': None,
                'evidence_ts': None,
                'rationale': item.get('blocked_reason', ''),
                'agreement': None,
                'all_verdicts': [],
            })

        results.append({'prompt_id': pid, 'clip': clip['file'], 'items': items})

        p = sum(1 for i in items if i['verdict'] == 'pass')
        f = sum(1 for i in items if i['verdict'] == 'fail')
        u = sum(1 for i in items if i['verdict'] == 'unclear')
        b = len(blocked)
        dis = sum(1 for i in items if i.get('agreement') is False)
        print(f'{pid}  pass {p:2}  fail {f:2}  unclear {u}  unverifiable {b}  '
              f'| disagreed {dis}/{len(checkable)}')

    config.dump_json(out / 'verdicts.json',
                     {'judge_model': model, 'passes': PASSES, 'results': results})

    allitems = [i for r in results for i in r['items']]
    scored = [i for i in allitems if i['verdict'] in ('pass', 'fail')]
    dis = sum(1 for i in allitems if i.get('agreement') is False)
    checked = sum(1 for i in allitems if i.get('agreement') is not None)
    print(f'\n{len(allitems)} items | {len(scored)} scored | '
          f'agreement {100*(checked-dis)/checked:.0f}% ({dis} disagreements)')
    print(f'-> {(out / "verdicts.json").relative_to(config.ROOT)}')


if __name__ == '__main__':
    main()
