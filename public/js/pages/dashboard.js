(() => {
  const picker = document.querySelector('#ov-picker');
  if (!picker) return;
  const plots = document.querySelectorAll('[data-plot]');
  function selectPlot() {
    for (const plot of plots) plot.hidden = plot.dataset.plot !== picker.value;
  }
  picker.addEventListener('change', selectPlot);
  selectPlot();
  for (const plot of plots) {
    const readout = plot.querySelector('.ov-readout');
    const bars = [...plot.querySelectorAll('.ov-chart button')];
    function inspect(bar) {
      readout.textContent = bar.getAttribute('aria-label');
      for (const b of bars) b.tabIndex = b === bar ? 0 : -1;
    }
    bars.forEach((bar, i) => {
      for (const event of ['focus', 'pointerenter', 'click']) {
        bar.addEventListener(event, () => inspect(bar));
      }
      bar.addEventListener('keydown', (event) => {
        const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: bars.length - 1 }[event.key];
        if (typeof next !== 'number') return;
        event.preventDefault();
        bars[next]?.focus();
      });
    });
  }
  const worker = document.getElementById('ov-worker');
  if (worker) {
    fetch('/api/instagram/worker-health', { signal: AbortSignal.timeout(5000) })
      .then((res) => res.json())
      .then(({ data }) => {
        worker.textContent = data?.status === 'healthy' ? 'Delivery worker online' : 'Check delivery worker';
      })
      .catch(() => {
        worker.textContent = 'Delivery status unavailable';
      });
  }
})();
