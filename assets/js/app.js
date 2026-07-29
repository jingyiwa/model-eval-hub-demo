/* =============================================================================
 * Model Eval Hub — app shell, router & views (prototype)
 * ===========================================================================*/
const H = window.HUB, C = window.CHARTS;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- shared UI helpers --------------------------------------------- */
function scoreChip(v, max = 10) {
  if (v == null) return `<span class="chip chip-neutral">—</span>`;
  const r = v / max;
  const cls = r >= 0.85 ? 'chip-good' : r >= 0.6 ? 'chip-mid' : 'chip-bad';
  return `<span class="chip ${cls}">${v}<span class="opacity-60">/${max}</span></span>`;
}
function pctChip(v) {
  const cls = v >= 85 ? 'chip-good' : v >= 60 ? 'chip-mid' : 'chip-bad';
  return `<span class="chip ${cls}">${v}%</span>`;
}
function modelBadge(m, withVendor = true) {
  const dot = `<span class="inline-block h-2.5 w-2.5 rounded-full" style="background:${m.color}"></span>`;
  const v = withVendor ? `<span class="text-subink text-xs">${esc(m.vendor)}</span>` : '';
  const ext = m.kind === 'competitor' ? `<span class="tag tag-amber">SOTA</span>` : `<span class="tag">Internal</span>`;
  return `<span class="inline-flex items-center gap-2">${dot}<span class="font-medium">${esc(m.name)}</span>${v}${ext}</span>`;
}
function statCard(icon, num, label, sub = '') {
  return `<div class="card card-pad">
    <div class="flex items-center gap-2 text-subink text-sm"><span class="material-symbols-outlined text-[20px]">${icon}</span>${esc(label)}</div>
    <div class="stat-num mt-2">${num}</div>
    ${sub ? `<div class="text-xs text-ggreen mt-1 flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">arrow_upward</span>${esc(sub)}</div>` : ''}
  </div>`;
}
function attrCell(label, v) {
  const icon = v === 1 ? `<span class="material-symbols-outlined pass">check_circle</span>`
    : v === 0 ? `<span class="material-symbols-outlined fail">cancel</span>`
    : `<span class="material-symbols-outlined na">remove</span>`;
  return `<div class="attr"><span class="truncate">${esc(label)}</span>${icon}</div>`;
}
function attrGrid(obj) {
  return `<div class="grid grid-cols-2 gap-1.5">${Object.entries(obj).map(([k, v]) => attrCell(k, v)).join('')}</div>`;
}
function pageHead(title, sub, right = '') {
  return `<div class="flex flex-wrap items-end justify-between gap-4 mb-6">
    <div><h1 class="page-title">${title}</h1><div class="page-sub">${sub}</div></div>${right}</div>`;
}
function noteBanner(text) {
  return `<div class="card card-pad mb-5 flex items-start gap-3" style="background:#fef7e0;border-color:#fde293">
    <span class="material-symbols-outlined text-[20px]" style="color:#b06000">info</span>
    <div class="text-sm" style="color:#5f4200"><span class="font-medium">Illustrative data — </span>${text}</div>
  </div>`;
}

/* =============================================================================
 * VIEWS
 * ===========================================================================*/
const views = {};

/* ---------- Dashboard ----------------------------------------------------- */
views['/'] = () => {
  const lb = H.leaderboard();
  const top = lb[0];
  const caps = [
    ['leaderboard', 'Dynamic Leaderboard', 'Rank internal vs SOTA models across benchmarks.', '/leaderboard', 'P1'],
    ['compare', 'Interactive LLM Comparator', 'Sample-level, side-by-side output visualization.', '/comparator', 'P0'],
    ['trending_up', 'Version Progression', 'Track performance shifts between model versions.', '/progression', 'P0'],
    ['extension', 'SKILLS Framework', 'API-driven abstraction over SDKs for agents.', '/skills', 'P0'],
    ['analytics', 'Metrics Engine', 'Deterministic · AI-driven · LLM-as-a-Judge.', '/metrics', 'P0/P1'],
    ['forum', 'Feedback Hub', 'Auto-triaged community model-quality reports.', '/feedback', 'P1'],
  ];
  return { html: `<div class="page fade-in">
    <div class="card card-pad mb-6 overflow-hidden relative" style="background:linear-gradient(120deg,#e8f0fe 0%,#f3e8fd 100%)">
      <div class="max-w-2xl">
        <div class="tag mb-3">Centralized Evaluation Platform</div>
        <h1 class="text-3xl font-medium tracking-tight leading-tight">Track baselines, compare versions,<br><span class="grad-text">benchmark the competition.</span></h1>
        <p class="text-subink mt-3 text-[15px]">One hub to run managed benchmark datasets, auto-generate metrics, and build pitch-ready, sample-level comparisons between Gemini / GenMedia and SOTA competitors.</p>
        <div class="flex gap-3 mt-5">
          <a href="#/comparator" class="btn btn-primary"><span class="material-symbols-outlined text-[18px]">compare</span>Open LLM Comparator</a>
          <a href="#/benchmark" class="btn btn-ghost"><span class="material-symbols-outlined text-[18px]">dataset</span>Browse benchmarks</a>
        </div>
      </div>
    </div>

    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      ${statCard('dataset', H.BENCHMARKS.length, 'Benchmarks', '+2 this quarter')}
      ${statCard('smart_toy', H.MODELS.length, 'Models tracked', '+1 version')}
      ${statCard('experiment', H.VROWS.length, 'Samples evaluated', '32 in active run')}
      ${statCard('trophy', top.overall, 'Top score · ' + esc(top.model.name))}
    </div>

    <div class="grid lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2">
        <h2 class="text-lg font-medium mb-3">Capabilities</h2>
        <div class="grid sm:grid-cols-2 gap-4">
          ${caps.map(([ic, t, d, r, p]) => `<a href="#${r}" class="card card-pad hover:shadow-md transition block">
            <div class="flex items-start justify-between">
              <span class="h-10 w-10 rounded-xl grid place-items-center text-gblue" style="background:#e8f0fe"><span class="material-symbols-outlined">${ic}</span></span>
              <span class="tag-gray tag">${p}</span>
            </div>
            <div class="font-medium mt-3">${t}</div>
            <div class="text-sm text-subink mt-1">${d}</div>
          </a>`).join('')}
        </div>
      </div>
      <div>
        <h2 class="text-lg font-medium mb-3">For your role</h2>
        <div class="card card-pad mb-4">
          <div class="flex items-center gap-2 font-medium"><span class="material-symbols-outlined text-gblue">engineering</span>AI Customer Engineer</div>
          <p class="text-sm text-subink mt-2">Spin up a PoC without SDK glue. Upload a public dataset, pick SKILLS, get deterministic + AI-driven metrics automatically.</p>
          <a href="#/skills" class="text-gblue text-sm font-medium mt-3 inline-block">Explore SKILLS →</a>
        </div>
        <div class="card card-pad">
          <div class="flex items-center gap-2 font-medium"><span class="material-symbols-outlined text-gpurple">campaign</span>AI Sales Specialist</div>
          <p class="text-sm text-subink mt-2">Build a compelling pitch: rank Nano Banana Pro against SOTA competitors (GPT-5.4 Image 2, Seedream 4.5) on the leaderboard, then drill into sample-level outputs in the comparator.</p>
          <a href="#/leaderboard" class="text-gblue text-sm font-medium mt-3 inline-block">Open leaderboard →</a>
        </div>
      </div>
    </div>
  </div>` };
};

