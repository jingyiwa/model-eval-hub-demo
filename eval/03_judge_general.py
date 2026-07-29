#!/usr/bin/env python3
"""
General video criteria: physical plausibility, human realism, video quality.

    uv run python eval/03_judge_general.py [CLUSTER]        # default: C

Reads eval/out/<CLUSTER>/dataset.json, writes eval/out/<CLUSTER>/general.json.
One call per clip.

These scores are intrinsic properties of the clip, so they stay valid even though
the clips come from an ungrounded run -- unlike instruction-following, which is
depressed by media the generator never received.

Criteria are a list, not three fixed fields, so more can be added without a
migration on the consuming side.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config  # noqa: E402

PROMPT = (config.EVAL / 'prompts' / 'general_criteria.md').read_text(encoding='utf-8')

CRITERIA = [
    ('physical_plausibility', 'Physical plausibility'),
    ('human_realism', 'Human realism / normality'),
    ('video_quality', 'Video quality'),
]

SCHEMA = {
    'type': 'OBJECT',
    'properties': {
        'physical_plausibility': {
            'type': 'OBJECT',
            'properties': {
                'score': {'type': 'INTEGER', 'nullable': True},
                'rationale': {'type': 'STRING'},
                'evidence_ts': {'type': 'STRING'},
            },
            'required': ['score', 'rationale', 'evidence_ts'],
        },
        'human_realism': {
            'type': 'OBJECT',
            'properties': {
                'score': {'type': 'INTEGER', 'nullable': True},
                'rationale': {'type': 'STRING'},
                'evidence_ts': {'type': 'STRING'},
            },
            'required': ['score', 'rationale', 'evidence_ts'],
        },
        'video_quality': {
            'type': 'OBJECT',
            'properties': {
                'score': {'type': 'INTEGER', 'nullable': True},
                'rationale': {'type': 'STRING'},
                'evidence_ts': {'type': 'STRING'},
            },
            'required': ['score', 'rationale', 'evidence_ts'],
        },
        'notable_defects': {
            'type': 'ARRAY',
            'items': {
                'type': 'OBJECT',
                'properties': {
                    'description': {'type': 'STRING'},
                    'evidence_ts': {'type': 'STRING'},
                },
                'required': ['description', 'evidence_ts'],
            },
        },
    },
    'required': ['physical_plausibility', 'human_realism', 'video_quality',
                 'notable_defects'],
}


def main():
    out = config.out_dir(config.cluster_arg())
    dataset = config.load_json(out / 'dataset.json')
    cl = config.client()
    model = config.resolve_model(cl)
    print(f'judge model: {model}\n')

    from google.genai import types
    import json

    results = []
    for prompt in dataset['prompts']:
        clip = prompt.get('clip')
        if not clip:
            results.append({'prompt_id': prompt['id'], 'clip': None,
                            'criteria': [], 'notable_defects': []})
            continue

        path = config.ROOT / clip['file']
        resp = cl.models.generate_content(
            model=model,
            contents=types.Content(role='user', parts=[
                types.Part.from_bytes(data=path.read_bytes(),
                                      mime_type='video/mp4'),
                types.Part.from_text(
                    text='Assess this generated video on the three criteria.'),
            ]),
            config={
                'system_instruction': PROMPT,
                'temperature': 0,
                'response_mime_type': 'application/json',
                'response_schema': SCHEMA,
            },
        )
        data = json.loads(resp.text)

        criteria = []
        for key, label in CRITERIA:
            block = data.get(key) or {}
            criteria.append({
                'key': key,
                'label': label,
                'score': block.get('score'),
                'rationale': (block.get('rationale') or '').strip(),
                'evidence_ts': block.get('evidence_ts'),
            })
        defects = [
            {'description': d.get('description', '').strip(),
             'evidence_ts': d.get('evidence_ts')}
            for d in data.get('notable_defects', [])
            if d.get('description')
        ]

        results.append({'prompt_id': prompt['id'], 'clip': clip['file'],
                        'criteria': criteria, 'notable_defects': defects})

        shown = '  '.join(
            f'{c["key"].split("_")[0][:4]}:{c["score"] if c["score"] is not None else "n/a":>3}'
            for c in criteria)
        print(f'{prompt["id"]}  {shown}   defects: {len(defects)}')

    config.dump_json(out / 'general.json',
                     {'judge_model': model,
                      'criteria': [{'key': k, 'label': v} for k, v in CRITERIA],
                      'results': results})
    print(f'\n-> {(out / "general.json").relative_to(config.ROOT)}')


if __name__ == '__main__':
    main()
