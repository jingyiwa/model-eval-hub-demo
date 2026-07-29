"""Shared configuration for the eval pipeline.

Auth: this repo is developed on a GCP workstation with application-default
credentials, so the default path is Vertex AI. Set GEMINI_API_KEY to use the
Gemini Developer API instead.
"""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EVAL = Path(__file__).resolve().parent
OUT = EVAL / 'out'
CLIPS = ROOT / 'assets' / 'media' / 'clips'
DATA = ROOT / 'assets' / 'data'

# The judge. Override with JUDGE_MODEL when the published id changes -- resolve()
# below verifies the id against the live model list rather than trusting it.
JUDGE_MODEL = os.environ.get('JUDGE_MODEL', 'gemini-3.6-flash')

# Ordered fallbacks, tried only if JUDGE_MODEL is not served.
MODEL_FALLBACKS = [
    'gemini-3.6-flash',
    'gemini-flash-latest',
    'gemini-2.5-flash',
]

PROJECT = os.environ.get('GOOGLE_CLOUD_PROJECT') or os.environ.get(
    'ANTHROPIC_VERTEX_PROJECT_ID') or 'jingyiwa-project-445909'
LOCATION = os.environ.get('GOOGLE_CLOUD_LOCATION', 'global')


def client():
    """A google-genai client, on Vertex unless GEMINI_API_KEY is set."""
    from google import genai

    key = os.environ.get('GEMINI_API_KEY')
    if key:
        return genai.Client(api_key=key)
    return genai.Client(vertexai=True, project=PROJECT, location=LOCATION)


def resolve_model(cl, verbose=True):
    """Return a model id that actually serves generateContent.

    The plan calls for confirming the judge id against the live model list on
    first run instead of hardcoding a string that may not exist yet.
    """
    candidates = [JUDGE_MODEL] + [m for m in MODEL_FALLBACKS if m != JUDGE_MODEL]
    for name in candidates:
        try:
            cl.models.generate_content(model=name, contents='ping')
        except Exception as exc:  # noqa: BLE001 - probing availability
            if verbose:
                print(f'  {name}: unavailable ({type(exc).__name__})', file=sys.stderr)
            continue
        if verbose and name != JUDGE_MODEL:
            print(f'  note: {JUDGE_MODEL} unavailable, using {name}', file=sys.stderr)
        return name
    raise SystemExit(
        'no judge model available. Tried: ' + ', '.join(candidates))


def cluster_arg(default='C'):
    """Cluster id from argv[1]. Every pipeline script is scoped to one cluster.

    Intermediates live in out/<CLUSTER>/ so runs over different clusters do not
    overwrite each other; 05_aggregate.py globs those directories back together.
    """
    c = (sys.argv[1] if len(sys.argv) > 1 else default).upper()
    if not c.isalnum() or len(c) > 2:
        raise SystemExit(f'bad cluster id {c!r}')
    return c


def out_dir(cluster):
    return OUT / cluster


def load_json(path):
    import json
    return json.loads(Path(path).read_text(encoding='utf-8'))


def dump_json(path, obj):
    import json
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(
        json.dumps(obj, ensure_ascii=False, indent=2), encoding='utf-8')
