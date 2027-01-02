document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('sponsorship-calculator-form');
  if (!form) return;
  const section = document.querySelector('.calculator-results-section');
  const emptyMarkup = section.innerHTML;
  const submit = form.querySelector('[type=submit]');
  const platform = form.elements.platform;
  const format = form.elements.contentType;
  const mode = form.elements.estimateMode;
  const pills = [...form.querySelectorAll('[data-platform-pick]')];
  let result = null, input = null, futureForecast = null, forecastMeta = null, revision = 0, controller = null;
  let saving = false, creatingDeal = false;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const money = (value, currency = 'INR') => new Intl.NumberFormat('en-IN', {style:'currency', currency, minimumFractionDigits:0, maximumFractionDigits:2}).format(value);
  const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content || '';
  const readInput = () => {
    const values = Object.fromEntries(new FormData(form));
    for (const field of form.querySelectorAll('input[type=number]')) {
      if (field.disabled) continue;
      if (values[field.name] === '') delete values[field.name];
      else values[field.name] = Number(values[field.name]);
    }
    return values;
  };
  const status = text => { const el = document.getElementById('estimate-save-status'); if (el) el.textContent = text; };
  const request = async (url, body, signal) => {
    const response = await fetch(url, {
      ...(body ? {method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':csrf()}, body:JSON.stringify(body)} : {}),
      signal: signal || AbortSignal.timeout(15000),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(payload.message || 'Request failed. Please try again.');
    return payload;
  };
  function syncUi() {
    for (const option of format.options) option.hidden = option.dataset.platform !== platform.value;
    if (format.selectedOptions[0]?.dataset.platform !== platform.value) format.value = [...format.options].find(option => !option.hidden)?.value || '';
    for (const pill of pills) {
      const selected = pill.dataset.platformPick === platform.value;
      pill.classList.toggle('is-active', selected);
      pill.setAttribute('aria-pressed', String(selected));
    }
    for (const field of form.querySelectorAll('[data-for-platforms]')) {
      field.hidden = field.dataset.forPlatforms !== platform.value;
      for (const control of field.querySelectorAll('input')) control.disabled = field.hidden;
    }
    document.getElementById('views-label').textContent = ({instagram:'Median views per Reel/Post',facebook:'Average reach / views per post',threads:'Average views per post',x:'Average impressions per post',reddit:'Average post impressions'})[platform.value] || 'Median views per placement';
    const heuristic = mode.value === 'platform_heuristic';
    document.getElementById('estimate-mode-hint').textContent = mode.value === 'auto'
      ? 'Uses a matching published benchmark, otherwise a metric estimate for any supported platform. Enter audience size or average views. Modeling assumptions remain visible.'
      : heuristic ? 'Metric estimate using CPM, engagement and format assumptions. Supported for all nine platforms. These defaults are not verified market rates or regional price adjustments.'
      : 'Published benchmark only: Instagram Reel, India/INR, 10k+ followers. Choose Automatic for other inputs, or enter your own quote.';
    document.getElementById('market-badge').textContent = `${form.elements.market.selectedOptions[0].textContent} · ${form.elements.currency.selectedOptions[0].textContent}`;
  }
  function invalidate() {
    revision++;
    controller?.abort(); controller = null;
    submit.disabled = false;
    submit.textContent = 'Calculate rate';
    section.setAttribute('aria-busy','false');
    if (result) {
      result = null; input = null; futureForecast = null; forecastMeta = null;
      section.querySelector('.badge-retro').textContent = 'Inputs changed';
      section.querySelectorAll('[data-result-action]').forEach(button => { button.disabled = true; });
      status('Inputs changed. Calculate again before copying, saving or creating a deal.');
    } else if (section.querySelector('.loading-state')) section.innerHTML = emptyMarkup;
  }
  form.addEventListener('invalid', event => {
    const details = event.target.closest('details');
    if (details) details.open = true;
  }, true);
  form.addEventListener('input', () => { invalidate(); syncUi(); });
  form.addEventListener('change', () => { invalidate(); syncUi(); });
  for (const pill of pills) pill.addEventListener('click', () => {
    platform.value = pill.dataset.platformPick;
    mode.value = 'auto';
    invalidate(); syncUi();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    controller = new AbortController();
    const active = controller;
    const submittedRevision = ++revision;
    const submittedInput = readInput();
    const timer = setTimeout(() => active.abort(),15000);
    submit.disabled = true; submit.textContent = 'Calculating…';
    result = null; input = null;
    section.setAttribute('aria-busy','true');
    section.innerHTML = '<div class="panel-retro loading-state" role="status">Calculating your asking range…</div>';
    try {
      const payload = await request('/api/sponsorship/calculate', submittedInput, active.signal);
      if (revision !== submittedRevision) return;
      result = payload.data; input = submittedInput;
      renderResult();
    } catch (error) {
      if (revision !== submittedRevision) return;
      section.innerHTML = `<div class="panel-retro error-state" role="alert"><h2>Could not calculate</h2><p>${escape(active.signal.aborted ? 'The request timed out. Your inputs are still here; try again.' : error.message)}</p><button type="button" class="crm-btn-secondary" data-sponsorship-action="review">Review inputs</button></div>`;
    } finally {
      clearTimeout(timer);
      if (revision === submittedRevision) { submit.disabled = false; submit.textContent = 'Calculate rate'; section.setAttribute('aria-busy','false'); controller = null; }
    }
  });
  function renderResult() {
    if (result.status === 'benchmark_unavailable') {
      section.innerHTML = `<div class="panel-retro estimate-unavailable" aria-live="polite"><p class="benchmark-kicker">NO MATCHING BENCHMARK</p><h2>Continue with a metric estimate</h2><p>${escape(result.message)}</p><p>Your quote will be labeled as a user scenario and will not be described as a market rate.</p><button type="button" class="crm-btn-primary" data-sponsorship-action="automatic">Estimate from my metrics</button> <button type="button" class="crm-btn-secondary" data-sponsorship-action="manual">Enter a manual quote</button></div>`;
      result = null; input = null; return;
    }
    const {currency, benchmark, platformModel:model, assumptions:a} = result;
    const heuristic = result.mode === 'platform_heuristic';
    const scenario = result.mode === 'user_scenario';
    const badge = benchmark ? `${benchmark.tier} cohort` : heuristic ? 'Heuristic' : 'Your quote';
    const basis = benchmark ? 'Benchmark' : heuristic ? 'Heuristic' : 'Manual';
    const kicker = benchmark ? 'PUBLISHED ASKING-RATE COMPARISON' : heuristic ? `${model.label.toUpperCase()} METRIC-BASED ESTIMATE` : 'YOUR PRICING SCENARIO';
    const views = Number(input.avgViews || model?.effectiveViews || 0);
    const cpm = views > 0 ? money(result.suggestedQuote / (views * a.deliverables) * 1000, currency) : 'Not available';
    const viewBasis = !input.avgViews && model?.effectiveViews ? 'estimated views' : 'entered views';
    const rows = result.breakdown.filter(line => line.kind !== 'calculated_from_user_input').map(line => `<div class="breakdown-row"><span>${escape(line.label)}</span><strong>${money(line.target,currency)}</strong></div>`).join('');
    const source = benchmark ? `<p><a href="${safeSource(benchmark.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escape(benchmark.source)}</a></p><details><summary>Evidence &amp; limits · ${escape(benchmark.tier)} · n=${escape(benchmark.sampleSize)}</summary><p>${escape(benchmark.observedPeriod)} · ${escape(benchmark.methodology)}</p><ul>${benchmark.limitations.map(line => `<li>${escape(line)}</li>`).join('')}</ul><p>${escape(benchmark.license)} · ${escape(result.methodologyVersion)}</p></details>`
      : heuristic ? `<details><summary>${escape(model.label)} metric model · Heuristic</summary><p>${escape(model.pricingBasis)}</p><p>Engagement tier: ${escape(model.engagementTier)}. CPM assumption: ${money(model.baseCpm,currency)}.</p><p>${escape(model.formulaSummary)}</p><p>Model defaults are not an exchange-rate conversion or a measured regional market factor.</p></details>`
      : '<p>All pricing amounts came from you. This is not a market benchmark.</p>';
    section.innerHTML = `<div class="panel-retro result-panel" id="results-panel" aria-live="polite">
      <header class="panel-heading"><h2>Estimated Asking Rate</h2><span class="badge-retro">${escape(badge)}</span></header>
      <p class="benchmark-kicker">${escape(kicker)}</p>
      <div class="quote-card ${scenario ? 'scenario-amount' : ''}"><div class="quote-kicker"><span>${scenario ? 'Your entered scenario total' : 'Suggested anchor quote'}</span><span>${basis}</span></div><p class="anchor-amount">${money(result.suggestedQuote,currency)}</p><div class="quote-line"><span>Asking range</span><strong>${money(result.range.low,currency)} – ${money(result.range.high,currency)}</strong></div><div class="quote-line"><span>Effective CPM</span><span id="effective-cpm">${cpm}${views > 0 ? ` / 1K ${viewBasis}` : ' · add views'}</span></div></div>
      <section class="breakdown-section"><h3>Rate breakdown</h3>${rows}<div class="breakdown-row"><span>Production expenses (deducted)</span><strong>${money(result.estimatedProductionExpenses,currency)}</strong></div>${result.agencyCommission ? `<div class="breakdown-row"><span>Agency commission (deducted)</span><strong>${money(result.agencyCommission,currency)}</strong></div>` : ''}<div class="breakdown-row net-row"><span>Estimated net after costs &amp; commission</span><strong>${money(result.estimatedNetEarnings,currency)}</strong></div>${a.minimumAcceptableRate !== null ? `<div class="breakdown-row"><span>Your private floor (preference only)</span><strong>${money(a.minimumAcceptableRate,currency)}</strong></div>` : ''}</section>
      ${Array.isArray(futureForecast) && futureForecast.length ? `<section class="forecast-section"><h3>Future Value Forecast${forecastMeta ? ` · @${escape(forecastMeta.handle)}` : ''}</h3><div class="forecast-grid">${futureForecast.map(f => `<div class="forecast-card"><small>${escape(f.label)} (+${f.growthPercent}%)</small><strong>${money(f.projectedQuote, f.currency)}</strong><small>${escape(f.projectedFollowers.toLocaleString())} followers</small></div>`).join('')}</div>${forecastMeta?.provenanceLabel ? `<small class="input-hint">${escape(forecastMeta.provenanceLabel)}</small>` : ''}</section>` : ''}
      <aside class="reference-notes"><h3>Reference notes</h3><ul><li>Use recent 30-day median views for accuracy.</li><li>Factor in production and paid-usage rights separately.</li><li>${benchmark ? 'Published rates are asking quotes, not closed deals. No engagement adjustment is applied.' : heuristic ? 'Model assumptions are estimates, not verified market rates.' : 'This scenario uses your own quote, not a market rate.'}</li><li>Totals cover ${a.deliverables} deliverable(s); GST is excluded.</li></ul></aside>
      <div class="benchmark-source">${result.fallbackReason ? `<p>${escape(result.fallbackReason)}</p>` : ''}${heuristic ? `<p>Input coverage: ${result.confidence === 'low' ? 'limited' : 'partial'}. ${model.viewsBasis === 'assumed_15_percent_of_audience' ? 'Views are assumed at 15% of audience size. Add average views to improve the estimate.' : 'Views supplied by you.'}</p>` : ''}${source}</div><p class="estimate-disclaimer">${escape(result.disclaimer)}</p>
      <div class="copy-quote-row"><span>Copy formatted quote</span><button type="button" class="crm-btn-secondary" data-result-action data-sponsorship-action="copy">Copy quote</button></div>
      <section aria-label="AI pricing review"><button type="button" class="crm-btn-secondary" data-result-action data-sponsorship-action="ai-review">Review estimate with AI</button><div id="ai-pricing-review" class="reference-notes ai-pricing-review" role="status" hidden></div></section>
      <div class="results-actions"><button type="button" class="crm-btn-secondary" data-result-action data-sponsorship-action="export">Download estimate</button><button type="button" class="crm-btn-secondary" data-result-action data-sponsorship-action="save">Save this estimate</button>${!scenario ? '<button type="button" class="crm-btn-primary" data-result-action data-sponsorship-action="crm">Create sponsorship deal</button>' : ''}</div><p id="estimate-save-status" role="status"></p></div>`;
  }
  function safeSource(value) { try { const url = new URL(value); return url.protocol === 'https:' ? escape(url.href) : '#'; } catch { return '#'; } }
  function quoteText() {
    const r=result;
    const duration = r.assumptions.campaignDuration ? r.assumptions.campaignDuration + ' days' : 'Not specified';
    const basis = r.benchmark ? 'Published asking-rate comparison' : r.mode === 'platform_heuristic' ? 'Heuristic estimate' : 'User-entered scenario';
    return `CREATOROS SPONSORSHIP ESTIMATE\n${basis}\n${r.platform} · ${r.format} · ${r.assumptions.deliverables} deliverable(s)\nDuration: ${duration} (context only)\nMarket: ${r.market} · Currency: ${r.currency}\nSuggested anchor quote: ${money(r.suggestedQuote,r.currency)}\nAsking range: ${money(r.range.low,r.currency)} – ${money(r.range.high,r.currency)}\nEstimated net after costs and commission: ${money(r.estimatedNetEarnings,r.currency)}\nGST excluded.\n\n${r.disclaimer}\n${r.benchmark ? `Source: ${r.benchmark.source}\n${r.benchmark.sourceUrl}\n${r.benchmark.methodology}` : r.platformModel ? `Model: ${r.platformModel.formulaSummary}` : 'Basis: user-entered amounts only.'}\nMethodology: ${r.methodologyVersion}`;
  }
  async function reviewEstimate(button) {
    const currentRevision = revision;
    const target = document.getElementById('ai-pricing-review');
    button.disabled = true;
    target.hidden = false;
    target.setAttribute('aria-busy', 'true');
    target.textContent = 'Reviewing assumptions and negotiation options…';
    try {
      const payload = await request('/api/sponsorship/review', input);
      if (revision !== currentRevision) return;
      const review = payload.data.review;
      target.innerHTML = `<p><strong>AI pricing review · advisory</strong></p><p>${escape(review.summary)}</p><ul>${review.considerations.map(line=>`<li>${escape(line)}</li>`).join('')}</ul><p><strong>Negotiation steps</strong></p><ul>${review.negotiationTips.map(line=>`<li>${escape(line)}</li>`).join('')}</ul><p>Generated by ${escape(review.provider)} · ${escape(review.model)}. Your calculated quote is unchanged.</p>`;
    } catch (error) {
      if (revision === currentRevision) target.textContent = `${error.message} Your calculated estimate is still available.`;
    } finally { if (revision === currentRevision) { button.disabled = false; target.setAttribute('aria-busy', 'false'); } }
  }
  async function saveEstimate(button) {
    if (!result || saving) return;
    saving=true; button.disabled=true;
    const currentRevision=revision;
    try {
      await request('/api/sponsorship/estimates',input);
      if (revision===currentRevision) status('Estimate saved with its calculation version and source details.');
      await loadSavedEstimates();
    } catch(error) { if (revision===currentRevision) status(error.message || 'Could not save. Try again.'); }
    finally { saving=false; if (revision===currentRevision) button.disabled=false; }
  }
  async function createDeal(button) {
    if (!result || creatingDeal || result.mode === 'user_scenario') return;
    const companyName=window.prompt('Brand or company name for the CRM deal:');
    if (!companyName?.trim()) return;
    creatingDeal=true; button.disabled=true;
    const currentRevision=revision;
    const payload={companyName:companyName.trim(),dealName:`${input.platform} ${input.contentType} sponsorship · ${input.deliverables} deliverable(s)`,category:'Sponsorship',stage:'lead',pipelineType:'sponsorship',amount:result.suggestedQuote,currency:result.currency,deliverables:`${input.deliverables} × ${input.contentType}`,notes:quoteText()+'\nDraft lead only. This is not an agreed deal value.'};
    try { await request('/api/crm/deals',payload); if (revision===currentRevision) status('Sponsorship deal draft saved to CRM.'); }
    catch(error) { if (revision===currentRevision) status(error.message || 'Could not create deal.'); }
    finally { creatingDeal=false; if (revision===currentRevision) button.disabled=false; }
  }
  async function loadSavedEstimates() {
    const list=document.getElementById('saved-estimates-list');
    const message=document.getElementById('saved-estimates-status');
    const refresh=document.getElementById('refresh-estimates');
    refresh.disabled=true;
    try {
      const payload=await request('/api/sponsorship/estimates?limit=20');
      list.innerHTML=payload.data.map(record => {const saved=record.snapshot; return `<li><time datetime="${escape(record.createdAt)}">${escape(new Date(record.createdAt).toLocaleDateString())}</time><span>${escape(saved.platform)} · ${escape(saved.format)}</span><strong>${money(saved.suggestedQuote,saved.currency)}</strong><small>${escape(saved.mode)} · ${escape(saved.methodologyVersion)}</small></li>`;}).join('');
      message.textContent=payload.count ? `${payload.count} most recent saved estimate(s).` : 'No saved estimates yet. Calculate a rate, then save it here.';
    } catch(error) { message.textContent=`${error.message} Use Refresh to retry.`; }
    finally { refresh.disabled=false; }
  }
  document.addEventListener('click',async event => {
    const button=event.target.closest('[data-sponsorship-action]');
    if (!button || button.disabled) return;
    const action=button.dataset.sponsorshipAction;
    if (action==='reset') {
      invalidate(); form.reset(); document.getElementById('deal-details').open=false; result=null; input=null; syncUi(); section.innerHTML=emptyMarkup;
    } else if (action==='review') document.getElementById('followers-input').focus();
    else if (action==='automatic') { mode.value='auto'; invalidate(); syncUi(); form.requestSubmit(); }
    else if (action==='ai-review' && result) await reviewEstimate(button);
    else if (action==='manual') { document.getElementById('deal-details').open=true; document.getElementById('manual-rate').focus(); }
    else if (action==='copy' && result) {
      const currentRevision=revision;
      try { await navigator.clipboard.writeText(quoteText()); if (revision===currentRevision) status('Quote copied.'); }
      catch { if (revision===currentRevision) status('Clipboard unavailable. Use Download estimate instead.'); }
    } else if (action==='export' && result) {
      const url=URL.createObjectURL(new Blob([quoteText()],{type:'text/plain;charset=utf-8'}));
      const link=document.createElement('a'); link.href=url; link.download='creatoros-sponsorship-estimate.txt'; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
      status('Estimate downloaded.');
    } else if (action==='save') await saveEstimate(button);
    else if (action==='crm') await createDeal(button);
  });
  const autoBtn = document.getElementById('auto-estimate-btn');
  const autoUser = document.getElementById('auto-username-input');
  const autoNiche = document.getElementById('auto-niche-select');
  const autoStatus = document.getElementById('auto-estimate-status');
  if (autoBtn && autoUser) {
    autoBtn.addEventListener('click', async () => {
      const username = autoUser.value.trim();
      if (!username) {
        if (autoStatus) autoStatus.textContent = 'Enter a @username or handle first.';
        autoUser.focus();
        return;
      }
      autoBtn.disabled = true;
      autoBtn.textContent = 'Estimating…';
      if (autoStatus) autoStatus.textContent = 'Checking profile and projecting current + future rates…';
      try {
        const payload = await request('/api/sponsorship/auto-estimate', {
          platform: platform.value,
          username,
          niche: autoNiche?.value || 'general',
          currency: form.elements.currency.value,
          market: form.elements.market.value,
          deliverables: Number(form.elements.deliverables?.value) || 1,
        });
        const data = payload.data;
        platform.value = data.platform;
        mode.value = data.estimateMode;
        syncUi();
        format.value = data.contentType;
        form.elements.followers.value = data.estimatedMetrics.followers;
        form.elements.avgViews.value = data.estimatedMetrics.avgViews;
        form.elements.engagementRate.value = data.estimatedMetrics.engagementRate;
        result = data.calculation;
        input = readInput();
        futureForecast = data.futureForecast;
        forecastMeta = { handle: data.handle, provenanceLabel: data.provenanceLabel };
        renderResult();
        if (autoStatus) autoStatus.textContent = `${data.provenanceLabel}${data.rationale ? ' — ' + data.rationale : ''}`;
        window.CreatorOSTelemetry?.track('sponsorship_auto_estimate', 1);
      } catch (err) {
        if (autoStatus) autoStatus.textContent = err.message || 'Could not auto-estimate.';
      } finally {
        autoBtn.disabled = false;
        autoBtn.textContent = '✦ Auto-Fill & Forecast';
      }
    });
  }
  document.getElementById('refresh-estimates').addEventListener('click',loadSavedEstimates);
  syncUi(); loadSavedEstimates();
});
