/* =============================================================================
 * Model Eval Hub v2 — video eval screens
 *
 *   /eval/leaderboard?usecase=C   leaderboard + use-case dashboard (merged)
 *   /promptset/C                  prompt-set drill-down
 *   /promptset/C?prompt=N         one request, full evidence
 *   /usecase/video-restyle        legacy redirect -> /eval/leaderboard?usecase=C
 *
 * Registered on window.VIEWS_V2; app.js merges it into the router's `views` map
 * (this file loads first, so it cannot touch `views` directly). Shared helpers
 * — esc, statCard, pageHead, scoreChip — come from app.js and are only referenced
 * inside function bodies, i.e. after app.js has run.
 *
 * The selected use case lives in the URL, never in module state: every view is
 * deep-linkable and the back button steps through selections.
 * ===========================================================================*/
(function () {
  const V = {};
  const H2 = window.HUB2;

  /* Cluster ids from RERUN_PLAYBOOK.md §1.1. Routes must exist before the eval
   * payload lands, so this list cannot be derived from the data; a cluster listed
   * here but absent from the build renders an explicit "not in this build" panel
   * rather than falling through to the dashboard. */
  const CLUSTERS = ['A', 'B', 'C', 'E'];

  /* Below this many clips a pass rate is an anecdote, not a ranking. Rows under it
   * keep their number but lose the medal and the green chip. */
  const LOW_N = 5;

  /* ---------- small formatters -------------------------------------------- */
  const pct = (v) => (v == null
    ? '<span class="chip chip-neutral">—</span>'
    : `<span class="chip ${v >= 85 ? 'chip-good' : v >= 60 ? 'chip-mid' : 'chip-bad'}">${v}%</span>`);
  const pctFlat = (v) => (v == null
    ? '<span class="chip chip-neutral">—</span>'
    : `<span class="chip chip-neutral">${v}%</span>`);
  const num = (v, suffix = '') => (v == null ? '—' : `${v}${suffix}`);
  const secs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)}s`);

  const VERDICT = {
    pass: ['chip-good', 'check_circle', 'Pass'],
    fail: ['chip-bad', 'cancel', 'Fail'],
    unclear: ['chip-mid', 'help', 'Unclear'],
    unverifiable: ['chip-neutral', 'block', 'Not checkable'],
  };
  function verdictChip(v) {
    const [cls, icon, label] = VERDICT[v] || VERDICT.unverifiable;
    return `<span class="chip ${cls}"><span class="material-symbols-outlined text-[14px]">${icon}</span>${label}</span>`;
  }

  const CRIT_COLOR = { physical_plausibility: '#1a73e8', human_realism: '#9334e6', video_quality: '#1e8e3e' };

  /* "5 jobs" and "5 runs" are not the same claim: in cluster C job 1193a29d carries
   * a single orphan row, so only 4 jobs are full passes over the 9 prompts. The
   * detail screen says "4 submissions" per request, and these strings must agree. */
  function runSummary(uc) {
    const jobs = uc.jobs, n = uc.dataset.uniq_prompts;
    const full = jobs.filter((j) => j.rows === n).length;
    const partial = jobs.length - full;
    return partial
      ? `run ${full} times, plus ${partial} partial job${partial > 1 ? 's' : ''}`
      : `run ${full} times`;
  }

  /* A panel for facts about the data itself. Deliberately blue, not the amber
   * noteBanner: amber means "we made this up", this means "this is measured and
   * it is the finding". Conflating the two is how a caveat becomes wallpaper. */
  /* A stat card that lives *inside* another card, so the aggregate reads as one
   * block rather than four floating tiles above a table. app.js's statCard() is
   * not reused: its `sub` slot renders green with an up-arrow, which would read as
   * "improving" on captions that are often the opposite. */
  function tile(icon, value, label, sub = '', tone = '') {
    return `<div class="bg-white px-5 py-4">
      <div class="flex items-center gap-2 text-subink text-xs">
        <span class="material-symbols-outlined text-[18px]">${icon}</span>${esc(label)}</div>
      <div class="stat-num mt-1.5">${value}</div>
      ${sub ? `<div class="text-xs mt-1.5 leading-snug"
        style="color:${tone === 'warn' ? '#b06000' : '#5f6368'}">${sub}</div>` : ''}
    </div>`;
  }

  /* Full-bleed note bar attached to the card it qualifies. Same palette as the
   * free-standing banners — amber invented / blue measured — but it cannot drift
   * away from its table as sections get reordered. */
  function strip(tone, icon, html) {
    const c = tone === 'warn'
      ? { bg: '#fef7e0', bd: '#fde293', fg: '#5f4200', ic: '#b06000' }
      : { bg: '#e8f0fe', bd: '#c6dafc', fg: '#174ea6', ic: '#174ea6' };
    return `<div class="flex items-start gap-2 px-5 py-3 text-xs leading-relaxed"
      style="background:${c.bg};border-top:1px solid ${c.bd};color:${c.fg}">
      <span class="material-symbols-outlined text-[16px]" style="color:${c.ic}">${icon}</span>
      <div>${html}</div></div>`;
  }

  function dataPanel(title, body) {
    return `<div class="card card-pad mb-5" style="background:#e8f0fe;border-color:#c6dafc">
      <div class="flex items-start gap-3">
        <span class="material-symbols-outlined text-[20px]" style="color:#174ea6">policy</span>
        <div class="text-sm" style="color:#174ea6">
          <div class="font-medium mb-1">${title}</div>${body}
        </div>
      </div></div>`;
  }

  /* ---------- gate: the payload arrives after first paint ------------------ */
  function gate() {
    if (H2.state === 'ready') return null;
    if (H2.state === 'loading') {
      return { html: `<div class="page fade-in">${pageHead('Video eval', 'Loading judged results…')}
        <div class="card card-pad text-subink text-sm">Fetching <span class="font-mono">assets/data/eval_v2.json</span>…</div></div>` };
    }
    return { html: `<div class="page fade-in">${pageHead('Video eval', 'Eval data unavailable')}
      <div class="card card-pad" style="background:#fce8e6;border-color:#f6aea9">
        <div class="font-medium mb-1" style="color:#c5221f">Could not load eval data</div>
        <div class="text-sm" style="color:#5f4200">${esc(H2.error || 'unknown error')}</div>
      </div></div>` };
  }

  /* ---------- use-case switcher -------------------------------------------- */
  /* Writes location.hash rather than repainting in place, so the selection is in
   * the URL and survives a reload, a share and the back button. */
  function ucSelect(current) {
    const opts = H2.useCases().map((u) => {
      const n = u.dataset.clips_judged;
      const tail = u.measurable ? `${n} clip${n === 1 ? '' : 's'} judged` : 'not measurable';
      return `<option value="${esc(u.cluster)}"${u.cluster === current.cluster ? ' selected' : ''}
        >${esc(u.label)} — ${tail}</option>`;
    }).join('');
    return `<select id="v2UcSel" class="sel" aria-label="Use case">${opts}</select>`;
  }
  function wireUcSelect() {
    const sel = document.getElementById('v2UcSel');
    if (sel) sel.addEventListener('change', () => {
      location.hash = `/eval/leaderboard?usecase=${sel.value}`;
    });
  }

  /* ---------- coverage narrative ------------------------------------------- */
  /* The blocked-item story differs per use case and the difference is the point:
   * C's prompts reference source video that was never attached, A's and B's are
   * text-only so nothing can be blocked. Hardcoding either reading would turn the
   * coverage metric into decoration. */
  function coverageNote(uc) {
    const s = uc.summary;
    const dead = uc.categories.filter((c) => c.total && c.n === 0);

    if (!s.items_blocked) {
      const other = H2.useCases().find((u) => u.measurable && u.summary.items_blocked);
      const contrast = other ? `<div class="mt-2">Compare <b>${esc(other.label)}</b>, where
        ${other.summary.items_blocked} of ${other.summary.items_total} items
        (<b>${(100 - other.summary.coverage).toFixed(1)}%</b>) are blocked. Coverage is a
        property of what the request carried, not a constant.</div>` : '';
      return `All ${s.items_total} generated rubric items were checkable from the clip alone
        (<b>100% coverage</b>). Every prompt judged in this use case is text-only — no reference
        image and no source video — so no requirement can depend on media the request never sent.
        ${contrast}`;
    }

    const deadNote = dead.length ? `<div class="mt-2">The
      <b>${dead.map((c) => esc(c.category)).join('</b>, <b>')}</b>
      categor${dead.length > 1 ? 'ies are' : 'y is'} entirely unmeasurable here: all
      ${dead.reduce((a, c) => a + c.total, 0)} of ${dead.length > 1 ? 'their' : 'its'} items are
      blocked.</div>` : '';

    return `${s.items_blocked} of ${s.items_total} generated rubric items
      (<b>${(100 - s.coverage).toFixed(1)}%</b>) could not be judged, because they depend on
      reference images or source video that the API request never carried. Those items are
      excluded from the pass rate above rather than counted as failures — a model cannot fail
      an instruction whose input it never received.${deadNote}
      <div class="mt-2 text-xs">Source: <span class="font-mono">RERUN_PLAYBOOK.md §1.3(b)</span>.</div>`;
  }

  /* What fraction of the cluster is actually behind these numbers. For A that is
   * 1 prompt of 104, which no reader should have to infer from the `n` column. */
  function samplingNote(uc) {
    const d = uc.dataset;
    if (d.clips_judged >= d.uniq_prompts) return '';
    return dataPanel(
      `${d.clips_judged} of ${d.uniq_prompts} prompts in this cluster have retrievable output`,
      `The remaining ${d.uniq_prompts - d.clips_judged} produced either an error or a
       <span class="font-mono">gs://</span> URI on a bucket this account cannot read
       (${d.unretrievable} outputs in total). Every number on this page stands on
       <b>${d.clips_judged} clip${d.clips_judged === 1 ? '' : 's'}</b>
       ${d.clips_judged < LOW_N ? '— too few to rank against anything' : ''}.`);
  }

  /* =========================================================================
   * SCREEN 1 — v2 leaderboard (also the use-case dashboard)
   * =======================================================================*/
  function unmeasurableBoard(uc) {
    const d = uc.dataset;
    return {
      html: `<div class="page fade-in">
      ${pageHead('Video eval leaderboard', esc(uc.description),
        `<div class="flex flex-wrap items-center gap-2 basis-full">${ucSelect(uc)}</div>`)}

      ${dataPanel('Nothing in this use case could be judged',
        `${esc(uc.blocked_reason || '')}
         <div class="mt-2">No pass rate, coverage figure or criteria score is shown below,
         because none was computed. A <b>0%</b> here would read as "the model failed" when the
         truth is that no output was ever seen.</div>
         <div class="mt-2 text-xs">Source: <span class="font-mono">${esc(uc.source || '')}</span></div>`)}

      <div class="card mb-6">
        <div class="card-pad pb-0">
          <div class="font-medium">What the archive records for cluster ${esc(uc.cluster)}</div>
          <div class="text-xs text-subink mt-1">Dataset facts only — no scores exist for this use case.</div>
        </div>
        <div class="scrollx"><table class="tbl mt-3">
          <thead><tr><th>Unique prompts</th><th>Jobs</th><th>Outputs</th><th>Retrievable clips</th>
            <th>Median latency</th></tr></thead>
          <tbody><tr>
            <td class="font-medium">${d.uniq_prompts}</td>
            <td class="font-medium">${d.jobs}</td>
            <td class="font-medium">${d.unretrievable} <span class="text-subink text-xs">all gs://</span></td>
            <td><span class="chip chip-bad">0</span></td>
            <td class="text-subink">${secs(d.median_latency_ms)}</td>
          </tr></tbody></table></div>
      </div>

      <div class="card card-pad">
        <div class="font-medium mb-1">What would unblock it</div>
        <div class="text-sm text-subink">Read access to the output bucket. With
          <span class="font-mono">storage.objects.get</span> on the
          <span class="font-mono">omni-outputs/</span> prefix these ${d.unretrievable} videos become
          judgeable by the same pipeline that produced every other row on this page — no new code,
          one extraction run.</div>
      </div>
    </div>`,
      mount: wireUcSelect,
    };
  }

  V['/eval/leaderboard'] = (params) => {
    const g = gate(); if (g) return g;
    const uc = H2.useCase(params && params.usecase);
    if (!uc) return { html: `<div class="page fade-in">${pageHead('Video eval', 'No use cases in this build.')}</div>` };
    if (!uc.measurable) return unmeasurableBoard(uc);

    const d = H2.data, s = uc.summary, crit = d.criteria;
    const prompts = H2.promptsFor(uc.id);
    const lowN = s.clips < LOW_N;

    /* The aggregate now leads the page, so every headline number carries its own
     * qualifier inline. Relying on a banner above the fold to caveat a number is
     * relying on reading order; a caption attached to the number travels with it. */
    const passed = uc.categories.reduce((a, c) => a + (c.pass || 0), 0);
    const dset = uc.dataset;
    const tiles = [
      tile('rule', num(s.if_pass_rate, '%'), 'Instruction-following pass rate',
        `${passed} of ${s.items_checkable} checkable items`),
      tile('movie', `${s.clips}`, 'Clips evaluated',
        dset.clips_judged < dset.uniq_prompts
          ? `only ${dset.clips_judged} of ${dset.uniq_prompts} prompts had retrievable output`
          : `every one of ${dset.uniq_prompts} prompts in the cluster`,
        dset.clips_judged < dset.uniq_prompts ? 'warn' : ''),
      tile('visibility', num(s.coverage, '%'), 'Rubric coverage',
        s.items_blocked
          ? `${s.items_blocked} of ${s.items_total} items blocked on missing media`
          : `no item was blocked — nothing to exclude`,
        s.items_blocked ? 'warn' : ''),
      tile('timer', secs(s.median_latency_ms), 'Median generation latency',
        `cluster-wide, across ${dset.jobs} jobs`),
    ].join('');

    /* Rank is earned, not assigned by row order: an unmeasured placeholder and a
     * one-clip sample both get a dash, so the medals only ever sit on a number
     * that could survive being quoted. */
    let rank = 0;
    const modelRows = uc.models.map((m) => {
      const ranked = m.measured && !lowN;
      if (ranked) rank++;
      const medal = ranked
        ? (rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`)
        : '<span class="text-subink">—</span>';
      return `<tr${m.measured ? '' : ' style="opacity:.55"'}>
      <td class="w-10 font-medium">${medal}</td>
      <td><span class="inline-flex items-center gap-2 font-medium">${esc(m.label)}
        ${m.measured ? '<span class="tag tag-green">Measured</span>' : '<span class="tag tag-amber">Illustrative</span>'}
      </span></td>
      <td>${m.measured && lowN ? pctFlat(m.if_pass_rate) : pct(m.if_pass_rate)}</td>
      <td>${m.measured && lowN ? pctFlat(m.coverage) : pct(m.coverage)}</td>
      ${crit.map((c) => `<td>${scoreChip(m.scores[c.key])}</td>`).join('')}
      <td class="whitespace-nowrap">${m.n == null ? '<span class="text-subink">—</span>'
        : m.n < LOW_N
          ? `<span class="text-subink">${m.n}</span> <span class="tag tag-amber">n=${m.n} — not a rank</span>`
          : `<span class="text-subink">${m.n}</span>`}</td>
    </tr>`;
    }).join('');

    const catRows = uc.categories.map((c) => `<tr>
      <td class="font-medium capitalize">${esc(c.category)}</td>
      <td>${pct(c.rate)}</td>
      <td class="text-subink">${c.pass}/${c.n || 0}</td>
      <td>${c.blocked
        ? `<span class="chip chip-neutral">${c.blocked} of ${c.total}</span>`
        : '<span class="text-subink">—</span>'}</td>
      <td class="text-subink text-xs">${c.n === 0
        ? 'Nothing in this category could be checked — every requirement needs media that was never sent.'
        : ''}</td>
    </tr>`).join('');

    const promptRows = prompts.map((p) => `<tr class="cursor-pointer" onclick="location.hash='/promptset/${uc.cluster}?prompt=${p.request_index}'">
      <td class="font-mono text-xs text-subink">${p.id}</td>
      <td class="max-w-[420px]"><div class="truncate">${esc(p.prompt.split('\n').pop())}</div></td>
      <td>${pct(p.if_pass_rate)}</td>
      <td>${pct(p.coverage)}</td>
      ${crit.map((c) => `<td>${scoreChip(p.scores[c.key])}</td>`).join('')}
    </tr>`).join('');

    const lowNStrip = lowN ? strip('warn', 'warning',
      `<b>Not a ranking</b> — this use case has ${s.clips} judged clip${s.clips === 1 ? '' : 's'}.
       The rates are reported because they are real, but ${s.clips === 1 ? 'a single clip' : `${s.clips} clips`}
       cannot separate one model from another. Rank and the pass/fail colour scale are suppressed
       on rows under ${LOW_N} clips.`) : '';

    const illustrativeStrip = strip('warn', 'info',
      `<b>Illustrative data</b> — only the <b>Omni Flash</b> row is measured. The three Veo rows are
       structural placeholders showing how a comparison would read — <b>nothing in this demo
       evaluates Veo</b>. The ${s.clips} clip${s.clips === 1 ? ' was' : 's were'} produced by the
       omni model family; relabelling ${s.clips === 1 ? 'it' : 'them'} as a Veo variant would be a
       false attribution.`);

    return {
      html: `<div class="page fade-in">
      ${pageHead('Video eval leaderboard', esc(uc.description),
        /* basis-full keeps this on its own row under the title. Without it the
         * unmeasurable board — whose only child is the select — is narrow enough to
         * sit beside the title, so the dropdown jumps when you switch to cluster E. */
        `<div class="flex flex-wrap items-center gap-2 basis-full">
           ${ucSelect(uc)}
           <span class="tag tag-purple">Judge: ${esc(d.judge_model)}</span>
           <span class="tag">${s.judge_passes} passes · ${num(s.agreement, '%')} agreement</span>
         </div>`)}

      <div class="card mb-6">
        <div class="card-pad pb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div class="font-medium">Aggregate — ${esc(uc.label)}</div>
            <div class="text-xs text-subink mt-1">${runSummary(uc)} ·
              ${s.clips} clip${s.clips === 1 ? '' : 's'} judged by ${esc(d.judge_model)},
              ${s.judge_passes} passes at temperature 0 · ${num(s.agreement, '%')} agreement</div>
          </div>
          <a class="btn btn-ghost" href="#/promptset/${uc.cluster}">Open prompt set</a>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-px border-y border-line"
             style="background:#dadce0">${tiles}</div>

        <div class="card-pad pb-0 pt-5">
          <div class="font-medium">Model comparison</div>
          <div class="text-xs text-subink mt-1">${esc((uc.models[0] || {}).note || '')}</div>
        </div>
        <div class="scrollx"><table class="tbl mt-3">
          <thead><tr><th></th><th>Model</th><th>IF pass rate</th><th>Coverage</th>
            ${crit.map((c) => `<th>${esc(c.label)}</th>`).join('')}<th>n</th></tr></thead>
          <tbody>${modelRows}</tbody></table></div>
        ${lowNStrip}
        ${illustrativeStrip}
      </div>

      ${samplingNote(uc)}
      ${dataPanel('Rubric coverage — what this pass rate does not cover', coverageNote(uc))}

      <div class="grid lg:grid-cols-3 gap-5 mb-6">
        <div class="card card-pad lg:col-span-2">
          <div class="font-medium mb-1">General video criteria, per clip</div>
          <div class="text-xs text-subink mb-3">Scored 1–10 from the clip alone, independent of the prompt.</div>
          <div style="height:300px"><canvas id="v2CritBar"></canvas></div>
        </div>
        <div class="card card-pad">
          <div class="font-medium mb-1">Criteria profile</div>
          <div class="text-xs text-subink mb-3">Mean across ${s.clips} clip${s.clips === 1 ? '' : 's'}.</div>
          <div style="height:300px"><canvas id="v2CritRadar"></canvas></div>
        </div>
      </div>

      <div class="card mb-6">
        <div class="card-pad pb-0">
          <div class="font-medium">Pass rate by rubric category</div>
          <div class="text-xs text-subink mt-1">Blocked items are shown separately, never folded into the rate.</div>
        </div>
        <div class="scrollx"><table class="tbl mt-3">
          <thead><tr><th>Category</th><th>Pass rate</th><th>Passed</th><th>Blocked</th><th></th></tr></thead>
          <tbody>${catRows}</tbody></table></div>
      </div>

      <div class="card">
        <div class="card-pad pb-0 flex items-center justify-between">
          <div>
            <div class="font-medium">Prompt set — ${esc(uc.prompt_sets[0].label)}</div>
            <div class="text-xs text-subink mt-1">${runSummary(uc)}. Click a row for full evidence.</div>
          </div>
          <a class="btn btn-ghost" href="#/promptset/${uc.cluster}">Open prompt set</a>
        </div>
        <div class="scrollx"><table class="tbl mt-3">
          <thead><tr><th>ID</th><th>Prompt</th><th>IF pass</th><th>Coverage</th>
            ${crit.map((c) => `<th>${esc(c.label.split(' ')[0])}</th>`).join('')}</tr></thead>
          <tbody>${promptRows}</tbody></table></div>
      </div>
    </div>`,
      mount() {
        wireUcSelect();
        window.CHARTS.groupedBar('v2CritBar', prompts.map((p) => p.id), crit.map((c) => ({
          label: c.label,
          data: prompts.map((p) => p.scores[c.key]),
          color: CRIT_COLOR[c.key] || '#5f6368',
        })), 10);
        /* Radar point labels are drawn outside the plot; a long one shifts the
         * centre and clips the label opposite it. The full names are in the table
         * headers above, so the chart takes the short form. */
        window.CHARTS.radar('v2CritRadar', crit.map((c) => c.label.split(' / ')[0]), [{
          label: 'Omni Flash',
          data: crit.map((c) => s.criteria_means[c.key]),
          color: '#9334e6',
        }]);
      },
    };
  };

  /* =========================================================================
   * SCREEN 2 — prompt-set drill-down (business metrics live here)
   * =======================================================================*/
  const biz = { packId: null, freeText: '', match: null };
  let bizUc = null;   /* which use case the panel is currently scoped to */

  function bizPanelInner() {
    const d = H2.data;
    const packs = d.business.packs;
    if (!biz.packId) biz.packId = packs[0].id;
    const shown = biz.match ? biz.match.pack : H2.pack(biz.packId);
    if (!shown) return '';
    const clips = bizUc ? bizUc.summary.clips : 0;

    const rows = shown.metrics.map((m) => {
      const agg = H2.packMetricMean(shown.id, m.key, bizUc && bizUc.id);
      const unit = m.unit === 'percent' ? '%' : m.unit === 'count' ? '' : '/10';
      const cell = agg.value == null
        ? '<span class="chip chip-neutral">n/a</span>'
        : (m.unit === 'score_10' ? scoreChip(agg.value) : `<span class="chip chip-good">${agg.value}${unit}</span>`);
      return `<tr>
        <td><div class="font-medium">${esc(m.label)}</div>
            <div class="text-xs text-subink mt-1 max-w-[520px]">${esc(m.definition)}</div></td>
        <td class="whitespace-nowrap">${cell}</td>
        <td class="text-subink text-xs whitespace-nowrap">${agg.n}/${clips} clips</td>
      </tr>`;
    }).join('');

    const disclosure = biz.match ? `<div class="card card-pad mb-4" style="background:#fef7e0;border-color:#fde293">
      <div class="text-sm" style="color:#5f4200">
        ${biz.match.weak
          ? `<span class="font-medium">No committed preset covers this — </span>
             nothing in the pipeline output matches “${esc(biz.freeText)}” well
             (${Math.round(biz.match.score * 100)}% keyword overlap with the closest set).
             In the product this text would generate a fresh metric set; in this static demo it
             cannot, so <b>${esc(shown.name)}</b> is shown below and its numbers do not answer
             your question.`
          : `<span class="font-medium">Showing nearest committed preset — </span>
             metric generation runs offline in the eval pipeline, so this static demo matched your
             input to <b>${esc(shown.name)}</b> (${Math.round(biz.match.score * 100)}% keyword overlap)
             rather than generating a new set live.`}
        ${shown.input_text ? `<div class="mt-1 text-xs">Preset was generated from: “${esc(shown.input_text)}”</div>` : ''}
      </div></div>` : '';

    const assumption = shown.assumption ? `<div class="mb-4 flex flex-wrap items-center gap-2">
      <span class="chip chip-mid"><span class="material-symbols-outlined text-[14px]">warning</span>
        Product image = input image #1 (assumed)</span>
      <span class="text-xs text-subink">${esc(shown.assumption)}</span></div>` : '';

    /* The pack's own applies_note was written against cluster C. On any other use
     * case it would be a claim about the wrong dataset, so it is replaced by one
     * derived from what these clips actually carried. */
    const imgs = bizUc ? H2.promptsFor(bizUc.id).reduce(
      (a, p) => a + (((p.judged_media || {}).image || []).length), 0) : 0;
    let applies = '';
    if (shown.id === 'product_replacement' && bizUc) {
      applies = `<div class="text-xs text-subink mb-4">${imgs === 0
        ? `The ${bizUc.summary.clips} judged clip${bizUc.summary.clips === 1 ? '' : 's'} in
           ${esc(bizUc.label)} carr${bizUc.summary.clips === 1 ? 'ies' : 'y'} no input images at all,
           so the assumption above is vacuous here — this pack is scored against whatever object the
           prompt introduces, as an object-replacement analogue.`
        : esc(shown.applies_note || '')}</div>`;
    } else if (shown.applies_note) {
      applies = `<div class="text-xs text-subink mb-4">${esc(shown.applies_note)}</div>`;
    }

    return `${disclosure}
      <div class="flex items-baseline gap-2 mb-1">
        <div class="font-medium">${esc(shown.name)}</div>
        <span class="tag ${shown.source === 'generated' ? 'tag-purple' : ''}">${shown.source === 'generated' ? 'Generated from free text' : esc(shown.industry)}</span>
      </div>
      <div class="text-sm text-subink mb-4">${esc(shown.description)}</div>
      ${assumption}${applies}
      <div class="scrollx"><table class="tbl">
        <thead><tr><th>Metric</th><th>Mean</th><th>Scored on</th></tr></thead>
        <tbody>${rows}</tbody></table></div>`;
  }

  function bizPanel(uc) {
    const packs = H2.data.business.packs;
    const opts = packs.map((p) => `<option value="${p.id}"${p.id === biz.packId && !biz.match ? ' selected' : ''}>
        ${esc(p.name)}${p.source === 'generated' ? ' (generated)' : ''}</option>`).join('');
    return `<div class="card card-pad mb-6">
      <div class="flex flex-wrap items-end justify-between gap-4 mb-4">
        <div>
          <div class="font-medium">Business metrics</div>
          <div class="text-xs text-subink mt-1">Pick a predefined industry pack, or describe what you
            care about. Means are over the ${uc.summary.clips} judged clip${uc.summary.clips === 1 ? '' : 's'}
            in this use case only.</div>
        </div>
        <select id="v2PackSel" class="sel">${opts}</select>
      </div>
      <div class="flex flex-wrap gap-2 mb-5">
        <input id="v2BizText" class="sel flex-1 min-w-[280px]" placeholder="e.g. I need to know if it grabs attention in the first two seconds"
               value="${esc(biz.freeText)}" />
        <button id="v2BizGo" class="btn btn-primary">
          <span class="material-symbols-outlined text-[18px]">auto_awesome</span>Generate metrics</button>
      </div>
      <div id="v2BizBody">${bizPanelInner()}</div>
    </div>`;
  }

  function wireBiz() {
    const sel = document.getElementById('v2PackSel');
    const txt = document.getElementById('v2BizText');
    const go = document.getElementById('v2BizGo');
    const body = document.getElementById('v2BizBody');
    if (!sel) return;
    const repaint = () => { body.innerHTML = bizPanelInner(); };
    sel.addEventListener('change', () => { biz.packId = sel.value; biz.match = null; repaint(); });
    const submit = () => {
      biz.freeText = txt.value.trim();
      biz.match = biz.freeText ? H2.matchPack(biz.freeText) : null;
      if (biz.match) biz.packId = biz.match.pack.id;
      sel.value = biz.packId;
      repaint();
    };
    go.addEventListener('click', submit);
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  }

  function promptSetIndex(uc) {
    const d = H2.data, s = uc.summary, crit = d.criteria;
    const prompts = H2.promptsFor(uc.id);
    const withClips = uc.jobs.filter((j) => j.inline_clips);

    const jobRows = uc.jobs.map((j) => `<tr>
      <td class="font-mono text-xs">${j.job_short}</td>
      <td>${j.rows}</td>
      <td>${j.success ? `<span class="chip chip-good">${j.success}</span>` : '<span class="text-subink">—</span>'}</td>
      <td>${j.error ? `<span class="chip chip-bad">${j.error}</span>` : '<span class="text-subink">—</span>'}</td>
      <td class="text-subink">${j.error_classes.join(', ') || '—'}</td>
      <td>${j.images_attached}</td>
      <td>${j.inline_clips ? `<span class="chip chip-good">${j.inline_clips}</span>` : '<span class="text-subink">0</span>'}</td>
    </tr>`).join('');

    const rows = prompts.map((p) => `<tr class="cursor-pointer" onclick="location.hash='/promptset/${uc.cluster}?prompt=${p.request_index}'">
      <td class="font-mono text-xs text-subink">${p.id}</td>
      <td class="max-w-[380px]"><div class="truncate">${esc(p.prompt.split('\n').pop())}</div>
        ${p.unresolved_media.length ? `<span class="tag tag-amber mt-1 inline-block">names ${esc(p.unresolved_media.join(', '))} — not attached</span>` : ''}</td>
      <td>${pct(p.if_pass_rate)}</td>
      <td class="text-subink text-xs">${p.items_checkable}/${p.items_total}</td>
      ${crit.map((c) => `<td>${scoreChip(p.scores[c.key])}</td>`).join('')}
      <td>${p.disagreements.length ? `<span class="chip chip-mid">${p.disagreements.length}</span>` : '<span class="chip chip-good">0</span>'}</td>
    </tr>`).join('');

    /* Which jobs returned retrievable video, and whether they were the grounded
     * ones. In cluster C the answer is the crux of the whole demo: the only job
     * that returned video is the one that carried no input media. */
    const clipNote = withClips.length
      ? `Only ${withClips.map((j) => `<span class="font-mono">${j.job_short}</span>`).join(', ')}
         returned retrievable video${withClips.every((j) => !j.images_attached)
           ? ` — and ${withClips.length === 1 ? 'it is the run that carried' : 'they are the runs that carried'}
              no input media.` : '.'}`
      : 'No job in this cluster returned retrievable video.';

    return {
      html: `<div class="page fade-in">
      ${pageHead(`Prompt set ${esc(uc.cluster)} — ${esc(uc.label.toLowerCase())}`,
        `${uc.dataset.clips_judged} of ${uc.dataset.uniq_prompts} prompts judged · ${runSummary(uc)} · judged with ${esc(d.judge_model)}`,
        `<a class="btn btn-ghost" href="#/eval/leaderboard?usecase=${uc.cluster}">
           <span class="material-symbols-outlined text-[18px]">arrow_back</span>Leaderboard</a>`)}

      ${samplingNote(uc)}

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        ${statCard('rule', num(s.if_pass_rate, '%'), 'IF pass rate')}
        ${statCard('visibility', num(s.coverage, '%'), 'Rubric coverage')}
        ${statCard('checklist', `${s.items_total}`, 'Rubric items generated')}
        ${statCard('block', `${s.items_blocked}`, 'Items blocked on missing media')}
      </div>

      ${bizPanel(uc)}

      <div class="card mb-6">
        <div class="card-pad pb-0">
          <div class="font-medium">Per-prompt results</div>
          <div class="text-xs text-subink mt-1">Click a row for the clip, its rubric and the judge's evidence.</div>
        </div>
        <div class="scrollx"><table class="tbl mt-3">
          <thead><tr><th>ID</th><th>Prompt</th><th>IF pass</th><th>Checkable</th>
            ${crit.map((c) => `<th>${esc(c.label.split(' ')[0])}</th>`).join('')}
            <th>Judge splits</th></tr></thead>
          <tbody>${rows}</tbody></table></div>
      </div>

      <div class="card">
        <div class="card-pad pb-0">
          <div class="font-medium">Run history</div>
          <div class="text-xs text-subink mt-1">The same ${uc.dataset.uniq_prompts} prompts, ${runSummary(uc)}. ${clipNote}</div>
        </div>
        <div class="scrollx"><table class="tbl mt-3">
          <thead><tr><th>Job</th><th>Rows</th><th>Success</th><th>Error</th><th>Classes</th>
            <th>Images sent</th><th>Inline clips</th></tr></thead>
          <tbody>${jobRows}</tbody></table></div>
      </div>
    </div>`,
      mount: wireBiz,
    };
  }

  /* =========================================================================
   * SCREEN 3 — one request
   * =======================================================================*/
  function promptDetail(p, uc) {
    const d = H2.data;
    const lines = p.prompt.split('\n').filter(Boolean);
    const idx = p.request_index;
    /* Neighbours come from this use case's own prompt list, not from an array
     * offset: outside cluster C, request_index and list position diverge (B's two
     * judged prompts are indices 5 and 6). */
    const siblings = H2.promptsFor(uc.id);
    const at = siblings.findIndex((x) => x.id === p.id);
    const prev = siblings[at - 1], next = siblings[at + 1];

    const itemRow = (it) => {
      const blocked = it.verdict === 'unverifiable';
      return `<tr${blocked ? ' style="background:#fafafa;color:#5f6368"' : ''}>
        <td class="font-mono text-xs text-subink align-top">${it.id}</td>
        <td class="align-top">
          <div${blocked ? '' : ' class="font-medium"'}>${esc(it.text)}</div>
          ${it.source_span ? `<div class="text-xs text-subink mt-1">from prompt: “${esc(it.source_span)}”</div>` : ''}
          ${blocked && it.blocked_reason ? `<div class="text-xs mt-1" style="color:#b06000">${esc(it.blocked_reason)}</div>` : ''}
          ${!blocked && it.rationale ? `<div class="text-xs text-subink mt-1">${esc(it.rationale)}</div>` : ''}
        </td>
        <td class="align-top capitalize text-subink text-xs">${esc(it.category)}</td>
        <td class="align-top text-subink text-xs">${it.weight}</td>
        <td class="align-top">${verdictChip(it.verdict)}</td>
        <td class="align-top text-xs text-subink whitespace-nowrap">${esc(it.evidence_ts || '—')}</td>
        <td class="align-top text-xs">${blocked ? '<span class="text-subink">—</span>'
          : it.agreement ? '<span class="chip chip-good">2/2</span>'
          : `<span class="chip chip-mid" title="${esc((it.all_verdicts || []).join(' vs '))}">split</span>`}</td>
      </tr>`;
    };

    const critCards = p.criteria.map((c) => `<div class="card card-pad">
      <div class="flex items-center justify-between gap-3">
        <div class="text-sm font-medium">${esc(c.label)}</div>${scoreChip(c.score)}
      </div>
      <div class="text-xs text-subink mt-2">${esc(c.rationale || '')}</div>
      ${c.evidence_ts ? `<div class="text-xs mt-2 font-mono" style="color:${CRIT_COLOR[c.key] || '#5f6368'}">${esc(c.evidence_ts)}</div>` : ''}
    </div>`).join('');

    const defects = p.notable_defects.length
      ? `<ul class="text-sm space-y-2">${p.notable_defects.map((x) => `<li class="flex gap-2">
          <span class="material-symbols-outlined text-[16px] mt-0.5" style="color:#b06000">bug_report</span>
          <span>${esc(x.description)}${x.evidence_ts ? ` <span class="font-mono text-xs text-subink">${esc(x.evidence_ts)}</span>` : ''}</span></li>`).join('')}</ul>`
      : '<div class="text-sm text-subink">The judge flagged no notable defects in this clip.</div>';

    const packRows = d.business.packs.map((pk) => {
      const vals = H2.packScores(pk.id, p.id);
      if (!vals.length) return '';
      return `<div class="mb-4">
        <div class="text-sm font-medium mb-2">${esc(pk.name)}
          ${pk.source === 'generated' ? '<span class="tag tag-purple">generated</span>' : ''}</div>
        <div class="grid sm:grid-cols-2 gap-2">${vals.map((m) => `<div class="attr" style="align-items:flex-start">
          <span class="flex-1"><span class="block">${esc(m.label)}</span>
            <span class="block text-[11px] text-subink mt-0.5">${esc(m.rationale)}</span></span>
          ${m.value == null ? '<span class="chip chip-neutral">n/a</span>'
            : m.unit === 'score_10' ? scoreChip(m.value)
            : `<span class="chip chip-good">${m.value}${m.unit === 'percent' ? '%' : ''}</span>`}
        </div>`).join('')}</div></div>`;
    }).join('');

    const unresolved = p.unresolved_media.length ? dataPanel(
      'This request names media it never carried',
      `The prompt refers to <span class="font-mono">${esc(p.unresolved_media.join(', '))}</span>, but the
       request body contains that name only as text — no video was attached. The API still returned
       <b>success</b>. Rubric items depending on it are marked <i>Not checkable</i> below, not failed.
       <div class="mt-1 text-xs">RERUN_PLAYBOOK.md §1.3(b)</div>`) : '';

    const base = `#/promptset/${uc.cluster}`;
    return {
      html: `<div class="page fade-in">
      ${pageHead(`${p.id} — request ${idx}`,
        `Prompt set ${esc(uc.cluster)} · ${esc(uc.label)} · judged clip from job <span class="font-mono">${esc(p.judged_job || '')}</span>`,
        `<div class="flex items-center gap-2">
          <a class="btn btn-ghost" href="${base}"><span class="material-symbols-outlined text-[18px]">arrow_back</span>Prompt set</a>
          ${prev ? `<a class="btn btn-ghost" href="${base}?prompt=${prev.request_index}">Prev</a>` : ''}
          ${next ? `<a class="btn btn-ghost" href="${base}?prompt=${next.request_index}">Next</a>` : ''}
        </div>`)}

      ${unresolved}

      <div class="grid lg:grid-cols-2 gap-5 mb-6">
        <div class="card card-pad">
          <div class="font-medium mb-3">Generated clip</div>
          ${p.clip ? `<video class="w-full rounded-xl bg-black" controls preload="metadata" src="${esc(p.clip.file)}"></video>
            <div class="text-xs text-subink mt-2">${(p.clip.bytes / 1048576).toFixed(2)} MB · inline base64 from job
              <span class="font-mono">${esc(p.clip.source_job)}</span></div>`
            : '<div class="text-sm text-subink">No retrievable output for this request.</div>'}
        </div>
        <div class="card card-pad">
          <div class="font-medium mb-3">Prompt</div>
          ${lines.map((l, i) => `<div class="${i ? 'text-sm text-subink mt-3' : 'text-sm'}">${esc(l)}</div>`).join('')}
          <div class="divider my-4"></div>
          <div class="grid grid-cols-3 gap-3 text-center">
            <div><div class="text-xs text-subink">IF pass</div><div class="mt-1">${pct(p.if_pass_rate)}</div></div>
            <div><div class="text-xs text-subink">Checkable</div><div class="mt-1 font-medium">${p.items_checkable}/${p.items_total}</div></div>
            <div><div class="text-xs text-subink">Judge splits</div><div class="mt-1 font-medium">${p.disagreements.length}</div></div>
          </div>
        </div>
      </div>

      <div class="grid sm:grid-cols-3 gap-4 mb-6">${critCards}</div>

      <div class="card card-pad mb-6">
        <div class="font-medium mb-3">Notable defects</div>${defects}
      </div>

      <div class="card mb-6">
        <div class="card-pad pb-0">
          <div class="font-medium">Rubric — ${p.items_total} items generated from the prompt</div>
          <div class="text-xs text-subink mt-1">Read-only. Generated by ${esc(d.judge_model)} from the prompt text plus the
            manifest of what the request actually carried, then judged twice at temperature 0.</div>
        </div>
        <div class="scrollx"><table class="tbl mt-3">
          <thead><tr><th>#</th><th>Requirement</th><th>Category</th><th>Weight</th>
            <th>Verdict</th><th>Evidence</th><th>Agreement</th></tr></thead>
          <tbody>${p.items.map(itemRow).join('')}</tbody></table></div>
      </div>

      <div class="card card-pad">
        <div class="font-medium mb-1">Business metrics for this clip</div>
        <div class="text-xs text-subink mb-4">Every pack scored against this clip individually.</div>
        ${packRows}
      </div>
    </div>`,
    };
  }

  /* =========================================================================
   * ROUTES
   * =======================================================================*/
  /* One entry per playbook cluster, registered up front: the router matches paths
   * exactly and the eval payload only lands after first paint, so these cannot be
   * derived from the data. */
  CLUSTERS.forEach((cluster) => {
    V[`/promptset/${cluster}`] = (params) => {
      const g = gate(); if (g) return g;
      const uc = H2.useCases().find((u) => u.cluster === cluster);
      if (!uc) {
        return { html: `<div class="page fade-in">
          ${pageHead(`Prompt set ${cluster}`, 'Not in this build.')}
          <div class="card card-pad text-sm text-subink">Cluster ${cluster} was not extracted into
            <span class="font-mono">assets/data/eval_v2.json</span>. Run
            <span class="font-mono">eval/00_extract_dataset.py ${cluster}</span> through
            <span class="font-mono">05_aggregate.py</span> to add it.</div></div>` };
      }
      if (!uc.measurable) {
        return { html: `<div class="page fade-in">
          ${pageHead(`Prompt set ${cluster} — ${esc(uc.label.toLowerCase())}`,
            `${uc.dataset.uniq_prompts} prompts, none with retrievable output`,
            `<a class="btn btn-ghost" href="#/eval/leaderboard?usecase=${cluster}">
               <span class="material-symbols-outlined text-[18px]">arrow_back</span>Leaderboard</a>`)}
          ${dataPanel('No clip in this cluster could be downloaded',
            `${esc(uc.blocked_reason || '')} There is nothing to drill into: no rubric was
             generated and no verdict exists.`)}</div>` };
      }
      bizUc = uc;
      const i = params && params.prompt != null ? parseInt(params.prompt, 10) : NaN;
      if (Number.isInteger(i)) {
        const p = H2.promptsFor(uc.id).find((x) => x.request_index === i);
        if (p) return promptDetail(p, uc);
      }
      return promptSetIndex(uc);
    };
  });

  /* Legacy route from the single-use-case build. README, prior links and any
   * bookmark still point here, so it forwards rather than 404-ing to the
   * dashboard. Assigning location.hash fires hashchange, which repaints. */
  V['/usecase/video-restyle'] = () => {
    location.hash = '/eval/leaderboard?usecase=C';
    return { html: `<div class="page"><div class="card card-pad text-sm text-subink">Redirecting to the video eval leaderboard…</div></div>` };
  };

  window.VIEWS_V2 = V;
})();
