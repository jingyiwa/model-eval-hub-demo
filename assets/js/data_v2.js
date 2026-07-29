/* =============================================================================
 * Model Eval Hub v2 — eval data loader
 *
 * Unlike window.HUB (v1), which is hand-transcribed literals, everything here is
 * produced by the offline pipeline in eval/ and committed as assets/data/eval_v2.json.
 * Nothing in this file invents a number; it only indexes and derives.
 *
 * The fetch fails under file:// — the site must be served. That failure is
 * surfaced as a readable panel rather than an empty screen.
 * ===========================================================================*/
(function () {
  const H2 = {
    state: 'loading',   // loading | ready | error
    error: null,
    data: null,
  };

  /* ---------- lookups, filled once the payload lands ---------------------- */
  H2.prompt = (id) => (H2.data ? H2.data.prompts.find((p) => p.id === id) : null);
  H2.promptAt = (i) => (H2.data ? H2.data.prompts[i] : null);
  H2.pack = (id) => (H2.data ? H2.data.business.packs.find((p) => p.id === id) : null);
  H2.packScores = (packId, promptId) => {
    const s = H2.data && H2.data.business.scores[packId];
    return s ? s[promptId] || [] : [];
  };

  /* ---------- use cases ---------------------------------------------------- */
  H2.useCases = () => (H2.data ? H2.data.use_cases : []);

  /* Accepts a use-case id ("video-restyle") or a cluster letter ("C"), because the
   * leaderboard query param and the prompt-set route key are different spellings of
   * the same thing. An unknown id falls back to the first measurable use case rather
   * than rendering an empty page — a stale bookmark should degrade, not break. */
  H2.useCase = (id) => {
    const all = H2.useCases();
    if (!all.length) return null;
    const key = String(id || '');
    return all.find((u) => u.id === key)
      || all.find((u) => u.cluster === key.toUpperCase())
      || all.find((u) => u.measurable)
      || all[0];
  };

  H2.promptsFor = (id) => {
    const uc = H2.useCase(id);
    return uc && H2.data ? H2.data.prompts.filter((p) => p.use_case === uc.id) : [];
  };

  /* Mean of a pack metric across the clips of one use case. Pack scores are keyed
   * by globally unique prompt id, so without the filter this would silently average
   * a 9-clip cluster together with a 1-clip one. Nulls are excluded, and the count
   * of clips that actually produced a value is returned alongside — a 9.0 from two
   * clips is not the same claim as a 9.0 from nine. */
  H2.packMetricMean = (packId, key, useCaseId) => {
    const per = (H2.data && H2.data.business.scores[packId]) || {};
    const keep = useCaseId == null
      ? null
      : new Set(H2.promptsFor(useCaseId).map((p) => p.id));
    const vals = Object.entries(per)
      .filter(([promptId]) => !keep || keep.has(promptId))
      .map(([, row]) => (row.find((m) => m.key === key) || {}).value)
      .filter((v) => v != null);
    if (!vals.length) return { value: null, n: 0 };
    return { value: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10,
             n: vals.length };
  };

  /* Nearest predefined/generated pack for arbitrary typed input.
   * Free-text generation is an offline step, so the demo matches to the closest
   * committed preset by token overlap and the UI discloses that it did so. */
  const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'is', 'are', 'to', 'of', 'in', 'on',
    'for', 'it', 'we', 'i', 'my', 'our', 'that', 'this', 'be', 'with', 'about', 'care',
    'need', 'want', 'know', 'whether', 'if', 'how', 'what', 'do', 'does', 'can', 'should']);
  const tokens = (s) => String(s).toLowerCase().match(/[a-z0-9']+/g) || [];

  H2.matchPack = (text) => {
    if (!H2.data) return null;
    const q = new Set(tokens(text).filter((t) => t.length > 2 && !STOP.has(t)));
    if (!q.size) return null;
    let best = null;
    for (const pack of H2.data.business.packs) {
      const hay = [pack.name, pack.description, pack.input_text || '',
        ...pack.metrics.map((m) => `${m.label} ${m.definition}`)].join(' ');
      const words = new Set(tokens(hay));
      let hits = 0;
      q.forEach((t) => { if (words.has(t)) hits++; });
      const score = hits / q.size;
      if (!best || score > best.score) best = { pack, score, hits };
    }
    /* Below this, "nearest" is nearest in name only. The UI must say so rather
     * than presenting an unrelated pack as if it answered the question. */
    if (best) best.weak = best.score < 0.25;
    return best;
  };

  /* ---------- load --------------------------------------------------------- */
  fetch('assets/data/eval_v2.json', { cache: 'no-cache' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching assets/data/eval_v2.json`);
      return r.json();
    })
    .then((json) => { H2.data = json; H2.state = 'ready'; })
    .catch((err) => {
      H2.state = 'error';
      H2.error = location.protocol === 'file:'
        ? 'This page was opened directly from disk, so the browser blocked the eval '
          + 'data fetch. Serve the folder instead: python3 -m http.server 8000'
        : err.message;
    })
    .finally(() => { if (window.rerender) window.rerender(); });

  window.HUB2 = H2;
})();