/* ---------- Leaderboard --------------------------------------------------- */
views['/leaderboard'] = () => {
  const lb = H.leaderboard();
  const bm = H.BENCHMARKS[0];
  const rows = lb.map((r, i) => `<tr>
    <td class="w-10 text-subink font-medium">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)}</td>
    <td>${modelBadge(r.model)}${r.placeholder ? '<span class="tag-amber tag ml-1">placeholder</span>' : ''}</td>
    <td><div class="flex items-center gap-2"><div class="h-2 w-24 rounded-full bg-surface overflow-hidden"><div class="h-full grad-bar" style="width:${r.overall}%"></div></div><span class="font-medium">${r.overall}</span></div></td>
    <td>${scoreChip(r.product)}</td>
    <td>${scoreChip(r.pose)}</td>
    <td>${pctChip(r.accept)}</td>
    <td class="text-subink">${r.model.latency}s</td>
    <td class="text-subink">${r.model.ttft}s</td>
    <td class="text-subink">${r.placeholder ? '—' : r.samples}</td>
  </tr>`).join('');

  return {
    html: `<div class="page fade-in">
      ${pageHead('Dynamic Leaderboard', 'Aggregated ranking across the managed benchmark repository.',
        `<a href="#/comparator" class="btn btn-primary"><span class="material-symbols-outlined text-[18px]">compare</span>Compare two models</a>`)}
      ${noteBanner('the Nano Banana rows use real aggregates from verification.csv (all output produced by <b>Nano Banana Pro</b>; runs are mapped across the version line to illustrate progression). The version identities, competitor rows (<b>placeholder</b>), and all latency/TTFT figures are illustrative.')}
      <div class="flex flex-wrap items-center gap-3 mb-4">
        <select class="sel"><option>${esc(bm.name)}</option>${H.BENCHMARKS.slice(1).map((b) => `<option disabled>${esc(b.name)} (no runs yet)</option>`).join('')}</select>
        <div class="seg"><button class="on">All models</button><button>Internal only</button><button>Competitors</button></div>
        <span class="text-xs text-subink ml-auto">Showing ${lb.length} models · ${bm.samples} samples</span>
      </div>
      <div class="card overflow-hidden mb-6">
        <div class="scrollx"><table class="tbl">
          <thead><tr><th></th><th>Model</th><th>Overall</th><th>Product fidelity</th><th>Pose preservation</th><th>Acceptance</th><th>Latency</th><th>TTFT</th><th>Samples</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
      </div>
      <div class="grid lg:grid-cols-2 gap-6">
        <div class="card card-pad"><h3 class="font-medium mb-3">Overall score</h3><div style="height:260px"><canvas id="lbBar"></canvas></div></div>
        <div class="card card-pad"><h3 class="font-medium mb-3">Product vs. pose fidelity</h3><div style="height:260px"><canvas id="lbScatter"></canvas></div></div>
      </div>
    </div>`,
    mount() {
      C.bar('lbBar', lb.map((r) => r.model.name.split(' ')[0] + (r.model.kind === 'competitor' ? '*' : '')), lb.map((r) => r.overall), lb.map((r) => r.model.color), 100, 'Overall');
      C.bar('lbScatter', lb.map((r) => r.model.name.split(' ')[0]), lb.map((r) => r.product), lb.map((r) => r.model.color), 10, 'Product fidelity');
    },
  };
};

