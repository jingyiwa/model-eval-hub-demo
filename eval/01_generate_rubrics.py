#!/usr/bin/env python3
"""
Rubric generator: prompt text + wire media manifest -> atomic rubric items.

    uv run python eval/01_generate_rubrics.py [CLUSTER]     # default: C

Reads eval/out/<CLUSTER>/dataset.json (from 00_extract_dataset.py), writes
eval/out/<CLUSTER>/rubrics.json. One Gemini call per prompt.

The media manifest matters as much as the prompt: an item that depends on a
reference image the request never attached must come back `requires_reference_image`,
not as a requirement the model failed. See RERUN_PLAYBOOK.md 1.3(b).
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config  # noqa: E402

PROMPT = (config.EVAL / 'prompts' / 'rubric_generator.md').read_text(encoding='utf-8')

CATEGORIES = ['subject', 'action', 'camera', 'style', 'scene',
              'preservation', 'timing', 'audio']
VERIFIABLE = ['video', 'audio', 'requires_reference_image', 'requires_source_media']

SCHEMA = {
    'type': 'OBJECT',
    'properties': {
        'items': {
            'type': 'ARRAY',
            'items': {
                'type': 'OBJECT',
                'properties': {
                    'text': {'type': 'STRING'},
                    'category': {'type': 'STRING', 'enum': CATEGORIES},
                    'weight': {'type': 'INTEGER'},
                    'verifiable_from': {'type': 'STRING', 'enum': VERIFIABLE},
                    'source_span': {'type': 'STRING'},
                    'blocked_reason': {'type': 'STRING'},
                },
                'required': ['text', 'category', 'weight',
                             'verifiable_from', 'source_span'],
            },
        },
    },
    'required': ['items'],
}


def manifest_note(prompt):
    """Describe what the run under test actually shipped.

    Deliberately the *judged* run's manifest, not the best-grounded archived
    run's: we score the video this run produced, and the reviewer has no access
    to media it never received (the archived reference images live in a GCS
    bucket that is unreachable from here).
    """
    media = prompt['judged_media']
    imgs = media['image']
    unresolved = sorted(set(media['video_ref']) | set(prompt['unresolved_media']))
    lines = []

    if imgs:
        lines.append(f'- {len(imgs)} reference image(s) WERE attached and are '
                     f'available to the reviewer.')
    else:
        lines.append('- NO reference images were attached to this request, and '
                     'none are available to the reviewer. Any requirement that '
                     'depends on matching a referenced image (@图片1, @Image1, '
                     '"角色造型使用image", "as shown in the reference image") is '
                     'therefore NOT checkable.')

    if unresolved:
        names = ', '.join(unresolved)
        lines.append(f'- A source video was named in the prompt text as a bare '
                     f'filename ({names}) but NO video file was attached. The '
                     f'filename is unresolvable; no such asset exists. Any '
                     f'requirement that depends on comparing against that source '
                     f'video is NOT checkable.')
    else:
        lines.append('- No source video was attached, and none is available to '
                     'the reviewer.')

    lines.append('- The generated output video IS available to the reviewer.')
    return '\n'.join(lines)


def generate(cl, model, prompt):
    user = f"""## Generation prompt

{prompt['prompt']}

## Media actually shipped on the wire

{manifest_note(prompt)}

Produce the rubric."""

    resp = cl.models.generate_content(
        model=model,
        contents=user,
        config={
            'system_instruction': PROMPT,
            'temperature': 0,
            'response_mime_type': 'application/json',
            'response_schema': SCHEMA,
        },
    )
    import json
    data = json.loads(resp.text)

    items = []
    for n, raw in enumerate(data.get('items', []), start=1):
        vf = raw['verifiable_from']
        item = {
            'id': f'r{n}',
            'text': raw['text'].strip(),
            'category': raw['category'],
            'weight': max(1, min(2, int(raw.get('weight', 1)))),
            'verifiable_from': vf,
            'source_span': raw.get('source_span', '').strip(),
        }
        if vf.startswith('requires_'):
            item['blocked_reason'] = raw.get('blocked_reason', '').strip() or (
                'depends on media that was never shipped with the request '
                '(RERUN_PLAYBOOK.md 1.3b)')
        items.append(item)
    return items


def main():
    out = config.out_dir(config.cluster_arg())
    dataset = config.load_json(out / 'dataset.json')
    cl = config.client()
    model = config.resolve_model(cl)
    print(f'judge model: {model}\n')

    rubrics = []
    for prompt in dataset['prompts']:
        items = generate(cl, model, prompt)
        blocked = [i for i in items if i['verifiable_from'].startswith('requires_')]
        rubrics.append({
            'prompt_id': prompt['id'],
            'request_index': prompt['request_index'],
            'generator_model': model,
            'items': items,
        })
        print(f'{prompt["id"]}  {len(items):2} items  '
              f'{len(blocked)} unverifiable  '
              f'(judged run {prompt["judged_job"]}: '
              f'{len(prompt["judged_media"]["image"])} imgs, '
              f'{len(prompt["unresolved_media"])} unresolved refs)')

    config.dump_json(out / 'rubrics.json', {
        'generator_model': model,
        'rubrics': rubrics,
    })
    total = sum(len(r['items']) for r in rubrics)
    blocked = sum(1 for r in rubrics for i in r['items']
                  if i['verifiable_from'].startswith('requires_'))
    print(f'\n{total} items total, {blocked} unverifiable '
          f'({100*blocked/total:.0f}% blocked on missing media)')
    print(f'-> {(out / "rubrics.json").relative_to(config.ROOT)}')


if __name__ == '__main__':
    main()
