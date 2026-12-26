document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('sponsorship-calculator-form');
  if (!form) return;
  const platformSelect = form.elements.platform;
  const formatSelect = form.elements.contentType;
  const modeSelect = form.elements.estimateMode;
  const platformPills = Array.from(form.querySelectorAll('[data-platform-pick]'));
  const metricFields = Array.from(form.querySelectorAll('[data-for-platforms]'));
  const viewsLabels = {
    instagram: 'Median views per reel/post',
    facebook: 'Avg reach / views per post',
    threads: 'Avg views per post',
    x: 'Avg impressions per post',
    reddit: 'Avg post impressions',
  };
  document.querySelector('.calculator-results-section')?.addEventListener('click', (event) => {
    const action = event.target.closest('[data-sponsorship-action]')?.dataset.sponsorshipAction;
    if (action === 'reset') resetCalculator();
    if (action === 'export') exportResults();
    if (action === 'crm') addToCrm();
    if (action === 'save') saveEstimate();
  });
  const syncPlatformUi = () => {
    const active = platformSelect.value;
    Array.from(formatSelect.options).forEach((option) => {
      if (!option.value) return;
      option.hidden = option.dataset.platform !== active;
    });
    const selected = formatSelect.selectedOptions[0];
    if (!selected || selected.dataset.platform !== active) {
      formatSelect.value = formatSelect.querySelector(`option[data-platform="${active}"]`)?.value || '';
    }
    platformPills.forEach((pill) => {
      const isMatch = pill.dataset.platformPick === active;
      pill.classList.toggle('is-active', isMatch);
      pill.setAttribute('aria-pressed', String(isMatch));
    });
    metricFields.forEach((field) => {
      const allowed = (field.dataset.forPlatforms || '').split(',').map((item) => item.trim());
      field.hidden = !allowed.includes(active);
    });
    const viewsLabel = document.getElementById('views-label');
    if (viewsLabel) {
      viewsLabel.textContent = viewsLabels[active] || 'Median views (optional)';
    }
    const modeHint = document.getElementById('estimate-mode-hint');
    if (modeHint && modeSelect) {
      modeHint.textContent = modeSelect.value === 'platform_heuristic'
        ? `Heuristic mode active for ${active.toUpperCase()}: calculates a transparent rate range from your entered metrics. Not a verified market benchmark.`
        : 'Published benchmark applies to Instagram Reel (India/INR, 10k+ followers). Switch to heuristic mode to price from Instagram, Facebook, Threads, X, or Reddit metrics.';
    }
  };
  platformPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      platformSelect.value = pill.dataset.platformPick;
      if (modeSelect && ['facebook', 'threads', 'x', 'reddit'].includes(platformSelect.value)) {
        modeSelect.value = 'platform_heuristic';
      }
      syncPlatformUi();
    });
  });
  platformSelect.addEventListener('change', syncPlatformUi);
  modeSelect?.addEventListener('change', syncPlatformUi);
  syncPlatformUi();
  loadSavedEstimates();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = Object.fromEntries(new FormData(form).entries());
    [
      'followers', 'subredditSize', 'avgViews', 'engagementRate',
      'avgShares', 'avgReplies', 'avgBookmarks', 'avgUpvotes', 'avgComments',
      'deliverables', 'productionCost', 'usageRightsFee', 'exclusivityFee',
      'agencyCommissionPercent', 'manualRate', 'minimumAcceptableRate',
    ].forEach((key) => {
      if (formData[key] === '') delete formData[key];
      else if (formData[key] !== undefined) formData[key] = Number(formData[key]);
    });
    showLoading();
    try {
      const response = await fetch('/api/sponsorship/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || '' },
        body: JSON.stringify(formData),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || 'Could not calculate this scenario.');
      window.currentCalculationResult = payload.data;
      window.currentCalculationInput = formData;
      displayResults(payload.data);
    } catch (error) {
      showError(error.message || 'Could not calculate this scenario. Please review the inputs and try again.');
    }
  });
});

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function formatMoney(value, currency = 'INR') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value || 0));
}

function showLoading() {
  document.querySelector('.calculator-results-section').innerHTML = '<div class="panel-retro loading-state" role="status">Updating estimate…</div>';
}

function showError(message) {
  document.querySelector('.calculator-results-section').innerHTML = `<div class="panel-retro error-state" role="alert"><h2>Could not calculate</h2><p>${escapeHTML(message)}</p><button type="button" class="crm-btn-secondary" data-sponsorship-action="reset">Review inputs</button></div>`;
}

