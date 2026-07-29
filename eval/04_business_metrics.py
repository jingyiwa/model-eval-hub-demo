#!/usr/bin/env python3
"""
Business metric packs: score each clip against industry packs and generated sets.

Two entry points into the same scorer:
  * eval/packs/*.json          -- versioned, predefined industry packs
  * FREE_TEXT_PRESETS below    -- real generation from a stakeholder's description

The site is static, so free-text generation cannot run in the browser. Instead the
generator runs here for a few representative inputs and the results are committed;
the UI keyword-matches typed input to the nearest preset and discloses the fallback.

    uv run python eval/04_business_metrics.py [CLUSTER]     # default: C

Reads eval/out/<CLUSTER>/dataset.json, writes eval/out/<CLUSTER>/business.json.

The generated sets are cached cluster-independently in eval/out/generated_packs.json.
The same free text regenerates to slightly different metric lists each run, so
without the cache `generated_2` would mean a different thing in each use case and
the aggregated pack would be comparing scores that were never on the same scale.
Delete that file to regenerate; every cluster must then be re-scored.
"""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config  # noqa: E402

GEN_PROMPT = (config.EVAL / 'prompts' / 'business_metrics.md').read_text(encoding='utf-8')
PACKS_DIR = config.EVAL / 'packs'
WORKERS = 4

# Representative stakeholder inputs. Generated for real, then committed.
FREE_TEXT_PRESETS = [
    'I care about brand safety and whether the product stays on screen the whole time.',
    'We are running this on TikTok and Reels. I need to know if it grabs attention in '
    'the first two seconds and whether it works with the sound off.',
    'Our legal team needs to sign this off. Flag anything with real people, '
    'recognisable brands, or text we cannot read.',
]

GEN_SCHEMA = {
    'type': 'OBJECT',
    'properties': {
        'name': {'type': 'STRING'},
        'description': {'type': 'STRING'},
        'metrics': {
            'type': 'ARRAY',
            'items': {
                'type': 'OBJECT',
                'properties': {
                    'key': {'type': 'STRING'},
                    'label': {'type': 'STRING'},
                    'unit': {'type': 'STRING',
                             'enum': ['score_10', 'percent', 'count']},
                    'definition': {'type': 'STRING'},
                },
                'required': ['key', 'label', 'unit', 'definition'],
            },
        },
    },
    'required': ['name', 'description', 'metrics'],
}


def score_schema(metrics):
    props = {}
    for m in metrics:
        props[m['key']] = {
            'type': 'OBJECT',
            'properties': {
                'value': {'type': 'NUMBER', 'nullable': True},
                'rationale': {'type': 'STRING'},
            },
            'required': ['value', 'rationale'],
        }
    return {'type': 'OBJECT', 'properties': props, 'required': list(props)}


SCORER = """You score a generated video against a specific set of business metrics.

Watch the video, then return a value and a one-sentence rationale for each metric.
The rationale must name what you actually saw in the clip, not restate the metric.

Units:
  score_10 -- an integer 1 to 10
  percent  -- 0 to 100, a proportion of the clip
  count    -- a whole number of occurrences

Return null for `value` only when the metric genuinely does not apply to this clip
(for example a cast metric on a clip with no people). Say so in the rationale.
Do not return null merely because the answer is unflattering."""


def load_packs():
    packs = []
    for path in sorted(PACKS_DIR.glob('*.json')):
        pack = json.loads(path.read_text(encoding='utf-8'))
        pack['source'] = 'predefined'
        packs.append(pack)
    return packs


def generate_pack(cl, model, text, n):
    resp = cl.models.generate_content(
        model=model,
        contents=f'Stakeholder input:\n\n"{text}"\n\nProduce the metric set.',
        config={
            'system_instruction': GEN_PROMPT,
            'temperature': 0,
            'response_mime_type': 'application/json',
            'response_schema': GEN_SCHEMA,
        },
    )
    data = json.loads(resp.text)
    return {
        'id': f'generated_{n}',
        'name': data['name'],
        'industry': 'Generated from free text',
        'description': data['description'],
        'source': 'generated',
        'input_text': text,
        'metrics': data['metrics'],
    }


