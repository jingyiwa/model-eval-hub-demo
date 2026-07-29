/* Chart.js helpers for Model Eval Hub. Keeps a registry so re-renders don't leak. */
(function () {
  const registry = {};
  Chart.defaults.font.family = 'Roboto, system-ui, sans-serif';
  Chart.defaults.color = '#5f6368';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;

  function mk(id, cfg) {
    const el = document.getElementById(id);
    if (!el) return;
    if (registry[id]) registry[id].destroy();
    registry[id] = new Chart(el, cfg);
  }

  function bar(id, labels, data, colors, max = 100, label = 'Score') {
    mk(id, {
      type: 'bar',
      data: { labels, datasets: [{ label, data, backgroundColor: colors, borderRadius: 6, maxBarThickness: 46 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, max, grid: { color: '#f1f3f4' } }, x: { grid: { display: false } } },
      },
    });
  }

  /* Multi-series bars. `bar` above takes a single dataset; this one groups several
   * so criteria can be compared per item rather than one chart per criterion. */
  function groupedBar(id, labels, datasets, max = 100) {
    mk(id, {
      type: 'bar',
      data: {
        labels,
        datasets: datasets.map((d) => ({
          label: d.label, data: d.data, backgroundColor: d.color,
          borderRadius: 4, maxBarThickness: 18,
        })),
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { beginAtZero: true, max, grid: { color: '#f1f3f4' } }, x: { grid: { display: false } } },
      },
    });
  }

  function line(id, labels, datasets) {
    mk(id, {
      type: 'line',
      data: {
        labels,
        datasets: datasets.map((d) => ({
          label: d.label, data: d.data, borderColor: d.color,
          backgroundColor: d.color + '22', fill: false, tension: 0.3,
          pointRadius: 4, pointBackgroundColor: d.color, borderWidth: 2.5,
        })),
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { grid: { color: '#f1f3f4' } }, x: { grid: { display: false } } },
      },
    });
  }

  function radar(id, labels, datasets) {
    mk(id, {
      type: 'radar',
      data: {
        labels,
        datasets: datasets.map((d) => ({
          label: d.label, data: d.data, borderColor: d.color,
          backgroundColor: d.color + '26', pointBackgroundColor: d.color, borderWidth: 2,
        })),
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        /* Point labels are drawn outside the plot area and Chart.js does not
         * reserve room for them, so a long one ("Video quality") is clipped by the
         * canvas edge. Reserve the gutter explicitly. */
        layout: { padding: { left: 24, right: 24 } },
        plugins: { legend: { position: 'bottom' } },
        scales: { r: { suggestedMin: 0, suggestedMax: 10, grid: { color: '#e8eaed' }, angleLines: { color: '#e8eaed' }, pointLabels: { font: { size: 11 } } } },
      },
    });
  }

  function doughnut(id, labels, data, colors) {
    mk(id, {
      type: 'doughnut',
      data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'bottom' } } },
    });
  }

  window.CHARTS = { bar, groupedBar, line, radar, doughnut };
})();
