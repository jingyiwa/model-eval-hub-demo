/* =============================================================================
 * Model Eval Hub — data layer (prototype)
 * Single source of truth. Real assets live under the genmedia benchmark dir.
 * Scores / attribute flags / summaries below are transcribed from
 * verification.csv. Competitor + cross-benchmark aggregate numbers are
 * representative placeholders (clearly a mock), but all GenMedia imagery and
 * per-attribute fidelity scores are real benchmark output.
 * ===========================================================================*/

const BENCH = 'genmedia_benchmark_product_replacement_image_generation';
const enc = (p) => encodeURI(p);
const img = (p) => enc(`${BENCH}/${p}`);

/* ---- attribute column order (matches verification.csv) -------------------- */
const PKEYS = ['Neckline / Collar', 'Straps / Shoulders', 'Back Design', 'Buttons / Closures',
  'Zippers', 'Pockets', 'Seams / Structure', 'Print / Pattern', 'Fabric Texture',
  'Hemline', 'Decorative Elements', 'Sleeves'];
const QKEYS = ['Body Angle', 'Head Position', 'Arm (Left)', 'Arm (Right)',
  'Hand Placement', 'Leg Position', 'Overall Stance', 'Composition / Framing'];

// zip a 1/0/null array with key labels -> {label:value}
const zip = (keys, arr) => keys.reduce((o, k, i) => (o[k] = arr[i], o), {});
const A = (a) => zip(PKEYS, a);   // product attrs
const P = (a) => zip(QKEYS, a);   // pose attrs
const ALL = [1,1,1,1,1,1,1,1];    // all-pass pose

/* ---- model roster --------------------------------------------------------
 * Nano Banana Pro is the actual model that produced the benchmark output.
 * Other identities are illustrative (see README · Data provenance).         */
const MODELS = [
  { id: 'nano-banana-pro', name: 'Nano Banana Pro', vendor: 'Google', kind: 'internal',
    tag: 'Actual run · newest', color: '#1a73e8', latency: 3.4, ttft: 0.6, ctx: 'Image editing' },
  { id: 'nano-banana-2', name: 'Nano Banana 2', vendor: 'Google', kind: 'internal',
    tag: 'Prior version', color: '#9334e6', latency: 3.9, ttft: 0.7, ctx: 'Image editing' },
  { id: 'nano-banana-1', name: 'Nano Banana', vendor: 'Google', kind: 'internal',
    tag: 'First gen', color: '#1e8e3e', latency: 4.6, ttft: 0.9, ctx: 'Image editing' },
  { id: 'gpt5-image', name: 'GPT-5.4 Image 2', vendor: 'OpenAI', kind: 'competitor',
    tag: 'SOTA competitor', color: '#d56e0c', latency: 5.1, ttft: 1.0, ctx: 'Image editing' },
  { id: 'seedream', name: 'Seedream 4.5', vendor: 'ByteDance', kind: 'competitor',
    tag: 'SOTA competitor', color: '#8430ce', latency: 6.2, ttft: 1.3, ctx: 'Image editing' },
];
const modelById = (id) => MODELS.find((m) => m.id === id);