function displayResults(result) {
  const section = document.querySelector('.calculator-results-section');
  const currency = result.currency || 'INR';
  if (result.status === 'benchmark_unavailable') {
    section.innerHTML = `<div class="panel-retro estimate-unavailable" aria-live="polite"><p class="benchmark-kicker">NO MATCHING BENCHMARK</p><h2>Build a scenario from your own quote</h2><p>${escapeHTML(result.message)}</p><p>Enter a base quote per deliverable in the form. Your result will be labeled as a user scenario and will not be described as a market rate.</p><p><strong>Currency:</strong> ${escapeHTML(currency)} · ${escapeHTML(result.platform)} / ${escapeHTML(result.format)}</p><button type="button" class="crm-btn-secondary" data-sponsorship-action="reset">Review inputs</button></div>`;
    return;
  }

  const range = result.range;
  const benchmark = result.benchmark;
  const platformModel = result.platformModel;
  const isHeuristic = result.mode === 'platform_heuristic' && Boolean(platformModel);
  const sourceInfo = benchmark
    ? `<aside class="benchmark-source"><h3>Evidence & limits</h3><p><a href="${escapeHTML(benchmark.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(benchmark.source)}</a> · ${escapeHTML(benchmark.tier)} cohort · n=${escapeHTML(benchmark.sampleSize)} · ${escapeHTML(benchmark.observedPeriod || '')}</p><p>${escapeHTML(benchmark.methodology)}</p><ul>${(benchmark.limitations || []).map((item) => `<li>${escapeHTML(item)}</li>`).join('')}</ul></aside>`
    : isHeuristic
      ? `<aside class="benchmark-source heuristic-model-box"><h3>${escapeHTML(platformModel.label)} Metric Model (Heuristic)</h3><p><strong>Basis:</strong> ${escapeHTML(platformModel.pricingBasis)} · <strong>Engagement tier:</strong> ${escapeHTML(platformModel.engagementTier)}</p><p class="heuristic-formula">${escapeHTML(platformModel.formulaSummary)}</p></aside>`
      : '<aside class="benchmark-source"><h3>Scenario only</h3><p>All pricing inputs came from you. This is not a market benchmark.</p></aside>';

  const rows = (result.breakdown || []).map((line) => `<div class="breakdown-row"><span>${escapeHTML(line.label)}</span><strong>${formatMoney(line.target, currency)}</strong></div>`).join('');
  const preferenceRow = result.assumptions.minimumAcceptableRate === null || result.assumptions.minimumAcceptableRate === undefined
    ? '' : `<div class="breakdown-row preference-row"><span>Your private minimum acceptable rate (preference only)</span><strong>${formatMoney(result.assumptions.minimumAcceptableRate, currency)}</strong></div>`;
  const benchmarkAmounts = result.mode === 'user_scenario'
    ? `<div class="scenario-amount"><span>Your entered scenario total</span><strong>${formatMoney(result.suggestedQuote, currency)}</strong></div>`
    : `<div class="rate-range"><div class="rate-item"><span>${isHeuristic ? 'Conservative (0.75×)' : 'Typical low'}</span><strong>${formatMoney(range.low, currency)}</strong></div><div class="rate-item rate-recommended"><span>${isHeuristic ? 'Recommended estimate' : 'Published median reference'}</span><strong>${formatMoney(result.suggestedQuote, currency)}</strong></div><div class="rate-item"><span>${isHeuristic ? 'Premium (1.35×)' : 'Typical high'}</span><strong>${formatMoney(range.high, currency)}</strong></div></div>`;
  const badgeText = benchmark ? 'SOURCE-BASED' : isHeuristic ? 'HEURISTIC ESTIMATE' : 'USER INPUT';
  const kickerText = benchmark ? 'PUBLISHED ASKING-RATE COMPARISON' : isHeuristic ? `${escapeHTML(platformModel.label.toUpperCase())} METRIC-BASED ESTIMATE` : 'YOUR PRICING SCENARIO';
  const headingText = benchmark ? 'Market reference' : isHeuristic ? `${escapeHTML(platformModel.label)} sponsorship estimate` : 'Scenario result';
  const canCreateCrm = Boolean(benchmark || isHeuristic);
  section.innerHTML = `<div class="panel-retro result-panel" id="results-panel" aria-live="polite">
    <div class="panel-retro-title-row"><div><p class="benchmark-kicker">${kickerText}</p><h2>${headingText}</h2></div><span class="badge-retro ${isHeuristic ? 'badge-heuristic' : ''}">${badgeText}</span></div>
    ${benchmarkAmounts}
    <p class="estimate-disclaimer">${escapeHTML(result.disclaimer)}</p>
    <div class="breakdown-section"><h3>How this total was formed</h3><div class="breakdown-table">${rows}<div class="breakdown-row"><span>Production expenses</span><strong>${formatMoney(result.estimatedProductionExpenses, currency)}</strong></div><div class="breakdown-row net-row"><span>Estimated net after entered costs and agency commission</span><strong>${formatMoney(result.estimatedNetEarnings, currency)}</strong></div>${preferenceRow}</div></div>
    ${sourceInfo}
    <div class="results-actions"><button type="button" class="crm-btn-secondary" data-sponsorship-action="export">Download estimate</button><button type="button" class="crm-btn-secondary" data-sponsorship-action="save">Save this estimate</button>${canCreateCrm ? '<button type="button" class="crm-btn-primary" data-sponsorship-action="crm">Create sponsorship deal</button>' : ''}</div>
    <p id="estimate-save-status" role="status" aria-live="polite"></p>
  </div>`;
}

