(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('public-sponsorship-form');
    if (!form) return;

    const platformEl = document.getElementById('pub-platform');
    const formatEl = document.getElementById('pub-format');
    const modeEl = document.getElementById('pub-mode');
    const submitBtn = document.getElementById('pub-submit');
    const quoteEl = document.getElementById('pub-quote');
    const rangeEl = document.getElementById('pub-range');
    const netEl = document.getElementById('pub-net');
    const basisEl = document.getElementById('pub-basis');
    const disclaimerEl = document.getElementById('pub-disclaimer');

    const money = (value, currency) =>
      new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currency || 'INR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(Number(value) || 0);

    function syncFormats() {
      const p = platformEl.value;
      for (const opt of formatEl.options) {
        opt.hidden = opt.dataset.platform !== p;
      }
      if (formatEl.selectedOptions[0]?.dataset.platform !== p) {
        const first = [...formatEl.options].find((o) => !o.hidden);
        if (first) formatEl.value = first.value;
      }
      const heuristicOption = modeEl.querySelector('[value="platform_heuristic"]');
      const supportsHeuristic = ['instagram', 'facebook', 'threads', 'x', 'reddit'].includes(p);
      if (heuristicOption) heuristicOption.disabled = !supportsHeuristic;
      if (!supportsHeuristic && modeEl.value === 'platform_heuristic') modeEl.value = 'evidence';
    }

    async function runCalculation() {
      const started = performance.now();
      submitBtn.disabled = true;
      submitBtn.textContent = 'Calculating…';
      try {
        const raw = Object.fromEntries(new FormData(form));
        for (const k of ['followers', 'avgViews', 'engagementRate', 'deliverables', 'manualRate']) {
          if (raw[k] === '' || raw[k] === undefined) delete raw[k];
          else raw[k] = Number(raw[k]);
        }

        const res = await fetch('/api/public/sponsorship/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(raw),
        });
        const payload = await res.json();
        if (!res.ok || !payload.success) {
          throw new Error(payload.message || 'Could not calculate rate.');
        }

        const data = payload.data;
        if (data.status === 'benchmark_unavailable') {
          quoteEl.textContent = 'Custom quote needed';
          rangeEl.textContent = '—';
          netEl.textContent = '—';
          basisEl.textContent = 'Benchmark unavailable';
          disclaimerEl.textContent = data.message || 'Switch to Platform metrics (heuristic) or enter a manual quote.';
        } else {
          const cur = data.currency || 'INR';
          quoteEl.textContent = money(data.suggestedQuote, cur);
          rangeEl.textContent = `${money(data.range.low, cur)} – ${money(data.range.high, cur)}`;
          netEl.textContent = money(data.estimatedNetEarnings, cur);
          basisEl.textContent = data.benchmark
            ? `${data.benchmark.tier} Benchmark`
            : data.mode === 'platform_heuristic'
              ? 'Platform Heuristic'
              : 'Manual Quote';
          disclaimerEl.textContent = data.disclaimer || '';
        }

        window.CreatorOSTelemetry?.track('sponsorship_public_calculate', Math.round(performance.now() - started));
      } catch (err) {
        disclaimerEl.textContent = err.message || 'Calculation failed. Please check your inputs.';
        window.CreatorOSTelemetry?.track('sponsorship_public_calculate_error', 1);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Calculate Sponsorship Rate';
      }
    }

    platformEl.addEventListener('change', () => {
      if (platformEl.value !== 'instagram' && platformEl.value !== 'youtube') {
        modeEl.value = 'platform_heuristic';
      }
      syncFormats();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runCalculation();
    });

    const autoBtn = document.getElementById('pub-auto-btn');
    const autoUser = document.getElementById('pub-username');
    const autoNiche = document.getElementById('pub-niche');
    const autoStatus = document.getElementById('pub-auto-status');
    const forecastBox = document.getElementById('pub-forecast');

    if (autoBtn && autoUser) {
      autoBtn.addEventListener('click', async () => {
        const username = autoUser.value.trim();
        if (!username) {
          if (autoStatus) autoStatus.textContent = 'Enter a @username first.';
          autoUser.focus();
          return;
        }
        autoBtn.disabled = true;
        autoBtn.textContent = 'Estimating…';
        try {
          const res = await fetch('/api/public/sponsorship/auto-estimate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              platform: platformEl.value,
              username,
              niche: autoNiche?.value || 'general',
              currency: document.getElementById('pub-currency')?.value || 'INR',
              market: 'IN',
              deliverables: Number(document.getElementById('pub-deliverables')?.value) || 1,
            }),
          });
          const payload = await res.json();
          if (!res.ok || !payload.success) throw new Error(payload.message || 'Auto-estimate failed.');
          const d = payload.data;
          platformEl.value = d.platform;
          modeEl.value = d.estimateMode;
          syncFormats();
          formatEl.value = d.contentType;
          document.getElementById('pub-followers').value = d.estimatedMetrics.followers;
          document.getElementById('pub-views').value = d.estimatedMetrics.avgViews;
          document.getElementById('pub-er').value = d.estimatedMetrics.engagementRate;

          const cur = d.calculation.currency || 'INR';
          quoteEl.textContent = money(d.calculation.suggestedQuote, cur);
          rangeEl.textContent = `${money(d.calculation.range.low, cur)} – ${money(d.calculation.range.high, cur)}`;
          netEl.textContent = money(d.calculation.estimatedNetEarnings, cur);
          basisEl.textContent = d.provenanceLabel;
          disclaimerEl.textContent = d.rationale || d.calculation.disclaimer || '';
          if (forecastBox && Array.isArray(d.futureForecast)) {
            forecastBox.textContent = '';
            for (const f of d.futureForecast) {
              const card = document.createElement('div');
              card.className = 'sp-pub-fcard';
              const top = document.createElement('small');
              top.textContent = `${f.label} (+${f.growthPercent}%)`;
              const val = document.createElement('strong');
              val.textContent = money(f.projectedQuote, f.currency);
              const sub = document.createElement('small');
              sub.textContent = `${f.projectedFollowers.toLocaleString()} followers`;
              card.append(top, val, sub);
              forecastBox.appendChild(card);
            }
            forecastBox.hidden = false;
          }
          if (autoStatus) autoStatus.textContent = d.provenanceLabel;
          window.CreatorOSTelemetry?.track('sponsorship_public_auto_estimate', 1);
        } catch (err) {
          if (autoStatus) autoStatus.textContent = err.message || 'Could not auto-estimate.';
        } finally {
          autoBtn.disabled = false;
          autoBtn.textContent = '✦ Auto-Fill & Forecast';
        }
      });
    }

    // Apply default format from route and run initial calculation automatically
    syncFormats();
    const defFormat = form.dataset.defaultFormat;
    if (defFormat && [...formatEl.options].some((o) => o.value === defFormat && !o.hidden)) {
      formatEl.value = defFormat;
    }
    runCalculation();
  });
})();