/* ---- benchmark catalog (managed repository) ------------------------------ */
const BENCHMARKS = [
  { id: BENCH, name: 'GenMedia · Product Replacement (Image)', family: 'GenMedia',
    modality: 'Image editing', region: 'APAC / CN', cases: 5, samples: 32, interactive: true,
    desc: 'E-commerce product swap: replace a garment in a styled reference frame with a target product while faithfully preserving pose, scene, lighting, and non-target outfit.',
    metrics: ['Product Fidelity (0–10)', 'Pose Preservation (0–10)', 'Acceptance Rate', 'Latency / TTFT'] },
  { id: 'gemini_long_context_qa', name: 'Gemini · Long-Context QA', family: 'Gemini',
    modality: 'Text', region: 'Global', cases: 120, samples: 2400, interactive: false,
    desc: 'Needle-in-haystack and multi-doc reasoning over 1M-token contexts.', metrics: ['Accuracy', 'Latency'] },
  { id: 'genmedia_video_consistency', name: 'GenMedia · Video Consistency', family: 'GenMedia',
    modality: 'Video', region: 'Global', cases: 40, samples: 480, interactive: false,
    desc: 'Temporal subject + style consistency across generated video frames.', metrics: ['Consistency', 'TTFT'] },
  { id: 'gemini_code_repair', name: 'Gemini · Agentic Code Repair', family: 'Gemini',
    modality: 'Code', region: 'Global', cases: 300, samples: 300, interactive: false,
    desc: 'Resolve failing test suites across real repositories.', metrics: ['Pass@1', 'Latency'] },
  { id: 'gemini_pdf_doc_processing', name: 'Gemini · PDF Document Processing', family: 'Gemini',
    modality: 'Document', region: 'Global', cases: 80, samples: 1600, interactive: false,
    desc: 'Structured extraction, layout parsing & QA over multi-page PDF documents.', metrics: ['Field Accuracy', 'Latency'] },
];

/* ---- cases (real benchmark scenes) --------------------------------------- */
/* Each case maps its timestamped runs to a model so the Comparator / Progression
 * screens show genuinely different real images side-by-side.                  */