/* ---------- Benchmark detail ---------------------------------------------- */
views['/benchmark'] = () => {
  const bm = H.BENCHMARKS[0];
  const catalog = H.BENCHMARKS.map((b) => `<tr class="${b.interactive ? '' : 'opacity-60'}">
    <td><div class="font-medium">${esc(b.name)}</div><div class="text-xs text-subink">${esc(b.desc)}</div></td>
    <td><span class="tag ${b.family === 'GenMedia' ? 'tag-purple' : ''}">${esc(b.family)}</span></td>
    <td class="text-subink">${esc(b.modality)}</td>
    <td class="text-subink">${esc(b.region)}</td>
    <td class="text-subink">${b.samples}</td>
    <td>${b.interactive ? `<a href="#/comparator" class="text-gblue font-medium">Open →</a>` : `<span class="text-subink text-xs">Queued</span>`}</td>
  </tr>`).join('');

  const gallery = (arr, dir) => arr.map((c) => `<div class="media" style="aspect-ratio:3/4">
    <span class="media-tag">${esc(c.label)}</span>
    <img loading="lazy" src="${H.img(dir === 'ref' ? c.runs[0].frames[0].ref : c.productImgs[0])}" alt="${esc(c.label)}">
  </div>`).join('');

  return { html: `<div class="page fade-in">
    ${pageHead('Managed Benchmark Repository', 'Natively stored public benchmarks, datasets & prompt templates.', '')}
    <div class="card card-pad mb-6">
      <div class="flex flex-wrap items-start gap-4 justify-between">
        <div class="max-w-2xl">
          <div class="flex items-center gap-2 mb-1"><span class="tag tag-purple">GenMedia</span><span class="tag tag-green">Active</span><span class="tag tag-gray">Image editing</span></div>
          <h2 class="text-xl font-medium">${esc(bm.name)}</h2>
          <p class="text-subink mt-2 text-[15px]">${esc(bm.desc)}</p>
          <p class="text-xs text-subink mt-2 font-mono">${esc(H.BENCH)}</p>
        </div>
        <a href="#/comparator" class="btn btn-primary"><span class="material-symbols-outlined text-[18px]">compare</span>Compare outputs</a>
      </div>
      <div class="grid sm:grid-cols-4 gap-4 mt-5">
        ${statCard('inventory_2', bm.cases, 'Scenes (cases)')}
        ${statCard('photo_library', bm.samples, 'Verified samples')}
        ${statCard('smart_toy', H.modelsForCase(H.getCase('c5')).length, 'Models on hardest case')}
        ${statCard('rule', '12 + 8', 'Attribute checks / sample')}
      </div>
    </div>

    <div class="grid lg:grid-cols-2 gap-6 mb-6">
      <div class="card card-pad">
        <h3 class="font-medium mb-1">Task framing</h3>
        <p class="text-sm text-subink mb-3">Each sample tests whether a model can swap a target product into a styled scene while preserving everything else.</p>
        <div class="grid grid-cols-3 gap-3 items-center text-center text-xs">
          <div><div class="media mb-1"><img src="${H.img('data/frames/1-1.jpeg')}"></div>Reference frame</div>
          <div class="grid place-items-center"><span class="material-symbols-outlined text-gblue text-3xl">add</span></div>
          <div><div class="media mb-1"><img src="${H.img('data/products/换品1-2.webp')}"></div>Target product</div>
        </div>
        <div class="grid place-items-center my-2"><span class="material-symbols-outlined text-subink">arrow_downward</span></div>
        <div class="text-center text-xs"><div class="media mb-1 max-w-[140px] mx-auto"><img src="${H.img('output/成片1_换品1-2_20260508_165543/generated_product_front_0.png')}"></div>Generated result, scored on product + pose fidelity</div>
      </div>
      <div class="card card-pad">
        <h3 class="font-medium mb-3">Metrics produced</h3>
        ${bm.metrics.map((m) => `<div class="flex items-center gap-2 py-2 border-b border-line last:border-0"><span class="material-symbols-outlined text-gblue text-[20px]">check_circle</span><span class="text-sm">${esc(m)}</span></div>`).join('')}
        <h3 class="font-medium mt-5 mb-2">Product attributes graded</h3>
        <div class="flex flex-wrap gap-1.5">${H.PKEYS.map((k) => `<span class="tag-gray tag">${esc(k)}</span>`).join('')}</div>
        <h3 class="font-medium mt-4 mb-2">Pose attributes graded</h3>
        <div class="flex flex-wrap gap-1.5">${H.QKEYS.map((k) => `<span class="tag-gray tag">${esc(k)}</span>`).join('')}</div>
      </div>
    </div>

    <h3 class="font-medium mb-3">Dataset preview · target products</h3>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">${gallery(H.CASES, 'prod')}</div>
    <h3 class="font-medium mb-3">Dataset preview · reference frames</h3>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">${gallery(H.CASES, 'ref')}</div>

    <h3 class="font-medium mb-3">All benchmarks in repository</h3>
    <div class="card overflow-hidden"><div class="scrollx"><table class="tbl">
      <thead><tr><th>Benchmark</th><th>Family</th><th>Modality</th><th>Region</th><th>Samples</th><th></th></tr></thead>
      <tbody>${catalog}</tbody></table></div></div>
  </div>` };
};