async function saveEstimate() {
  const current = window.currentCalculationResult;
  if (!current || current.status !== 'calculated') return;
  const status = document.getElementById('estimate-save-status');
  const body = { ...window.currentCalculationInput };
  try {
    const response = await fetch('/api/sponsorship/estimates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || '' },
      body: JSON.stringify(body),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(payload.message || 'Could not save estimate.');
    if (status) status.textContent = 'Estimate saved with its benchmark version and source details.';
    await loadSavedEstimates();
  } catch (error) {
    if (status) status.textContent = error.message || 'Could not save estimate.';
  }
}

async function loadSavedEstimates() {
  const list = document.getElementById('saved-estimates-list');
  const status = document.getElementById('saved-estimates-status');
  if (!list) return;
  try {
    const response = await fetch('/api/sponsorship/estimates?limit=20');
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(payload.message || 'Could not load saved estimates.');
    list.innerHTML = payload.data.map((record) => {
      const saved = record.snapshot;
      const value = saved.range ? `${formatMoney(saved.range.low, saved.currency)} – ${formatMoney(saved.range.high, saved.currency)}` : formatMoney(saved.suggestedQuote, saved.currency);
      return `<li><time datetime="${escapeHTML(record.createdAt)}">${escapeHTML(new Date(record.createdAt).toLocaleDateString())}</time><span>${escapeHTML(saved.platform)} · ${escapeHTML(saved.format)}</span><strong>${escapeHTML(value)}</strong><small>${escapeHTML(saved.mode)} · ${escapeHTML(saved.methodologyVersion)}</small></li>`;
    }).join('');
    if (status) status.textContent = payload.count ? `${payload.count} saved estimate(s).` : 'No saved estimates yet.';
  } catch (error) {
    if (status) status.textContent = error.message || 'Could not load saved estimates.';
  }
}

function resetCalculator() {
  document.getElementById('sponsorship-calculator-form').reset();
  window.currentCalculationResult = null;
  document.querySelector('.calculator-results-section').innerHTML = '<div class="panel-retro empty-state"><div class="empty-state-content"><div class="empty-icon">₹</div><h3>Ready to compare a rate?</h3><p>Select a platform, audience size and deliverable. Unsupported combinations stay in transparent scenario mode.</p><p>CreatorOS does not guarantee sponsorship income.</p></div></div>';
}

function exportResults() {
  const result = window.currentCalculationResult;
  if (!result) return;
  const summary = result.status === 'benchmark_unavailable'
    ? `${result.message}\n\nNo valuation was generated.`
    : `${result.currency} ${result.range.low} – ${result.range.high}\nPublished median reference: ${result.currency} ${result.suggestedQuote}\nEstimated net after entered costs: ${result.currency} ${result.estimatedNetEarnings}\n\n${result.disclaimer}\n\nSource: ${result.benchmark?.source || 'User-entered scenario'} ${result.benchmark?.sourceUrl || ''}\nMethodology: ${result.benchmark?.methodology || 'User-defined inputs only'}`;
  const blob = new Blob([`CREATOROS SPONSORSHIP ESTIMATE\n\n${summary}`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'creatoros-sponsorship-estimate.txt'; link.click(); URL.revokeObjectURL(url);
}

async function addToCrm() {
  const result = window.currentCalculationResult;
  const input = window.currentCalculationInput || {};
  if (!result || !['evidence_benchmark', 'platform_heuristic'].includes(result.mode)) return;
  const companyName = window.prompt('Brand or company name for the CRM deal:');
  if (!companyName?.trim()) return;
  const notes = result.mode === 'evidence_benchmark'
    ? `Evidence comparison only. Published asking-rate range: ${result.currency} ${result.range.low}–${result.range.high}. Benchmark: ${result.benchmark.source} (${result.benchmark.sourceUrl}). This is not an agreed deal value.`
    : `Heuristic platform metric estimate (${result.platformModel?.label || input.platform}). Range: ${result.currency} ${result.range.low}–${result.range.high}. Formula: ${result.platformModel?.formulaSummary || 'Metric-based heuristic'}. Not a verified market benchmark.`;
  const payload = {
    companyName: companyName.trim(),
    dealName: `${input.platform} ${input.contentType} sponsorship · ${input.deliverables} deliverable(s)`,
    category: 'Sponsorship', stage: 'lead', pipelineType: 'sponsorship',
    amount: result.suggestedQuote, currency: result.currency,
    deliverables: `${input.deliverables} × ${input.contentType}`,
    notes,
  };
  try {
    const response = await fetch('/api/crm/deals', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || '' }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || 'CRM did not accept the deal.');
    alert('Sponsorship deal draft saved to CRM.');
  } catch (error) { alert(error.message || 'Could not save the deal.'); }
}