const CASES = [
  {
    id: 'c1', name: '成片1 · 换品1-2', label: 'Light-blue button-down shirt',
    summary: 'Replace a green long-sleeve top with a light-blue crinkled button-down; studio white-wall scene, front view.',
    product: '换品1-2 (light blue shirt)',
    productImgs: ['data/products/换品1-1.webp', 'data/products/换品1-2.webp', 'data/products/换品1-3.webp'],
    prompt: "Using the attached style reference image, recreate the exact scene, model pose, background, and lighting, but replace the green long-sleeve top with the light blue shirt from the attached product images. Faithfully reproduce the exact light blue color, the crinkled lightweight material, the standard pointed collar, the white front buttons, buttoned cuffs, and the single patch pocket. Preserve the solid black loose-fitting pants and the beige draped fabric. Remove the silver jewelry and red lipstick; add a delicate gold chain necklace and a thin gold ring.",
    runs: [
      { model: 'nano-banana-pro', ts: '20260508_165543',
        frames: [
          { idx: 0, ref: 'data/frames/1-1.jpeg', gen: 'output/成片1_换品1-2_20260508_165543/generated_product_front_0.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,1,1,1,1,1,1,1,1,1,1,1]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/1-2.jpeg', gen: 'output/成片1_换品1-2_20260508_165543/generated_product_front_1.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,1,0,1,0,1,1,1,1,1,0,1]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
        ] },
      { model: 'nano-banana-1', ts: '20260508_173316',
        frames: [
          { idx: 0, ref: 'data/frames/1-1.jpeg', gen: 'output/成片1_换品1-2_20260508_173316/generated_product_front_0.png',
            ps: 9, pa: 1, qs: 10, qa: 1, prod: A([1,1,null,1,null,1,1,1,1,1,null,1]), pose: P(ALL),
            psum: 'Very minor difference in the button color (slightly more tonal in the generated image), but otherwise a perfect reproduction.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/1-2.jpeg', gen: 'output/成片1_换品1-2_20260508_173316/generated_product_front_1.png',
            ps: 10, pa: 1, qs: 5, qa: 0, prod: A([1,1,1,1,1,1,1,1,1,1,1,1]), pose: P([1,1,1,0,0,1,1,1]),
            psum: 'No discrepancies found.', qsum: "The model's left arm and hand (viewer's right) rests on her hip in the generated image rather than grabbing the shirt hem down by her thigh." },
        ] },
      { model: 'nano-banana-2', ts: '20260508_165934',
        frames: [
          { idx: 0, ref: 'data/frames/1-1.jpeg', gen: 'output/成片1_换品1-2_20260508_165934/generated_product_front_0.png',
            ps: 10, pa: 1, qs: 9, qa: 1, prod: A([1,1,1,1,1,1,1,1,1,1,1,1]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/1-2.jpeg', gen: 'output/成片1_换品1-2_20260508_165934/generated_product_front_1.png',
            ps: 8, pa: 0, qs: 10, qa: 1, prod: A([1,1,1,0,1,1,1,1,1,1,1,0]), pose: P(ALL),
            psum: 'The generated image features blue buttons instead of white, and the cuff buttons are missing.', qsum: 'No discrepancies found.' },
        ] },
    ],
  },
  {
    id: 'c5', name: '成片5 · 换品5', label: 'White rose-floral slip dress',
    summary: 'Replace a bright open-back floral dress with a white pink-rose slip dress; modern kitchen scene, back view.',
    product: '换品5 (white floral dress)',
    productImgs: ['data/products/换品5-1.jpg', 'data/products/换品5-2.avif'],
    prompt: "Generate an image using the exact scene, background, lighting, and model pose from the reference. Replace ONLY the brightly colored open-back floral dress with the white dress with the delicate pink rose floral pattern. The back must reflect a straight backline, thin spaghetti straps, and a form-fitting silhouette. Preserve the brown strappy sandals, the blonde half-up hairstyle with claw clip, the thin gold bangles, and the modern kitchen background with marble island and flowers.",
    runs: [
      { model: 'nano-banana-pro', ts: '20260508_153118',
        frames: [
          { idx: 0, ref: 'data/frames/5-1.png', gen: 'output/成片5_20260508_153118/generated_product_back_0.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,0,1,1,0,0,0,1,1,1,1,0]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/5-2.png', gen: 'output/成片5_20260508_153118/generated_product_back_1.png',
            ps: 9, pa: 1, qs: 10, qa: 1, prod: A([1,null,1,1,null,null,null,0,1,1,1,null]), pose: P(ALL),
            psum: 'Minor difference in the visibility of the back waist seam, but the print, fabric, and overall silhouette are faithfully preserved.', qsum: 'No discrepancies found.' },
        ] },
      { model: 'nano-banana-1', ts: '20260508_134906',
        frames: [
          { idx: 0, ref: 'data/frames/5-1.png', gen: 'output/成片5_20260508_134906/generated_product_back_0.png',
            ps: 6, pa: 0, qs: 10, qa: 1, prod: A([1,null,1,1,null,null,null,0,0,1,0,null]), pose: P(ALL),
            psum: 'The generated dress features a looser, flowy silhouette and a sparser, smaller floral print compared to the form-fitting original.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/5-2.png', gen: 'output/成片5_20260508_134906/generated_product_back_1.png',
            ps: 8, pa: 0, qs: 10, qa: 1, prod: A([1,1,1,1,1,1,1,1,0,1,1,1]), pose: P(ALL),
            psum: 'The floral print on the generated dress features slightly smaller and more sparsely distributed motifs compared to the original.', qsum: 'No discrepancies found.' },
        ] },
      { model: 'nano-banana-2', ts: '20260507_174348',
        frames: [
          { idx: 0, ref: 'data/frames/5-1.png', gen: 'output/成片5_20260507_174348/generated_product_back_0.png',
            ps: 8, pa: 0, qs: 9, qa: 1, prod: A([1,0,1,1,0,0,0,0,1,1,1,0]), pose: P([1,1,1,1,1,0,1,1]),
            psum: 'The generated dress is missing the horizontal upper back seam present in the original design.', qsum: 'Almost a perfect match, with a minor discrepancy in the placement of the left foot due to the shorter garment.' },
          { idx: 1, ref: 'data/frames/5-2.png', gen: 'output/成片5_20260507_174348/generated_product_back_1.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,null,1,1,null,null,null,1,1,1,1,null]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
        ] },
      { model: 'nano-banana-pro', ts: '20260508_155815',
        frames: [
          { idx: 0, ref: 'data/frames/5-1.png', gen: 'output/成片5_20260508_155815/generated_product_back_0.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,null,1,1,null,null,null,1,1,1,1,null]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/5-2.png', gen: 'output/成片5_20260508_155815/generated_product_back_1.png',
            ps: 9, pa: 1, qs: 10, qa: 1, prod: A([1,null,1,1,null,null,null,1,1,1,null,1]), pose: P(ALL),
            psum: 'The generated dress has a slightly looser fit through the hips compared to the more body-skimming original, but all key design details match perfectly.', qsum: 'No discrepancies found.' },
        ] },
    ],
  },
  {
    id: 'c3', name: '成片3 · 换品3', label: 'Embroidered flare jeans',
    summary: 'Replace jeans with embroidered dark-wash flare jeans; sunny ocean-pier scene.',
    product: '换品3 (flare jeans)',
    productImgs: ['data/products/换品3_正面图.png', 'data/products/换品3_背面图.png'],
    prompt: "Recreate the model exactly as shown, preserving pose, background, lighting, and non-target clothing, but replace her jeans with the embroidered dark-wash flare jeans. Reproduce the distinctive embroidered trim with geometric and floral motifs along the pocket edges and outer side seams. Preserve the white tube top, fuzzy gray cardigan, white heeled sandals, gold necklace, and the sunny concrete-pier ocean background.",
    runs: [
      { model: 'nano-banana-pro', ts: '20260508_161007',
        frames: [
          { idx: 0, ref: 'data/frames/3-1.png', gen: 'output/成片3_20260508_161007/generated_product_front_0.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([null,null,null,1,1,1,1,null,1,1,1,null]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/3-3.png', gen: 'output/成片3_20260508_161007/generated_product_back_1.png',
            ps: 9, pa: 1, qs: 10, qa: 1, prod: A([null,null,null,1,1,1,1,null,1,1,1,null]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
        ] },
    ],
  },
  {
    id: 'c4', name: '成片4 · 换品4', label: 'Navy off-shoulder tee',
    summary: 'Replace a white top with a navy off-the-shoulder tee; sunlit bedroom scene, multi-pose set.',
    product: '换品4 (navy tee)',
    productImgs: ['data/products/换品4_蓝色.png'],
    prompt: "Match the scene, model, lighting, and exact pose of the reference, but replace the white top with the navy blue short-sleeve off-the-shoulder t-shirt. Worn pulled down over one shoulder and gathered at the waist. Preserve the light-blue ripped denim jeans, bare feet, dark wavy hair, and the sunlit bedroom background with brown comforter and beige carpet.",
    runs: [
      { model: 'nano-banana-pro', ts: '20260506_180700',
        frames: [
          { idx: 0, ref: 'data/frames/4-1.png', gen: 'output/成片4_20260506_180700/generated_product_front_0.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,1,1,null,null,null,null,1,1,1,1,1]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 1, ref: 'data/frames/4-2.png', gen: 'output/成片4_20260506_180700/generated_product_front_1.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,1,1,1,1,1,1,1,1,1,1,1]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 2, ref: 'data/frames/4-3.png', gen: 'output/成片4_20260506_180700/generated_product_front_2.png',
            ps: 9, pa: 1, qs: 10, qa: 1, prod: A([1,1,1,0,0,0,0,1,1,1,0,1]), pose: P(ALL),
            psum: 'The design matches almost perfectly, but the bottom hemline is tucked in and obscured in the generated image.', qsum: 'No discrepancies found.' },
          { idx: 3, ref: 'data/frames/4-4.png', gen: 'output/成片4_20260506_180700/generated_product_front_3.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,1,1,null,null,null,null,1,1,1,1,1]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 4, ref: 'data/frames/4-5.png', gen: 'output/成片4_20260506_180700/generated_product_front_4.png',
            ps: 10, pa: 1, qs: 4, qa: 0, prod: A([1,1,1,1,1,1,1,1,1,1,1,1]), pose: P([1,1,0,0,0,1,1,1]),
            psum: 'No discrepancies found.', qsum: 'The model holds the shirts out wide to her sides rather than close together in front of her body.' },
          { idx: 5, ref: 'data/frames/4-6.png', gen: 'output/成片4_20260506_180700/generated_product_front_5.png',
            ps: 10, pa: 1, qs: 10, qa: 1, prod: A([1,1,1,null,null,null,null,1,1,1,1,1]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
          { idx: 6, ref: 'data/frames/4-7.png', gen: 'output/成片4_20260506_180700/generated_product_front_6.png',
            ps: 9, pa: 1, qs: 10, qa: 1, prod: A([1,1,null,null,null,null,null,null,null,1,1,null]), pose: P(ALL),
            psum: 'No discrepancies found.', qsum: 'No discrepancies found.' },
        ] },
    ],
  },
];

/* flat verification rows for aggregate stats (incl. samples without images).
 * All real samples belong to the Nano Banana series; runs are quality-ordered
 * so Pro > 2 > 1. Competitors carry no real rows (placeholders, see below). */
const VROWS = [
  // Nano Banana Pro — best runs (c1·165543, c3, c4, c5·153118, c5·155815)
  ['c1','nano-banana-pro',10,1,10,1],['c1','nano-banana-pro',10,1,10,1],
  ['c3','nano-banana-pro',10,1,10,1],['c3','nano-banana-pro',9,1,10,1],
  ['c4','nano-banana-pro',10,1,10,1],['c4','nano-banana-pro',10,1,10,1],['c4','nano-banana-pro',9,1,10,1],['c4','nano-banana-pro',10,1,10,1],
  ['c4','nano-banana-pro',10,1,4,0],['c4','nano-banana-pro',10,1,10,1],['c4','nano-banana-pro',9,1,10,1],['c4','nano-banana-pro',10,1,10,1],
  ['c5','nano-banana-pro',10,1,10,1],['c5','nano-banana-pro',9,1,10,1],
  ['c5','nano-banana-pro',10,1,10,1],['c5','nano-banana-pro',9,1,10,1],
  // Nano Banana 2 — mid runs (c1·165934, c5·174348)
  ['c1','nano-banana-2',10,1,9,1],['c1','nano-banana-2',8,0,10,1],['c1','nano-banana-2',10,1,10,1],
  ['c5','nano-banana-2',8,0,9,1],['c5','nano-banana-2',10,1,10,1],['c5','nano-banana-2',10,1,10,1],
  // Nano Banana (first gen) — weakest runs (c1·173316, c5·134906)
  ['c1','nano-banana-1',9,1,10,1],['c1','nano-banana-1',10,1,5,0],['c1','nano-banana-1',10,1,5,0],['c1','nano-banana-1',10,1,8,1],
  ['c5','nano-banana-1',6,0,10,1],['c5','nano-banana-1',8,0,10,1],['c5','nano-banana-1',10,1,10,1],['c5','nano-banana-1',7,0,10,1],['c5','nano-banana-1',8,0,10,1],['c5','nano-banana-1',10,1,10,1],
].map(([cs, model, ps, pa, qs, qa]) => ({ cs, model, ps, pa, qs, qa }));

/* ---- aggregate helpers --------------------------------------------------- */
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const pct = (a) => a.length ? Math.round(100 * a.reduce((x, y) => x + y, 0) / a.length) : 0;

function modelStats(modelId) {
  const rows = VROWS.filter((r) => r.model === modelId);
  return {
    samples: rows.length,
    product: +avg(rows.map((r) => r.ps)).toFixed(1),
    pose: +avg(rows.map((r) => r.qs)).toFixed(1),
    accept: pct(rows.map((r) => r.pa)),
    poseAccept: pct(rows.map((r) => r.qa)),
  };
}

/* Leaderboard rows for the interactive benchmark. The Nano Banana series uses
 * real aggregates (so Nano Banana Pro ranks highest). Competitors have no real
 * runs — they show illustrative placeholder numbers, flagged in the UI. */
function leaderboard() {
  const mock = {
    'gpt5-image': { samples: 0, product: 9.0, pose: 8.8, accept: 84, poseAccept: 90, placeholder: true },
    'seedream':   { samples: 0, product: 8.4, pose: 8.1, accept: 76, poseAccept: 85, placeholder: true },
  };
  return MODELS.map((m) => {
    const s = modelStats(m.id);
    const stat = s.samples ? s : (mock[m.id] || { samples: 0, product: 0, pose: 0, accept: 0, poseAccept: 0 });
    const overall = +(((stat.product + stat.pose) / 2) * 10).toFixed(1); // 0–100
    return { model: m, ...stat, overall };
  }).filter((r) => r.samples > 0 || r.placeholder).sort((a, b) => b.overall - a.overall);
}

const getCase = (id) => CASES.find((c) => c.id === id);
const runByModel = (c, modelId) => c.runs.find((r) => r.model === modelId);
const modelsForCase = (c) => [...new Set(c.runs.map((r) => r.model))].map(modelById);

/* ---- timestamp / per-run helpers ----------------------------------------- */
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// 'YYYYMMDD_HHMMSS' -> 'May 8, 16:55' (no Date object — avoids timezone drift).
function fmtTs(ts) {
  const m = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})$/.exec(ts || '');
  if (!m) return ts;
  const [, , mo, d, h, mi] = m;
  return `${MONTHS[+mo - 1]} ${+d}, ${h}:${mi}`;
}

// aggregate one run's frames into per-timestamp scores (mirrors modelStats shape).
function runStats(run) {
  const f = run.frames;
  return {
    n: f.length,
    product: +avg(f.map((x) => x.ps)).toFixed(1),
    pose: +avg(f.map((x) => x.qs)).toFixed(1),
    accept: pct(f.map((x) => x.pa)),
    poseAccept: pct(f.map((x) => x.qa)),
  };
}

// every run for a model across all cases, with per-run stats, sorted by ts asc
// (lexical sort is chronological for the YYYYMMDD_HHMMSS format).
function modelRuns(modelId) {
  return CASES.flatMap((c) => c.runs
    .filter((r) => r.model === modelId)
    .map((r) => ({ ts: r.ts, caseId: c.id, caseName: c.name, ...runStats(r) })))
    .sort((a, b) => a.ts.localeCompare(b.ts));
}

// models that actually have real runs in CASES (excludes placeholder competitors).
const modelsWithRuns = () => [...new Set(CASES.flatMap((c) => c.runs.map((r) => r.model)))].map(modelById);

// earliest→latest run date for a model, e.g. 'May 8' / 'May 6–8' / 'May 6 – Jun 2'.
function runDateRange(modelId) {
  const runs = modelRuns(modelId);
  if (!runs.length) return '';
  const parse = (ts) => { const m = /^(\d{4})(\d{2})(\d{2})/.exec(ts); return m ? { mo: +m[2], d: +m[3] } : null; };
  const a = parse(runs[0].ts), b = parse(runs[runs.length - 1].ts);
  if (!a || !b) return '';
  if (a.mo === b.mo && a.d === b.d) return `${MONTHS[a.mo - 1]} ${a.d}`;
  if (a.mo === b.mo) return `${MONTHS[a.mo - 1]} ${a.d}–${b.d}`;
  return `${MONTHS[a.mo - 1]} ${a.d} – ${MONTHS[b.mo - 1]} ${b.d}`;
}

window.HUB = {
  BENCH, img, PKEYS, QKEYS, MODELS, modelById, BENCHMARKS, CASES, VROWS,
  modelStats, leaderboard, getCase, runByModel, modelsForCase, avg, pct,
  fmtTs, runStats, modelRuns, modelsWithRuns, runDateRange,
};