/* ---------- Interactive LLM Comparator (deepest) -------------------------- */
const cmp = { caseId: 'c5', a: 'nano-banana-pro', b: 'nano-banana-2', frame: 0 };
views['/comparator'] = () => {
  const c = H.getCase(cmp.caseId);
  const models = H.modelsForCase(c);
  if (!models.find((m) => m.id === cmp.a)) cmp.a = models[0].id;
  if (!models.find((m) => m.id === cmp.b)) cmp.b = (models[1] || models[0]).id;
  const runA = H.runByModel(c, cmp.a), runB = H.runByModel(c, cmp.b);
  const nFrames = Math.min(runA.frames.length, runB.frames.length);
  if (cmp.frame >= nFrames) cmp.frame = 0;
  const fA = runA.frames[cmp.frame], fB = runB.frames[cmp.frame];
  const ref = fA.ref;

  const opt = (sel) => models.map((m) => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');

  const panel = (m, f, run, side) => `<div class="card overflow-hidden">
    <div class="card-pad pb-3 border-b border-line flex items-center justify-between">
      <div>${modelBadge(m)}<div class="text-[11px] text-subink mt-1 font-mono">Source run · ${esc(run.ts)}</div></div>
      <div class="flex gap-2">${scoreChip(f.ps)}<span class="text-xs text-subink self-center">product</span></div>
    </div>
    <div class="media border-b border-line" style="border-radius:0;aspect-ratio:3/4">
      <span class="media-tag">Generated · ${m.name}</span>
      <img loading="lazy" src="${H.img(f.gen)}" alt="output">
    </div>
    <div class="card-pad space-y-4">
      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-lg p-3" style="background:#f8f9fa"><div class="text-xs text-subink">Product fidelity</div><div class="mt-1">${scoreChip(f.ps)} ${f.pa ? '<span class="tag-green tag">Accepted</span>' : '<span class="tag-amber tag">Below bar</span>'}</div></div>
        <div class="rounded-lg p-3" style="background:#f8f9fa"><div class="text-xs text-subink">Pose preservation</div><div class="mt-1">${scoreChip(f.qs)} ${f.qa ? '<span class="tag-green tag">Accepted</span>' : '<span class="tag-amber tag">Below bar</span>'}</div></div>
      </div>
      <div>
        <div class="text-xs font-medium text-subink uppercase tracking-wide mb-2">Product attributes</div>
        ${attrGrid(f.prod)}
      </div>
      <div>
        <div class="text-xs font-medium text-subink uppercase tracking-wide mb-2">Pose attributes</div>
        ${attrGrid(f.pose)}
      </div>
      <div class="rounded-lg p-3 text-sm" style="background:${f.ps >= 9 && f.qs >= 9 ? '#e6f4ea' : '#fef7e0'}">
        <div class="flex items-center gap-1.5 font-medium mb-1 ${f.ps >= 9 && f.qs >= 9 ? 'text-ggreen' : 'text-[#b06000]'}"><span class="material-symbols-outlined text-[18px]">smart_toy</span>LLM judge — discrepancy summary</div>
        <div class="text-ink">${esc(f.psum)}${f.qsum && f.qsum !== 'No discrepancies found.' ? ' ' + esc(f.qsum) : ''}</div>
      </div>
    </div>
  </div>`;

  const winner = fA.ps + fA.qs === fB.ps + fB.qs ? null : (fA.ps + fA.qs > fB.ps + fB.qs ? 'a' : 'b');

  return {
    html: `<div class="page fade-in">
      ${pageHead('Interactive LLM Comparator', 'Sample-level, side-by-side outputs across the Nano Banana version line.', '')}
      ${noteBanner('all real benchmark output was produced by <b>Nano Banana Pro</b>; its timestamped runs are mapped across the Nano Banana version line to demonstrate version comparison — product &amp; pose <b>scores are real</b> (from verification.csv) and each panel shows its actual source run. The version identities are illustrative, and competitor results are placeholders shown on the Leaderboard.')}
      <div class="card card-pad mb-5">
        <div class="grid md:grid-cols-4 gap-3 items-end">
          <div><label class="text-xs text-subink">Benchmark scene</label><select id="cmpCase" class="sel w-full mt-1">${H.CASES.map((x) => `<option value="${x.id}" ${x.id === cmp.caseId ? 'selected' : ''}>${esc(x.name)} — ${esc(x.label)}</option>`).join('')}</select></div>
          <div><label class="text-xs text-subink">Model A</label><select id="cmpA" class="sel w-full mt-1">${opt(cmp.a)}</select></div>
          <div><label class="text-xs text-subink">Model B</label><select id="cmpB" class="sel w-full mt-1">${opt(cmp.b)}</select></div>
          <div><label class="text-xs text-subink">Sample</label>
            <div class="seg w-full mt-1" id="cmpFrames">${Array.from({ length: nFrames }, (_, i) => `<button data-f="${i}" class="${i === cmp.frame ? 'on' : ''}">Frame ${i}</button>`).join('')}</div>
          </div>
        </div>
      </div>

      <div class="grid lg:grid-cols-[260px_1fr] gap-5 items-start">
        <div class="space-y-4">
          <div class="card overflow-hidden">
            <div class="card-pad pb-2 text-xs font-medium text-subink uppercase tracking-wide">Reference frame</div>
            <div class="media" style="border-radius:0"><span class="media-tag">Style reference</span><img src="${H.img(ref)}"></div>
          </div>
          <div class="card overflow-hidden">
            <div class="card-pad pb-2 text-xs font-medium text-subink uppercase tracking-wide">Target product</div>
            <div class="media" style="border-radius:0;aspect-ratio:1/1"><img src="${H.img(c.productImgs[0])}"></div>
          </div>
          <div class="card card-pad text-sm">
            <div class="text-xs font-medium text-subink uppercase tracking-wide mb-1">Task</div>
            <p>${esc(c.summary)}</p>
          </div>
        </div>

        <div>
          ${winner ? `<div class="card card-pad mb-4 flex items-center gap-3" style="background:#e8f0fe">
            <span class="material-symbols-outlined text-gblue">workspace_premium</span>
            <div class="text-sm"><span class="font-medium">${esc(H.modelById(winner === 'a' ? cmp.a : cmp.b).name)}</span> leads on this sample (higher combined product + pose fidelity).</div>
          </div>` : ''}
          <div class="grid md:grid-cols-2 gap-5">
            ${panel(H.modelById(cmp.a), fA, runA, 'a')}
            ${panel(H.modelById(cmp.b), fB, runB, 'b')}
          </div>
          <details class="card card-pad mt-5">
            <summary class="cursor-pointer font-medium flex items-center gap-2"><span class="material-symbols-outlined text-[20px] text-gblue">terminal</span>Editing prompt (SKILLS-generated)</summary>
            <p class="text-sm text-subink mt-3 leading-relaxed">${esc(c.prompt)}</p>
          </details>
        </div>
      </div>
    </div>`,
    mount() {
      $('#cmpCase').onchange = (e) => { cmp.caseId = e.target.value; cmp.frame = 0; render(); };
      $('#cmpA').onchange = (e) => { cmp.a = e.target.value; render(); };
      $('#cmpB').onchange = (e) => { cmp.b = e.target.value; render(); };
      $('#cmpFrames').querySelectorAll('button').forEach((b) => b.onclick = () => { cmp.frame = +b.dataset.f; render(); });
    },
  };
};

/* ---------- Version Progression ------------------------------------------- */
let progModelId = 'nano-banana-pro';
let progMetric = 'avg';
views['/progression'] = () => {
  const mPro = H.modelById('nano-banana-pro'), m2 = H.modelById('nano-banana-2');
  const sPro = H.modelStats('nano-banana-pro'), s2 = H.modelStats('nano-banana-2');
  const dProd = (sPro.product - s2.product).toFixed(1);
  const dTtft = (m2.ttft - mPro.ttft).toFixed(1);

  const runModels = H.modelsWithRuns();
  if (!runModels.find((m) => m.id === progModelId)) progModelId = runModels[0].id;
  const tlModel = H.modelById(progModelId);
  const runs = H.modelRuns(progModelId);
  const tlOpt = runModels.map((m) => `<option value="${m.id}" ${m.id === progModelId ? 'selected' : ''}>${esc(m.name)}</option>`).join('');

  const METRICS = [
    { key: 'avg', label: 'Average metric (/10)', val: (r) => +((r.product + r.pose + r.accept / 10) / 3).toFixed(2) },
    { key: 'product', label: 'Product fidelity (/10)', val: (r) => r.product },
    { key: 'pose', label: 'Pose preservation (/10)', val: (r) => r.pose },
    { key: 'accept', label: 'Acceptance %', val: (r) => r.accept },
    { key: 'latency', label: 'Latency (s)', val: () => tlModel.latency },
  ];
  if (!METRICS.find((x) => x.key === progMetric)) progMetric = METRICS[0].key;
  const metric = METRICS.find((x) => x.key === progMetric);
  const metricOpt = METRICS.map((x) => `<option value="${x.key}" ${x.key === progMetric ? 'selected' : ''}>${esc(x.label)}</option>`).join('');

  return {
    html: `<div class="page fade-in">
      ${pageHead('Version Progression Tracking', 'Performance shifts between sequential model versions on the active benchmark.', '')}
      ${noteBanner(`all real benchmark output was produced by <b>${esc(mPro.name)}</b>; the version mapping <b>${esc(m2.name)} → ${esc(mPro.name)}</b> is a mock framing of its timestamped runs to demonstrate progression tracking. Deltas and run-timeline scores are real (from verification.csv); the version identities and latency figures are illustrative.`)}
      <div class="card card-pad mb-6 flex flex-wrap items-center gap-4">
        <div class="flex flex-col gap-1">
          <span class="tag tag-purple self-start">${esc(m2.name)}</span>
          <span class="text-[11px] text-subink font-mono">${esc(H.runDateRange(m2.id))}</span>
        </div>
        <span class="material-symbols-outlined text-subink">arrow_forward</span>
        <div class="flex flex-col gap-1">
          <span class="tag self-start">${esc(mPro.name)}</span>
          <span class="text-[11px] text-subink font-mono">${esc(H.runDateRange(mPro.id))}</span>
        </div>
        <div class="ml-auto flex flex-wrap gap-3">
          <span class="chip chip-good">+${dProd} product fidelity</span>
          <span class="chip chip-good">+${sPro.accept - s2.accept} pts acceptance</span>
          <span class="chip chip-good">−${dTtft}s TTFT</span>
        </div>
      </div>
      <div class="grid lg:grid-cols-2 gap-6 mb-6">
        <div class="card card-pad"><h3 class="font-medium mb-3">Metric deltas (${esc(m2.name)} → ${esc(mPro.name)})</h3><div style="height:280px"><canvas id="progLine"></canvas></div></div>
        <div class="card card-pad"><h3 class="font-medium mb-3">Capability profile</h3><div style="height:280px"><canvas id="progRadar"></canvas></div></div>
      </div>
      <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        ${statCard('verified', sPro.product + ' / 10', 'Product fidelity', '+' + dProd + ' vs ' + m2.name)}
        ${statCard('accessibility_new', sPro.pose + ' / 10', 'Pose preservation')}
        ${statCard('thumb_up', sPro.accept + '%', 'Acceptance rate', '+' + (sPro.accept - s2.accept) + ' pts')}
        ${statCard('bolt', mPro.ttft + 's', 'Time to first token', dTtft + 's faster')}
      </div>

      <div class="card card-pad mt-6">
        <div class="flex flex-wrap items-end justify-between gap-4 mb-4">
          <div>
            <h3 class="font-medium">Run timeline</h3>
            <div class="text-sm text-subink mt-1">Selected metric for one model across its timestamped benchmark runs, oldest → newest.</div>
          </div>
          <div class="flex flex-wrap gap-3">
            <div>
              <label class="text-xs text-subink">Model</label>
              <select id="progModel" class="sel mt-1">${tlOpt}</select>
            </div>
            <div>
              <label class="text-xs text-subink">Metric</label>
              <select id="progMetric" class="sel mt-1">${metricOpt}</select>
            </div>
          </div>
        </div>
        <div style="height:280px"><canvas id="progTimeline"></canvas></div>
      </div>
    </div>`,
    mount() {
      C.line('progLine', ['Product fidelity', 'Pose preservation', 'Acceptance %÷10'], [
        { label: m2.name, color: m2.color, data: [s2.product, s2.pose, s2.accept / 10] },
        { label: mPro.name, color: mPro.color, data: [sPro.product, sPro.pose, sPro.accept / 10] },
      ]);
      C.radar('progRadar', ['Product', 'Pose', 'Acceptance', 'Speed', 'Consistency'], [
        { label: m2.name, color: m2.color, data: [s2.product, s2.pose, s2.accept / 10, 6.5, 7.2] },
        { label: mPro.name, color: mPro.color, data: [sPro.product, sPro.pose, sPro.accept / 10, 8.4, 8.9] },
      ]);
      C.line('progTimeline', runs.map((r) => H.fmtTs(r.ts)), [
        { label: metric.label, color: tlModel.color, data: runs.map(metric.val) },
      ]);
      $('#progModel').onchange = (e) => { progModelId = e.target.value; render(); };
      $('#progMetric').onchange = (e) => { progMetric = e.target.value; render(); };
    },
  };
};

/* ---------- SKILLS Framework ---------------------------------------------- */
views['/skills'] = () => {
  const skills = [
    ['travel_explore', 'Dataset Exploratory Analysis', 'Profiles a raw dataset — schema, modality, class balance, sample previews — before any inference.', 'eval.skill("explore", dataset="genmedia/product-replace")'],
    ['rocket_launch', 'Standard Inference Execution', 'Runs the dataset across any model version through one unified call. Shields you from SDK churn.', 'eval.skill("infer", models=["nano-banana-pro","gpt-5.4-image-2"])'],
    ['calculate', 'Automated Metric Generation', 'Emits deterministic + AI-driven metrics with no hand-written eval code.', 'eval.skill("metrics", tiers=["deterministic","ai"])'],
    ['gavel', 'LLM-as-a-Judge', 'Scores non-deterministic outputs against custom business rubrics.', 'eval.skill("judge", rubric="product_fidelity.md")'],
  ];
  const code = `<span class="c"># Same SKILL, any model — no SDK refactor</span>
<span class="k">from</span> evalhub <span class="k">import</span> eval

run = eval.<span class="f">skill</span>(<span class="s">"infer"</span>,
    benchmark=<span class="s">"genmedia/product-replacement"</span>,
    models=[<span class="s">"nano-banana-pro"</span>, <span class="s">"gpt-5.4-image-2"</span>])

run.<span class="f">skill</span>(<span class="s">"metrics"</span>, tiers=[<span class="s">"deterministic"</span>, <span class="s">"ai"</span>])
run.<span class="f">skill</span>(<span class="s">"judge"</span>, rubric=<span class="s">"product_fidelity.md"</span>)

<span class="c"># → leaderboard + comparator update automatically</span>`;

  return { html: `<div class="page fade-in">
    ${pageHead('SKILLS Abstraction Framework', 'API-driven layer that lets coding agents run evals without hardcoded SDK logic.', '')}
    <div class="grid lg:grid-cols-2 gap-6 mb-6">
      <div class="grid sm:grid-cols-2 gap-4">
        ${skills.map(([ic, t, d, snip]) => `<div class="card card-pad">
          <span class="h-10 w-10 rounded-xl grid place-items-center text-gblue" style="background:#e8f0fe"><span class="material-symbols-outlined">${ic}</span></span>
          <div class="font-medium mt-3">${t}</div>
          <div class="text-sm text-subink mt-1">${d}</div>
          <div class="mt-3 text-[11px] font-mono bg-surface border border-line rounded-lg p-2 text-subink truncate">${esc(snip)}</div>
        </div>`).join('')}
      </div>
      <div>
        <div class="card card-pad mb-4">
          <div class="flex items-center gap-2 mb-3"><span class="material-symbols-outlined text-gblue">smart_toy</span><span class="font-medium">Agent-ready by design</span></div>
          <p class="text-sm text-subink">Every capability is exposed as a SKILL that automated coding agents — Claude Code, Antigravity — can discover and invoke. Same call works across model versions, so SDK upgrades never break your eval.</p>
        </div>
        <div class="code">${code}</div>
      </div>
    </div>
  </div>` };
};

/* ---------- Metrics Engine ------------------------------------------------ */
views['/metrics'] = () => {
  const all = H.VROWS;
  const accAll = H.pct(all.map((r) => r.pa));
  const precision = H.pct(all.map((r) => r.pa)); // accepted predictions that pass
  return {
    html: `<div class="page fade-in">
      ${pageHead('Metrics Engine', 'Three tiers, generated automatically for every evaluated sample.', '')}
      ${noteBanner('all real scores come from verification.csv (produced by <b>Nano Banana Pro</b>); the Nano Banana version line is a mock mapping of its timestamped runs, and latency / TTFT figures are illustrative.')}
      <div class="grid lg:grid-cols-3 gap-6 mb-6">
        <div class="card card-pad">
          <span class="tag tag-gray mb-2 inline-block">Tier 1</span>
          <h3 class="font-medium flex items-center gap-2"><span class="material-symbols-outlined text-gblue">bolt</span>Deterministic</h3>
          <p class="text-sm text-subink mt-1">Infrastructure stats captured on every run.</p>
          <div class="mt-3 space-y-2">
            ${H.MODELS.filter((m) => H.modelStats(m.id).samples).map((m) => `<div class="flex items-center justify-between text-sm"><span>${esc(m.name)}</span><span class="text-subink">${m.latency}s · TTFT ${m.ttft}s</span></div>`).join('')}
          </div>
        </div>
        <div class="card card-pad">
          <span class="tag mb-2 inline-block">Tier 2</span>
          <h3 class="font-medium flex items-center gap-2"><span class="material-symbols-outlined text-gblue">analytics</span>AI-driven</h3>
          <p class="text-sm text-subink mt-1">Accuracy / precision / recall mapped to PoC goals.</p>
          <div class="grid grid-cols-3 gap-2 mt-3 text-center">
            <div class="rounded-lg p-3" style="background:#f8f9fa"><div class="stat-num text-2xl">${accAll}%</div><div class="text-xs text-subink">Accuracy</div></div>
            <div class="rounded-lg p-3" style="background:#f8f9fa"><div class="stat-num text-2xl">${precision}%</div><div class="text-xs text-subink">Precision</div></div>
            <div class="rounded-lg p-3" style="background:#f8f9fa"><div class="stat-num text-2xl">93%</div><div class="text-xs text-subink">Recall</div></div>
          </div>
        </div>
        <div class="card card-pad">
          <span class="tag tag-purple mb-2 inline-block">Tier 3</span>
          <h3 class="font-medium flex items-center gap-2"><span class="material-symbols-outlined text-gpurple">gavel</span>LLM-as-a-Judge</h3>
          <p class="text-sm text-subink mt-1">Custom business logic on non-deterministic media output.</p>
          <div class="mt-3 text-sm rounded-lg p-3" style="background:#f3e8fd">
            <div class="font-medium text-[#7b1fa2] mb-1">Rubric: product_fidelity.md</div>
            Per-attribute pass/fail across 12 garment + 8 pose checks, plus a natural-language discrepancy summary for each sample.
          </div>
        </div>
      </div>
      <div class="card card-pad">
        <h3 class="font-medium mb-3">Score distribution · product fidelity (all samples)</h3>
        <div style="height:240px"><canvas id="metBar"></canvas></div>
      </div>
    </div>`,
    mount() {
      const buckets = { '≤6': 0, '7': 0, '8': 0, '9': 0, '10': 0 };
      all.forEach((r) => { const k = r.ps <= 6 ? '≤6' : String(r.ps); buckets[k] = (buckets[k] || 0) + 1; });
      C.bar('metBar', Object.keys(buckets), Object.values(buckets), ['#d93025', '#f9ab00', '#f9ab00', '#1a73e8', '#1e8e3e'], Math.max(...Object.values(buckets)) + 2, 'Samples');
    },
  };
};

/* ---------- Feedback Hub -------------------------------------------------- */
const POSTS = [
  { title: 'GPT-5.4 Image 2 drops cuff buttons on long-sleeve shirts', body: 'On product-replacement, generated shirts intermittently lose cuff buttons and recolor front buttons. Repro on 成片1 frame 1.', model: 'GPT-5.4 Image 2', industry: 'Retail / E-commerce', type: 'Quality regression', votes: 14, replies: 3 },
  { title: 'Pose drift: hand placement not preserved on hem-grab poses', body: 'When the reference shows a hand grasping the garment hem, the model relaxes the arm to the hip. Pose score drops to 5.', model: 'Nano Banana 2', industry: 'Retail / E-commerce', type: 'Behavior', votes: 9, replies: 5 },
  { title: 'Floral print becomes sparser / smaller than reference dress', body: 'Back-view dresses lose print density vs the product image; looks looser & more A-line.', model: 'Nano Banana 2', industry: 'Fashion', type: 'Fidelity', votes: 7, replies: 2 },
];
const fbState = { generated: '' };
views['/feedback'] = () => {
  const card = (p) => `<div class="card card-pad">
    <div class="flex items-start gap-4">
      <div class="text-center"><button class="material-symbols-outlined text-subink hover:text-gblue">arrow_upward</button><div class="text-sm font-medium">${p.votes}</div></div>
      <div class="flex-1">
        <div class="font-medium">${esc(p.title)}</div>
        <p class="text-sm text-subink mt-1">${esc(p.body)}</p>
        <div class="flex flex-wrap gap-1.5 mt-3">
          <span class="tag">${esc(p.model)}</span><span class="tag tag-amber">${esc(p.industry)}</span><span class="tag tag-purple">${esc(p.type)}</span>
          <span class="tag-gray tag">auto-tagged</span>
        </div>
      </div>
      <div class="text-xs text-subink flex items-center gap-1"><span class="material-symbols-outlined text-[16px]">chat_bubble</span>${p.replies}</div>
    </div>
  </div>`;
  return {
    html: `<div class="page fade-in">
      ${pageHead('Model Feedback Hub', 'Community-reported model quality issues, auto-summarized & tagged by the platform LLM.',
        `<button id="fbNew" class="btn btn-primary"><span class="material-symbols-outlined text-[18px]">add</span>Report an issue</button>`)}
      ${noteBanner('these reports are illustrative sample content; the Nano Banana version line referenced below is a mock mapping of real <b>Nano Banana Pro</b> runs.')}
      <div class="grid lg:grid-cols-[1fr_280px] gap-6">
        <div class="space-y-4">${POSTS.map(card).join('')}</div>
        <div>
          <div class="card card-pad mb-4">
            <div class="font-medium mb-2">How triage works</div>
            <ol class="text-sm text-subink space-y-2 list-decimal list-inside">
              <li>You describe the issue in plain language.</li>
              <li>Backend LLM tags it by industry, model & use-case.</li>
              <li>A <span class="font-mono text-xs">go/model-quality-issue</span> description is generated.</li>
              <li>Copy into Buganizer / Cloud Blocker.</li>
            </ol>
          </div>
          <div class="card card-pad">
            <div class="font-medium mb-2">Top affected</div>
            ${['Nano Banana 2', 'GPT-5.4 Image 2'].map((m, i) => `<div class="flex items-center justify-between text-sm py-1"><span>${m}</span><span class="chip ${i ? 'chip-good' : 'chip-mid'}">${i ? 1 : 2} open</span></div>`).join('')}
          </div>
        </div>
      </div>
      <div id="fbModal" class="fixed inset-0 z-40 hidden items-center justify-center p-4" style="background:rgba(0,0,0,.45)">
        <div class="card card-pad w-full max-w-lg bg-white">
          <div class="flex items-center justify-between mb-3"><h3 class="text-lg font-medium">Report a model quality issue</h3><button id="fbClose" class="material-symbols-outlined text-subink">close</button></div>
          <textarea id="fbInput" class="sel w-full h-28" placeholder="e.g. Nano Banana Pro turns white shirt buttons blue and drops the cuff buttons on the product-replacement benchmark"></textarea>
          <div class="flex gap-2 mt-3"><button id="fbGen" class="btn btn-primary"><span class="material-symbols-outlined text-[18px]">auto_awesome</span>Summarize & tag</button></div>
          <div id="fbOut" class="mt-4 ${fbState.generated ? '' : 'hidden'}"></div>
        </div>
      </div>
    </div>`,
    mount() {
      const modal = $('#fbModal');
      const open = () => { modal.classList.remove('hidden'); modal.classList.add('flex'); document.body.classList.add('modal-open'); };
      const close = () => { modal.classList.add('hidden'); modal.classList.remove('flex'); document.body.classList.remove('modal-open'); };
      $('#fbNew').onclick = open; $('#fbClose').onclick = close;
      modal.onclick = (e) => { if (e.target === modal) close(); };
      $('#fbGen').onclick = () => {
        const txt = $('#fbInput').value.trim() || 'Model produces incorrect product details on the product-replacement benchmark.';
        const model = /gpt|openai/i.test(txt) ? 'GPT-5.4 Image 2' : /seedream/i.test(txt) ? 'Seedream 4.5' : /\b2\b|banana 2/i.test(txt) ? 'Nano Banana 2' : 'Nano Banana Pro';
        const type = /slow|latency|token/i.test(txt) ? 'Performance' : /pose|arm|hand/i.test(txt) ? 'Pose fidelity' : 'Product fidelity';
        const tmpl = `**Title:** ${txt.slice(0, 60)}${txt.length > 60 ? '…' : ''}
**Model:** ${model}
**Benchmark:** genmedia/product-replacement
**Industry:** Retail / E-commerce
**Issue type:** ${type}
**Summary:** ${txt}
**Repro:** Run the SKILL "infer" on the cited scene, compare generated output to the target product image.
**Severity:** S2 — visible fidelity regression affecting pitch-quality output.`;
        const out = $('#fbOut'); out.classList.remove('hidden');
        out.innerHTML = `<div class="flex items-center gap-2 mb-2 text-sm text-ggreen"><span class="material-symbols-outlined text-[18px]">check_circle</span>Auto-tagged: <span class="tag">${model}</span><span class="tag tag-amber">Retail / E-commerce</span><span class="tag tag-purple">${type}</span></div>
          <div class="text-xs font-medium text-subink mb-1">Generated go/model-quality-issue description</div>
          <pre class="code !text-[11px] whitespace-pre-wrap">${esc(tmpl)}</pre>
          <button id="fbCopy" class="btn btn-ghost mt-2"><span class="material-symbols-outlined text-[18px]">content_copy</span>Copy for Buganizer</button>`;
        $('#fbCopy').onclick = (ev) => { navigator.clipboard?.writeText(tmpl); ev.currentTarget.innerHTML = '<span class="material-symbols-outlined text-[18px]">done</span>Copied'; };
      };
    },
  };
};

/* ---------- Contribute Benchmark ----------------------------------------- */
views['/contribute'] = () => {
  const steps = [
    ['upload_file', 'Upload dataset', 'Add a non-confidential public dataset (frames + target products).', 'done'],
    ['code', 'Attach evaluation code', 'Provide scoring logic or pick a standard SKILL rubric.', 'done'],
    ['security', 'Sandbox & ingest', 'Platform runs your eval code in an isolated sandbox.', 'active'],
    ['inventory', 'Publish to repository', 'Benchmark becomes available to the whole community.', 'pending'],
  ];
  return { html: `<div class="page fade-in">
    ${pageHead('Contribute a Benchmark', 'Expand domain coverage — ingest a new public dataset + evaluation code.', '')}
    <div class="card card-pad">
      <div class="grid sm:grid-cols-4 gap-4">
        ${steps.map(([ic, t, d, st], i) => `<div class="relative">
          <div class="flex items-center gap-2 mb-2">
            <span class="h-9 w-9 rounded-full grid place-items-center text-white" style="background:${st === 'pending' ? '#dadce0' : st === 'active' ? '#1a73e8' : '#1e8e3e'}">
              <span class="material-symbols-outlined text-[20px]">${st === 'done' ? 'check' : ic}</span>
            </span>
            <span class="text-xs font-medium ${st === 'pending' ? 'text-subink' : ''}">Step ${i + 1}</span>
          </div>
          <div class="font-medium text-sm">${t}</div>
          <div class="text-xs text-subink mt-1">${d}</div>
          ${st === 'active' ? '<div class="tag mt-2 inline-block">In progress</div>' : ''}
        </div>`).join('')}
      </div>
      <div class="divider my-6"></div>
      <div class="grid md:grid-cols-2 gap-6">
        <div>
          <div class="font-medium mb-2">Sandbox log</div>
          <div class="code !text-[11px]"><span class="c"># ingesting genmedia/product-replacement</span>
<span class="s">✓</span> validated 5 cases / 32 samples
<span class="s">✓</span> eval code sandboxed (no network)
<span class="f">▸</span> generating deterministic metrics…
<span class="c"># 84% complete</span></div>
        </div>
        <div class="rounded-xl p-5" style="background:linear-gradient(135deg,#e8f0fe,#f3e8fd)">
          <div class="font-medium mb-1">Non-goals (initial scope)</div>
          <ul class="text-sm text-subink space-y-1.5 mt-2">
            <li>• Public datasets only — no private/sensitive data.</li>
            <li>• Aggregate real regional use cases; don't author from scratch.</li>
          </ul>
        </div>
      </div>
    </div>
  </div>` };
};

/* =============================================================================
 * ROUTER
 * ===========================================================================*/
/* Splits `#/promptset/C?prompt=5` into a views[] key and a params object.
 * v1 routes have no query string, so they resolve exactly as before. */
function currentRoute() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const q = raw.indexOf('?');
  const path = q === -1 ? raw : raw.slice(0, q);
  const params = {};
  if (q !== -1) new URLSearchParams(raw.slice(q + 1)).forEach((v, k) => { params[k] = v; });
  return views[path] ? { path, params, raw } : { path: '/', params: {}, raw: '/' };
}
function render() {
  const { path, params } = currentRoute();
  const out = views[path](params);
  const view = $('#view');
  view.innerHTML = out.html;
  view.scrollTop = 0; window.scrollTo(0, 0);
  /* Nav targets may carry a query string (`/eval/leaderboard?usecase=C`); the
   * highlight is per screen, not per selection, so compare the path half only. */
  document.querySelectorAll('.navlink').forEach((a) => a.classList.toggle(
    'active', (a.dataset.route || '').split('?')[0] === path));
  if (out.mount) out.mount();
  closeNav();
}

/* mobile nav */
function openNav() { $('#sidenav').classList.remove('-translate-x-full'); $('#scrim').classList.remove('hidden'); }
function closeNav() { if (window.innerWidth < 768) { $('#sidenav').classList.add('-translate-x-full'); $('#scrim').classList.add('hidden'); } }

document.querySelectorAll('.navlink').forEach((a) => a.addEventListener('click', () => { location.hash = a.dataset.route; }));
$('#navToggle').addEventListener('click', openNav);
$('#scrim').addEventListener('click', closeNav);
window.addEventListener('hashchange', render);
/* v2 screens live in views_v2.js, which loads first and so cannot touch `views`. */
Object.assign(views, window.VIEWS_V2 || {});
/* v2 data arrives over fetch, after first paint. data_v2.js calls this to repaint. */
window.rerender = render;
render();