def score(cl, model, pack, clip_path, prompt_text):
    from google.genai import types

    lines = '\n'.join(
        f'- {m["key"]} ({m["unit"]}) — {m["label"]}: {m["definition"]}'
        for m in pack['metrics'])
    extra = ''
    if pack.get('assumption'):
        extra = f'\n\nAssumption in force: {pack["assumption"]}'

    resp = cl.models.generate_content(
        model=model,
        contents=types.Content(role='user', parts=[
            types.Part.from_bytes(data=Path(clip_path).read_bytes(),
                                  mime_type='video/mp4'),
            types.Part.from_text(text=(
                f'The video was generated from this prompt:\n\n{prompt_text}\n\n'
                f'Score it on the "{pack["name"]}" metric set:\n\n{lines}{extra}')),
        ]),
        config={
            'system_instruction': SCORER,
            'temperature': 0,
            'response_mime_type': 'application/json',
            'response_schema': score_schema(pack['metrics']),
        },
    )
    data = json.loads(resp.text)
    out = []
    for m in pack['metrics']:
        block = data.get(m['key']) or {}
        val = block.get('value')
        out.append({
            'key': m['key'], 'label': m['label'], 'unit': m['unit'],
            'value': None if val is None else round(float(val), 1),
            'rationale': (block.get('rationale') or '').strip(),
        })
    return out


def main():
    out = config.out_dir(config.cluster_arg())
    dataset = config.load_json(out / 'dataset.json')
    prompts = [p for p in dataset['prompts'] if p.get('clip')]

    cl = config.client()
    model = config.resolve_model(cl)
    print(f'judge model: {model}\n')

    packs = load_packs()
    print(f'{len(packs)} predefined packs: ' +
          ', '.join(p['id'] for p in packs))

    cache = config.OUT / 'generated_packs.json'
    if cache.exists():
        generated = config.load_json(cache)
        print(f'{len(generated)} generated metric sets from cache '
              f'({cache.relative_to(config.ROOT)})')
    else:
        print(f'generating {len(FREE_TEXT_PRESETS)} metric sets from free text...')
        generated = [generate_pack(cl, model, text, n)
                     for n, text in enumerate(FREE_TEXT_PRESETS, start=1)]
        config.dump_json(cache, generated)
    for pack in generated:
        packs.append(pack)
        print(f'  {pack["id"]}  "{pack["name"]}"  '
              f'{len(pack["metrics"])} metrics  <- {pack["input_text"][:52]}...')

    jobs = [(pack, p) for pack in packs for p in prompts]
    print(f'\nscoring {len(packs)} packs x {len(prompts)} clips '
          f'= {len(jobs)} calls...')

    def run(job):
        pack, p = job
        vals = score(cl, model, pack, config.ROOT / p['clip']['file'], p['prompt'])
        return pack['id'], p['id'], vals

    scores = {}
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for pack_id, prompt_id, vals in pool.map(run, jobs):
            scores.setdefault(pack_id, {})[prompt_id] = vals
            print('.', end='', flush=True)
    print()

    config.dump_json(out / 'business.json', {
        'judge_model': model,
        'packs': packs,
        'scores': scores,
    })

    print()
    for pack in packs:
        per = scores.get(pack['id'], {})
        tens = [v['value'] for row in per.values() for v in row
                if v['unit'] == 'score_10' and v['value'] is not None]
        mean = f'{sum(tens)/len(tens):.1f}' if tens else 'n/a'
        print(f'  {pack["id"]:16} {len(per)} clips  mean score_10 {mean}')
    print(f'\n-> {(out / "business.json").relative_to(config.ROOT)}')


if __name__ == '__main__':
    main()
